"""Gaming layouts: pure geometry, no pixels.

Contract ported from Clips Kitty (AGPL-3.0, personal use) — `gaming/layouts.json`
+ `gaming/layout.py`, see docs/clips-kitty-engine-map.md §8.2. A layout (a
preset) places ELEMENTS on the 1080x1920 canvas: the streamer's webcam ("cam",
"cam2" for a duo), the game ("game") and a piece of the game's own UI ("ui").
Each element goes through the same steps:

    canvas -> the region it is assigned -> the source's shape ->
    crop / scale / letterbox -> position

- cover:   the source is cropped to the region's shape and fills it; never
           stretched.
- contain: the whole source box is shown, as big as fits, ANCHORED to the
           region's outer edge, and a blur of it fills the rest of that region.
- blur:    a wash of the source's colours (background).

The game region is never DETECTED: the old attempts looked for the part of
the screen with the most going on, and scrolling chat won every time. It is
the user's drawn box, or a fixed crop that only moves to leave out a known
webcam. Nothing here reads motion, activity or pixel values.
"""

from __future__ import annotations

from dataclasses import dataclass, field

# --- data (gaming/layouts.json) ---------------------------------------------
CANVAS = (1080, 1920)
OUT_W, OUT_H = CANVAS

SAFE_ZONES = {
    "tiktok": {"label": "TikTok", "top": 180, "bottom": 420, "left": 60, "right": 190},
    "reels": {"label": "Instagram Reels", "top": 245, "bottom": 400, "left": 60, "right": 205},
    "shorts": {"label": "YouTube Shorts", "top": 250, "bottom": 350, "left": 60, "right": 190},
    "all": {"label": "All three", "top": 250, "bottom": 420, "left": 60, "right": 205},
    "none": {"label": "None", "top": 0, "bottom": 0, "left": 0, "right": 0},
}
HEADROOM = 0.06

PRESETS: dict = {
    "split": {
        "label": "Split", "type": "stack", "rows": [["cam"], ["game"]],
        "divider": [0.25, 0.5, 0.38], "order": "cam_top", "game_fit": "fill",
    },
    "basecam": {
        "label": "Basecam", "type": "stack", "rows": [["cam"], ["game"]],
        "divider": [0.25, 0.5, 0.38], "order": "game_top", "game_fit": "fill",
    },
    "half": {
        "label": "Half", "type": "stack", "rows": [["cam"], ["game"]],
        "divider": [0.5, 0.5, 0.5], "order": "cam_top", "game_fit": "fill",
    },
    "fullscreen": {"label": "Fullscreen", "type": "full", "game_fit": "fill"},
    "blurred": {"label": "Blurred", "type": "full", "game_fit": "fit"},
    "small_cam": {
        "label": "Small facecam", "type": "pip", "cams": ["cam"],
        "pip_width": 0.42, "pip_aspect": 1.6, "shape": "rect", "game_fit": "fill",
    },
    "circle_cam": {
        "label": "Circle facecam", "type": "pip", "cams": ["cam"],
        "pip_width": 0.38, "pip_aspect": 1.0, "shape": "circle", "game_fit": "fill",
    },
    "game_ui": {
        "label": "Game UI", "type": "stack", "rows": [["cam"], ["game"]],
        "overlay": ["ui"], "divider": [0.25, 0.45, 0.33], "ui_share": 0.12,
        "order": "cam_top", "game_fit": "fill",
    },
    "mosaic": {
        "label": "Mosaic", "type": "stack", "rows": [["cam", "ui"], ["game"]],
        "divider": [0.2, 0.4, 0.28], "order": "cam_top", "game_fit": "fill",
    },
    "dual_cam": {
        "label": "Dual facecam", "type": "pip", "cams": ["cam", "cam2"],
        "pip_width": 0.38, "pip_aspect": 1.0, "shape": "circle", "game_fit": "fill",
    },
    "duo_split": {
        "label": "Duo split", "type": "stack", "rows": [["cam", "cam2"], ["game"]],
        "divider": [0.25, 0.45, 0.33], "order": "cam_top", "game_fit": "fill",
    },
}

PIP_GAP = 24               # px between two picture-in-picture webcams
PIP_MARGIN = 0.02          # of the canvas height, below the safe zone's top
CAM_CLEAR = 0.01           # of the frame, on every side of a webcam the game keeps clear of
PLACEABLE = ("cam", "cam2", "ui")
MIN_PLACE = 0.12           # a placed layer is at least this much of the canvas width
ALIGNS = ("left", "center", "right")
ORDERS = ("cam_top", "game_top")
FITS = ("fit", "fill")


@dataclass(frozen=True)
class Element:
    role: str                      # cam | cam2 | game | ui | bg
    src: tuple = (0, 0, 0, 0)      # source crop (x, y, w, h) px
    dest: tuple = (0, 0, 0, 0)     # its region on the canvas (x, y, w, h) px
    fit: str = "cover"             # cover | contain | blur
    anchor: str = "center"         # contain: top | bottom | center
    shift: int = 0                 # cover: picture moved down this far
    shape: str = "rect"            # rect | circle


