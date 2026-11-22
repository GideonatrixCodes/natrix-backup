"""Vertical crop, fit-blur and gaming composites as FFmpeg filter graphs.

Contract ported from Clips Kitty (AGPL-3.0, personal use) — `video/cropper.py`
+ `gaming/layout.py` render side, docs/clips-kitty-engine-map.md §8.1/§8.2.
Pure STRING construction: no pixels, no processes, no detection. The tracker
(slice 2) plugs in through the tracking dict contract:

    {"mode": "track",    "path": [(t, x), ...]}   # x = crop centre, 0..1 of width
    {"mode": "fit_blur", "region": None | (x, y, w, h)}  # whole frame on blur

A keyframe path becomes a piecewise-linear crop-x expression in `t`; a
constant path stays a static number (the common case costs nothing extra).
The game region is NEVER motion-detected — boxes come from the user's drawn
layout, exactly as Kitty decided after scrolling chat won every detector.
"""

from __future__ import annotations

from engine.gaming_layout import OUT_H, OUT_W, Plan

MAX_PATH_POINTS = 48   # expression sanity: resample longer tracker paths


def _even(v: float) -> int:
    return max(2, int(round(v / 2.0) * 2))


def _even_pos(v: float) -> int:
    """Positions round to even WITHOUT the min-2 clamp (x=0 stays 0)."""
    return int(round(v / 2.0) * 2)


class CenterTracker:
    """The default tracker: a steady centre crop. Slice 2 replaces this with
    the face-tracker port; `needs_file` tells the orchestrator whether the
    clip must be cut to an intermediate BEFORE tracking can run (a real
    detector analyzes the clip, not the whole VOD — the centre needs neither).
    """

    needs_file = False

    def compute_tracking(self, path, *, force_fit_blur: bool = False, **kw) -> dict:
        if force_fit_blur:
            return {"mode": "fit_blur", "region": None}
        return {"mode": "track", "path": [(0.0, 0.5)]}


def resample_path(path: list[tuple[float, float]],
                  max_points: int = MAX_PATH_POINTS) -> list[tuple[float, float]]:
    """Sort by time, drop duplicate times, uniformly thin long paths."""
    pts = sorted(((float(t), float(x)) for t, x in path), key=lambda p: p[0])
    dedup: list[tuple[float, float]] = []
    for t, x in pts:
        if dedup and t - dedup[-1][0] < 1e-6:
            dedup[-1] = (dedup[-1][0], x)
        else:
            dedup.append((t, x))
    if len(dedup) <= max_points:
        return dedup
    step = (len(dedup) - 1) / (max_points - 1)
    return [dedup[int(round(i * step))] for i in range(max_points)]


def path_expression(path: list[tuple[float, float]]) -> str:
    """Piecewise-linear x(t) as an FFmpeg expression, values 0..1.
    Constant paths collapse to a number; before the first / after the last
    keyframe the value holds."""
    pts = resample_path(path)
    if not pts:
        return "0.5"
    if len(pts) == 1:
        return f"{pts[0][1]:.4f}"
    # Build from the last segment backwards: if(lt(t,t1), seg0, if(..., last))
    expr = f"{pts[-1][1]:.4f}"
    for i in range(len(pts) - 2, -1, -1):
        t0, v0 = pts[i]
        t1, v1 = pts[i + 1]
        dt = t1 - t0
        if dt < 1e-6:
            continue
        seg = f"{v0:.4f}+({v1 - v0:.4f})*(t-{t0:.4f})/{dt:.4f}"
        expr = f"if(lt(t,{t1:.4f}),{seg},{expr})"
    return expr


def vertical_graph(in_label: str, tracking: dict, src_size: tuple[int, int],
                   canvas: tuple[int, int] = (OUT_W, OUT_H)) -> tuple[list[str], str]:
    """(filter parts, out label) rendering the vertical crop from `in_label`.
    track: a 9:16 window full frame height, x from the path, scaled to canvas.
    fit_blur: the WHOLE frame fit on a blurred cover of itself (letterbox).
    """
    sw, sh = src_size
    cw, ch = canvas
    out = "vout"
    if tracking.get("mode") == "fit_blur":
        return _fit_blur_graph(in_label, tracking.get("region"), src_size, canvas)
    path = tracking.get("path") or [(0.0, 0.5)]
    crop_w = _even(min(sw, sh * cw / ch))
    crop_h = _even(sh)
    xexpr = f"clip(({path_expression(path)})*{sw}-{crop_w}/2,0,{sw - crop_w})"
    parts = [
        f"[{in_label}]crop={crop_w}:{crop_h}:x='{xexpr}':y=0,"
        f"scale={cw}:{ch}:flags=lanczos,setsar=1[{out}]"
    ]
    return parts, out


