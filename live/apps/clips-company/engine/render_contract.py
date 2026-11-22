"""The render-options contract: validation, naming, crop modes.

Contract ported from Clips Kitty (AGPL-3.0, personal use) — `core/pipeline.py`
`_render_files` options + `analysis/clip_edit.py` validation, see
docs/clips-kitty-engine-map.md §7.1/§8.1. `render_opts` is a per-clip JSON
blob and the single source of truth for every edit; this module is the gate
that decides which opts are real. Validation is the product: a bad value is
clamped or dropped, never trusted.
"""

from __future__ import annotations

import re
from pathlib import Path

from engine.caption_style import FONTS, clean_style, clean_title
from engine.edit_list import EditList

CROP_MODES = ("track", "center", "letterbox", "bias_left", "bias_right")
BIAS_SHIFT = 0.12           # bias_left/right shift the tracked path by this much
END_PAD = 0.4               # render runs this far past the end: Whisper word-ends run early (Kitty pipeline.py:1427)


def output_name(start: float, end: float) -> str:
    """Deterministic clip file name: re-runs overwrite, never pile up."""
    return f"clip_{int(round(start)):05d}-{int(round(end)):05d}.mp4"


def crop_path(mode: str, frames: int = 10) -> list[tuple[float, float]]:
    """The vertical crop as (x, y) keyframes across the clip, 0..1 of the frame.

    track: the tracker's path (filled by the render stage; centre default).
    center: the middle of the frame throughout. bias_*: the tracked path
    shifted; letterbox is handled as fit_blur (whole frame), not a path.
    """
    if mode == "center":
        return [(0.0, 0.5)] * frames
    if mode == "bias_left":
        return [(0.0, 0.5 - BIAS_SHIFT / 2)] * frames
    if mode == "bias_right":
        return [(0.0, 0.5 + BIAS_SHIFT / 2)] * frames
    return [(0.0, 0.5)] * frames  # track: default until the tracker runs


def _clean_gaming(raw) -> dict | None:
    """A gaming layout dict, or None (which means EXPLICITLY off, and beats a
    job-level Gaming-on — D33). Only the keys the layout reads are kept."""
    if not isinstance(raw, dict):
        return None
    out = {}
    if raw.get("preset"):
        out["preset"] = str(raw["preset"])
    for key in ("order", "safe", "game_fit", "game_align"):
        if raw.get(key) is not None:
            out[key] = str(raw[key])
    if raw.get("divider") is not None:
        try:
            out["divider"] = max(0.0, min(1.0, float(raw["divider"])))
        except (TypeError, ValueError):
            pass
    for key in ("cam", "cam2", "game_box", "ui_box"):
        box = raw.get(key)
        if isinstance(box, (list, tuple)) and len(box) == 4:
            try:
                out[key] = [max(0.0, min(1.0, float(v))) for v in box]
            except (TypeError, ValueError):
                pass
    if isinstance(raw.get("panels"), list):
        panels = []
        for box in raw["panels"]:
            if isinstance(box, (list, tuple)) and len(box) == 4:
                try:
                    panels.append([max(0.0, min(1.0, float(v))) for v in box])
                except (TypeError, ValueError):
                    continue
        if panels:
            out["panels"] = panels
    return out or None