@dataclass(frozen=True)
class Plan:
    preset: str
    elements: tuple = field(default_factory=tuple)
    order: str = "cam_top"
    safe: str = "tiktok"

    def element(self, role: str) -> Element | None:
        return next((e for e in self.elements if e.role == role), None)

    @property
    def kind(self) -> str:
        """'split' when a webcam is shown, 'fill' for the game alone."""
        return "split" if self.element("cam") else "fill"


def _even(v: float) -> int:
    return int(round(v / 2.0) * 2)


def _pos(v: float) -> int:
    return int(round(v))


def clamp_divider(spec: dict, divider: float | None) -> float:
    """The cam band's share of the height, clamped to the preset's range.

    NOTE: the divider is [lo, hi, DEFAULT] — split's default is 0.38 (38% cam /
    62% game), not the 35/65 quoted in the team room.
    """
    lo, hi, default = spec["divider"]
    return min(max(divider if divider is not None else default, lo), hi)


def stack_regions(spec: dict, order: str, divider: float | None) -> list:
    """[(role, dest, anchor)] for a stack preset, top to bottom."""
    rows = [list(r) for r in spec["rows"]]
    if order == "game_top":
        rows.reverse()
    cam_h = OUT_H * clamp_divider(spec, divider)
    heights = []
    for row in rows:
        if "game" in row:
            heights.append(None)
        elif "ui" in row and len(row) == 1:
            heights.append(OUT_H * spec.get("ui_share", 0.12))
        else:
            heights.append(cam_h)
    rest = OUT_H - sum(h for h in heights if h is not None)
    heights = [(rest if h is None else h) for h in heights]
    edges = [0]
    for h in heights[:-1]:
        edges.append(_pos(edges[-1] + h))
    edges.append(OUT_H)
    out = []
    for i, row in enumerate(rows):
        anchor = "top" if i == 0 else "bottom" if i == len(rows) - 1 else "center"
        cols = [_pos(j * OUT_W / len(row)) for j in range(len(row))] + [OUT_W]
        for j, role in enumerate(row):
            out.append((role, (cols[j], edges[i], cols[j + 1] - cols[j],
                               edges[i + 1] - edges[i]), anchor))
    return out


def pip_regions(spec: dict, safe: dict) -> list:
    """[(role, dest)] for a pip preset: webcams in a row inside the safe zone."""
    cams = spec["cams"]
    w = _even(OUT_W * spec["pip_width"])
    h = _even(w / spec["pip_aspect"])
    y = _pos(safe["top"] + PIP_MARGIN * OUT_H)
    total = len(cams) * w + (len(cams) - 1) * PIP_GAP
    x0 = (OUT_W - total) / 2
    return [(role, (_pos(x0 + i * (w + PIP_GAP)), y, w, h))
            for i, role in enumerate(cams)]


def plan(
    preset: str,
    *,
    divider: float | None = None,
    order: str | None = None,
    safe: str = "tiktok",
    game_fit: str | None = None,
) -> Plan:
    """The layout for one clip, as elements on the canvas.

    Only the geometry is decided here (src crops need the source frame + drawn
    boxes, which the render stage supplies). `game_fit` overrides the preset's
    fit for stack presets; for 'full' presets the layout decides.
    """
    if preset not in PRESETS:
        raise ValueError(f"unknown preset {preset!r}")
    if safe not in SAFE_ZONES:
        safe = "tiktok"
    spec = PRESETS[preset]
    order = order if order in ORDERS else spec.get("order", "cam_top")
    fit = spec["game_fit"] if spec["type"] == "full" else (
        game_fit if game_fit in FITS else spec.get("game_fit", "fill"))

    elements: list[Element] = []
    if spec["type"] == "full":
        elements.append(Element("game", dest=(0, 0, OUT_W, OUT_H),
                                fit="contain" if fit == "fit" else "cover"))
    elif spec["type"] == "pip":
        elements.append(Element("game", dest=(0, 0, OUT_W, OUT_H),
                                fit="contain" if fit == "fit" else "cover"))
        for role, dest in pip_regions(spec, SAFE_ZONES[safe]):
            elements.append(Element(role, dest=dest, shape=spec.get("shape", "rect")))
    else:
        for role, dest, anchor in stack_regions(spec, order, divider):
            if role == "game":
                elements.append(Element("game", dest=dest,
                                        fit="contain" if fit == "fit" else "cover",
                                        anchor=anchor))
            else:
                elements.append(Element(role, dest=dest, anchor=anchor))
        if "ui" in spec.get("overlay", []):
            # The Game UI layer: over the game, against the webcam, until it's
            # moved or resized on the Short.
            gx, gy, gw, gh = next(e.dest for e in elements if e.role == "game")
            h = _even(OUT_H * spec.get("ui_share", 0.12))
            dest = (0, _pos(gy if order == "cam_top" else gy + gh - h), OUT_W, h)
            elements.append(Element("ui", dest=dest, fit="cover"))
    return Plan(preset=preset, elements=tuple(elements), order=order, safe=safe)