def _fit_blur_graph(in_label: str, region, src_size: tuple[int, int],
                    canvas: tuple[int, int]) -> tuple[list[str], str]:
    """Whole frame (or the tracked region) centred on a blurred cover fill."""
    sw, sh = src_size
    cw, ch = canvas
    fg_src = in_label
    parts: list[str] = []
    if region is not None:
        x, y, w, h = region
        rx, ry = _even_pos(x * sw), _even_pos(y * sh)
        rw, rh = _even(w * sw), _even(h * sh)
        parts.append(f"[{in_label}]crop={rw}:{rh}:{rx}:{ry}[fgsrc]")
        fg_src = "fgsrc"
    parts += [
        f"[{fg_src}]split=2[bgsrc][fgfit]",
        f"[bgsrc]scale={cw}:{ch}:force_original_aspect_ratio=increase,"
        f"crop={cw}:{ch},boxblur=20:2[bg]",
        f"[fgfit]scale={cw}:{ch}:force_original_aspect_ratio=decrease[fg]",
        f"[bg][fg]overlay=(W-w)/2:(H-h)/2[vout]",
    ]
    return parts, "vout"


def gaming_boxes_px(gaming: dict, src_size: tuple[int, int]) -> dict:
    """Normalized drawn boxes -> source pixels. game defaults to the whole
    frame; cam/cam2/ui must be drawn (the framer declines without a cam)."""
    sw, sh = src_size
    boxes: dict = {"game": (0, 0, _even(sw), _even(sh))}
    for role in ("cam", "cam2", "ui", "game_box"):
        raw = gaming.get(role)
        if isinstance(raw, (list, tuple)) and len(raw) == 4:
            x, y, w, h = (float(v) for v in raw)
            key = "game" if role == "game_box" else role
            boxes[key] = (_even_pos(x * sw), _even_pos(y * sh),
                          _even(w * sw), _even(h * sh))
    return boxes


def gaming_graph(plan: Plan, boxes: dict, canvas_input: str = "1:v",
                 in_label: str = "0:v") -> tuple[list[str], str]:
    """(filter parts, out label) compositing the layout onto a black canvas.
    Each element: source crop -> fit (cover/contain/blur) -> optional circle
    mask -> overlay at its region. Missing optional layers (ui) degrade by
    being skipped, never by failing the render.
    """
    parts: list[str] = []
    acc = canvas_input
    for i, el in enumerate(plan.elements):
        src = el.src if any(el.src) else boxes.get(el.role)
        if src is None:
            continue  # undrawn optional layer: skip (degrade, don't fail)
        x, y, w, h = src
        dx, dy, dw, dh = el.dest
        if w < 2 or h < 2 or dw < 2 or dh < 2:
            continue
        label = f"e{i}"
        crop = f"crop={w}:{h}:{x}:{y}"
        cover = (f"scale={dw}:{dh}:force_original_aspect_ratio=increase,"
                 f"crop={dw}:{dh}")
        if el.fit == "blur":
            parts.append(f"[{in_label}]{crop},{cover},boxblur=20:2[{label}]")
        elif el.fit == "contain":
            anchor_y = {"top": "0", "bottom": f"{dh}-h"}.get(el.anchor, f"({dh}-h)/2")
            parts += [
                f"[{in_label}]{crop},split=2[cb{i}][cf{i}]",
                f"[cb{i}]{cover},boxblur=20:2[cbg{i}]",
                f"[cf{i}]scale={dw}:{dh}:force_original_aspect_ratio=decrease[cfg{i}]",
                f"[cbg{i}][cfg{i}]overlay=(W-w)/2:{anchor_y}[{label}]",
            ]
        else:  # cover: crop-to-fill, never stretch
            parts.append(f"[{in_label}]{crop},{cover}[{label}]")
        if el.shape == "circle":
            masked = f"cm{i}"
            parts.append(
                f"[{label}]format=rgba,"
                f"geq=r='r(X,Y)':g='g(X,Y)':b='b(X,Y)':"
                f"a='if(lte(hypot(X-W/2,Y-H/2),min(W,H)/2),255,0)'[{masked}]"
            )
            label = masked
        nxt = f"acc{i}"
        parts.append(f"[{acc}][{label}]overlay={dx}:{dy}:eof_action=pass[{nxt}]")
        acc = nxt
    return parts, acc