def clean_render_opts(raw: dict | None, duration: float | None = None) -> dict:
    """Validate + normalize a render_opts dict. Unknown keys are dropped.

    Pass `duration` to validate the edit list (a keep-range past the end is
    clamped, a clip with everything removed is refused).
    """
    if not isinstance(raw, dict):
        return {}
    out: dict = {}

    if isinstance(raw.get("captions"), bool):
        out["captions"] = raw["captions"]
    if isinstance(raw.get("normalize_audio"), bool):
        out["normalize_audio"] = raw["normalize_audio"]
    if isinstance(raw.get("whole"), bool):
        out["whole"] = raw["whole"]
    if isinstance(raw.get("stop_by"), (int, float)):
        out["stop_by"] = max(0.0, float(raw["stop_by"]))

    # Longform profile / Vertical Live toggle: framing decisions (§8.1).
    if raw.get("profile"):
        out["profile"] = raw["profile"] if isinstance(raw["profile"], str) else True
    if isinstance(raw.get("vertical_live"), bool):
        out["vertical_live"] = raw["vertical_live"]

    # User-corrected caption text (§7.2): editable data, sanitized like edits.
    if isinstance(raw.get("caption_lines"), list):
        lines = []
        for ln in raw["caption_lines"][:2000]:
            if not isinstance(ln, dict):
                continue
            try:
                s, e = float(ln["start"]), float(ln["end"])
            except (KeyError, TypeError, ValueError):
                continue
            text = str(ln.get("text", "")).strip()
            if e > s >= 0 and text:
                lines.append({"start": s, "end": e, "text": text[:500]})
        if lines:
            out["caption_lines"] = lines

    if raw.get("crop") in CROP_MODES:
        out["crop"] = raw["crop"]

    if raw.get("filter") is not None:
        out["filter"] = str(raw["filter"])[:40]
    adjust = raw.get("adjust")
    if isinstance(adjust, dict):
        clean = {}
        for key, lo, hi in (("brightness", -1.0, 1.0), ("contrast", 0.0, 2.0),
                            ("saturation", 0.0, 2.0)):
            try:
                clean[key] = max(lo, min(hi, float(adjust.get(key, 0.0))))
            except (TypeError, ValueError):
                clean[key] = 0.0
        out["adjust"] = clean

    if raw.get("caption_style") is not None:
        out["caption_style"] = clean_style(raw["caption_style"])

    if raw.get("edit") is not None and duration is not None:
        edit = EditList.from_dict(raw["edit"], duration)
        if edit is not None:
            out["edit"] = {
                "keep": [[a, b] for a, b in edit.keep] if edit.keep else None,
                "mutes": [[a, b] for a, b in edit.mutes],
                "volume": edit.volume,
                "mute_all": edit.mute_all,
                "fade_in": edit.fade_in,
                "fade_out": edit.fade_out,
                "speed": edit.speed,
                "hook": edit.hook,
                "music": edit.music,
            }

    if "gaming" in raw:
        gaming = _clean_gaming(raw["gaming"])
        if gaming is not None:
            out["gaming"] = gaming

    # Title card (big text over the clip) — validated by caption_style.
    if raw.get("title") is not None:
        title = clean_title(raw["title"])
        if title is not None:
            out["title"] = title

    # Sound effects: names are data; existence is checked at render time
    # (engine/sfx.py) so the contract stays pure.
    if isinstance(raw.get("sfx"), list):
        items = []
        for it in raw["sfx"][:32]:
            if not isinstance(it, dict):
                continue
            name = str(it.get("name", "")).strip().lower()[:60]
            if not name:
                continue
            try:
                at = max(0.0, float(it.get("at", 0.0)))
            except (TypeError, ValueError):
                continue
            try:
                gain = max(0.05, min(3.0, float(it.get("gain", 1.0))))
            except (TypeError, ValueError):
                gain = 1.0
            items.append({"name": name, "at": round(at, 3), "gain": gain})
        if items:
            out["sfx"] = items

    # Time-based visual effects (punch-in zooms, impact shake, flashes).
    from engine import vfx
    zoom = vfx.clean_zoom(raw.get("zoom"))
    if zoom:
        out["zoom"] = zoom
    shake = vfx.clean_shake(raw.get("shake"))
    if shake:
        out["shake"] = shake
    flash = vfx.clean_flash(raw.get("flash"))
    if flash:
        out["flash"] = flash

    if isinstance(raw.get("watermark"), dict):
        out["watermark"] = raw["watermark"]
    if isinstance(raw.get("speaker_edits"), list):
        out["speaker_edits"] = raw["speaker_edits"][:64]

    return out


def opts_to_ass_opts(opts: dict) -> dict:
    """The subset of render_opts the caption burn needs."""
    return {
        "captions": bool(opts.get("captions", True)),
        "caption_style": opts.get("caption_style") or {},
        "caption_lines": opts.get("caption_lines"),
    }


def scratch_cleanup(*paths: Path | str) -> None:
    """Delete scratch intermediates; never raises (a cleanup exception would
    mask the real render error — Clips Kitty #74, WinError 32)."""
    for p in paths:
        try:
            Path(p).unlink(missing_ok=True)
        except Exception:
            pass
