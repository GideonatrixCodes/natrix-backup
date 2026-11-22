"""Framing-mode resolution: the §8.1 branch tree as pure data.

Contract ported from Clips Kitty (AGPL-3.0, personal use) — `core/pipeline.py`
_render_files branch order + `core/modes.py`, docs/clips-kitty-engine-map.md
§8.1. Mutually exclusive modes, decided BEFORE any ffmpeg work:

    1. longform      (opts.profile)        1920x1080, scale-decrease + pad
    2. vertical_live (explicit toggle)     source already 9:16: one encode
    3. horizontal    (defaults.vertical=False)  keep the source shape
    4. gaming        (toggle, D33 null rule)    split/pip/full layouts
    5. registered framers                  <- podcast / sport plug in HERE
    6. standard      tracked vertical crop (the default)

Extension: `register_framer(name, fn)` where fn(opts, defaults, src_size)
returns a Framing or None (decline). No orchestrator edit needed to add a
mode — the registry is the seam.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Callable

from engine import gaming_layout
from engine.edit_list import RenderError

# core/modes.py: 9:16 is 0.5625; accept the usual vertical sizes and a
# slightly cropped canvas, refuse anything clearly another shape.
VERTICAL_MIN = 0.50
VERTICAL_MAX = 0.60
TARGET = (1080, 1920)

MISMATCH = ("This video is not a vertical 9:16 source. Vertical Live is only for videos that are "
            "already vertical: untick it, and a 16:9 video makes 9:16 Shorts.")


def is_vertical_ratio(width: int, height: int) -> bool:
    if height <= 0:
        return False
    return VERTICAL_MIN <= width / height <= VERTICAL_MAX


def fit_filter(width: int, height: int) -> str:
    """Bring a vertical source to TARGET without cropping: nothing when it
    already IS target (no pointless rescale), else scale-to-fit + pad."""
    if (width, height) == TARGET:
        return ""
    w, h = TARGET
    return (f"scale={w}:{h}:force_original_aspect_ratio=decrease:flags=lanczos,"
            f"pad={w}:{h}:(ow-iw)/2:(oh-ih)/2,setsar=1")


@dataclass(frozen=True)
class Framing:
    mode: str                       # longform | vertical_live | horizontal | gaming | standard
    canvas: tuple[int, int]
    plan: object | None = None      # gaming_layout.Plan when mode == gaming
    gaming: dict | None = None      # cleaned gaming opts (drawn boxes etc.)
    reason: str = ""                # why a mode declined / fell through


FramerFn = Callable[[dict, dict, tuple], "Framing | None"]
_FRAMERS: list[tuple[str, FramerFn]] = []


def register_framer(name: str, fn: FramerFn) -> None:
    """Add a framing mode (podcast, sport, ...). Tried after gaming, before
    the standard crop; return None to decline for this clip."""
    if any(n == name for n, _ in _FRAMERS):
        raise ValueError(f"framer {name!r} already registered")
    _FRAMERS.append((name, fn))


def unregister_framer(name: str) -> None:
    for i, (n, _) in enumerate(_FRAMERS):
        if n == name:
            _FRAMERS.pop(i)
            return


def resolve_framing(opts: dict, defaults: dict, src_size: tuple[int, int],
                    *, gaming_off: bool = False) -> Framing:
    """Decide the framing for one clip. `opts` are CLEANED render_opts;
    `gaming_off` carries the D33 rule from the RAW opts ("gaming": null is
    EXPLICITLY off and beats a job-level Gaming-on — the cleaner drops nulls,
    so the orchestrator passes this flag separately).
    """
    w, h = src_size
    if opts.get("profile"):
        return Framing("longform", (1920, 1080))
    if opts.get("vertical_live") or defaults.get("vertical_live"):
        if not is_vertical_ratio(w, h):
            raise RenderError(f"{MISMATCH} This one is {w}×{h}.")
        return Framing("vertical_live", TARGET)
    if not defaults.get("vertical", True):
        return Framing("horizontal", (w, h))

    gaming_on = bool(opts.get("gaming")) or (bool(defaults.get("gaming")) and not gaming_off)
    if gaming_on:
        g = opts.get("gaming") or {}
        preset = g.get("preset", "split")
        try:
            plan = gaming_layout.plan(
                preset, divider=g.get("divider"), order=g.get("order"),
                safe=g.get("safe", "tiktok"), game_fit=g.get("game_fit"),
            )
        except ValueError as e:
            return Framing("standard", TARGET, reason=f"gaming declined: {e}")
        # Kitty declines the gaming render when it cannot place the webcam,
        # and the clip falls through to the standard layout (§8.1).
        if plan.element("cam") is not None and not g.get("cam"):
            return Framing("standard", TARGET,
                           reason="gaming declined: no cam box drawn")
        return Framing("gaming", TARGET, plan=plan, gaming=g)

    for name, fn in list(_FRAMERS):
        framing = fn(opts, defaults, src_size)
        if framing is not None:
            return framing
    return Framing("standard", TARGET)