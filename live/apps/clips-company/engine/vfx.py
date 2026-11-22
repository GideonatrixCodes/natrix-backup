"""Time-based visual effects as FFmpeg expressions: punch-in zooms, impact
shake, flash transitions — the signature grammar of reaction shorts.

Contract ported from inspecting real Shorts (Speedzyy/Zylok/Jordan C Diaz
GTA 6 clips), docs/clips-kitty-engine-map.md §10.4. Pure STRING construction:
every effect is a function of `t`, built from clamped numbers only.

    zoom:  [{"at": 2.0, "scale": 1.6, "duration": 0.6}, ...]
          ramp 1.0 -> scale over `duration`, hold, glide to the next point,
          ease back to 1.0 after the last hold.
    shake: {"at": 3.1, "seconds": 0.35, "intensity": 14, "frequency": 9}
          decaying handheld/impact jitter in pixels.
    flash: [{"at": 1.2, "seconds": 0.12, "color": "#FFFFFF"}]
          full-frame colour pop on the beat.
"""

from __future__ import annotations

TWO_PI = 6.283185307179586


def _clamp(v, lo, hi, default):
    try:
        return max(lo, min(hi, float(v)))
    except (TypeError, ValueError):
        return default


def clean_zoom(raw) -> list[dict]:
    """Validated zoom keyframes, sorted by time. Scale clamps 1.0–3.0."""
    if not isinstance(raw, list):
        return []
    out = []
    for it in raw[:16]:
        if not isinstance(it, dict):
            continue
        try:
            at = max(0.0, float(it["at"]))
        except (KeyError, TypeError, ValueError):
            continue
        scale = _clamp(it.get("scale"), 1.0, 3.0, 1.0)
        duration = _clamp(it.get("duration"), 0.15, 5.0, 0.6)
        if abs(scale - 1.0) < 0.01:
            continue
        out.append({"at": round(at, 3), "scale": round(scale, 3),
                    "duration": round(duration, 3)})
    return sorted(out, key=lambda p: p["at"])


def zoom_expression(points: list[dict]) -> str:
    """Piecewise-linear scale(t), 1.0 baseline. Ramps happen over each
    keyframe's `duration`; holds between; eases back to 1.0 after the last."""
    pts = points or []
    if not pts:
        return "1.0"
    # Contiguous intervals: hold, ramp, hold, ramp, ..., return-to-1.0.
    iv = []                       # (t_start, t_end, expression)
    cur, t_cur = 1.0, 0.0
    for p in pts:
        if p["at"] > t_cur + 1e-6:
            iv.append((t_cur, p["at"], f"{cur:.4f}"))
        r0 = max(p["at"], t_cur)
        r1 = r0 + p["duration"]
        iv.append((r0, r1, f"{cur:.4f}+({p['scale'] - cur:.4f})*(t-{r0:.4f})/{p['duration']:.4f}"))
        cur, t_cur = p["scale"], r1
    back = pts[-1]["duration"]
    iv.append((t_cur, t_cur + back,
               f"{cur:.4f}+({1.0 - cur:.4f})*(t-{t_cur:.4f})/{back:.4f}"))
    iv.append((t_cur + back, 1e18, "1.0"))
    expr = iv[-1][2]
    for (t0, t1, val) in reversed(iv[:-1]):
        expr = f"if(lt(t,{t1:.4f}),{val},{expr})"
    return expr


def _freq(v) -> float:
    """Shake frequency: invalid or <1 Hz falls back to 9, clamped to 30."""
    try:
        f = float(v)
    except (TypeError, ValueError):
        return 9.0
    if f < 1.0:
        return 9.0
    return min(30.0, f)


def clean_shake(raw) -> dict | None:
    if not isinstance(raw, dict):
        return None
    intensity = _clamp(raw.get("intensity"), 0.0, 30.0, 0.0)
    if intensity <= 0.5:
        return None
    return {
        "at": _clamp(raw.get("at"), 0.0, 3600.0, 0.0),
        "seconds": _clamp(raw.get("seconds"), 0.1, 5.0, 0.35),
        "intensity": round(intensity, 1),
        "frequency": _freq(raw.get("frequency")),
    }


def shake_expressions(shake: dict) -> tuple[str, str]:
    """(x_offset, y_offset) as decaying sin/cos of t, zero outside the
    window. Different frequencies per axis read as organic, not a wobble."""
    at = shake["at"]
    dur = shake["seconds"]
    amp = shake["intensity"]
    fx, fy = shake["frequency"], shake["frequency"] * 1.37
    decay = f"max(0,1-(t-{at:.3f})/{dur:.3f})"
    win = f"between(t,{at:.3f},{at + dur:.3f})"
    x = f"({amp:.1f})*{decay}*sin({TWO_PI * fx:.4f}*(t-{at:.3f}))*{win}"
    y = f"({amp * 0.7:.1f})*{decay}*cos({TWO_PI * fy:.4f}*(t-{at:.3f}))*{win}"
    return x, y


def clean_flash(raw) -> list[dict]:
    if not isinstance(raw, list):
        return []
    out = []
    for it in raw[:16]:
        if not isinstance(it, dict):
            continue
        try:
            at = max(0.0, float(it["at"]))
        except (KeyError, TypeError, ValueError):
            continue
        seconds = _clamp(it.get("seconds"), 0.03, 1.0, 0.12)
        color = it.get("color")
        if not (isinstance(color, str) and len(color) == 7 and color.startswith("#")):
            color = "#FFFFFF"
        out.append({"at": round(at, 3), "seconds": round(seconds, 3),
                    "color": color.upper()})
    return sorted(out, key=lambda p: p["at"])


def flash_filters(flashes: list[dict], canvas: tuple[int, int],
                  in_label: str) -> tuple[list[str], str]:
    """One drawbox chain; each flash enabled only inside its window."""
    parts, v = [], in_label
    w, h = canvas
    for i, f in enumerate(flashes):
        nxt = f"vf{i}" if i < len(flashes) - 1 else "vout"
        parts.append(
            f"[{v}]drawbox=x=0:y=0:w={w}:h={h}:color='{f['color']}':t=fill:"
            f"enable='between(t,{f['at']:.3f},{f['at'] + f['seconds']:.3f})'[{nxt}]"
        )
        v = nxt
    return parts, v


def zoom_shake_filters(zoom_points: list[dict], shake: dict | None,
                       canvas: tuple[int, int], in_label: str) -> tuple[list[str], str]:
    """Zoom around centre (scale-then-crop) then impact shake (crop offset).
    Applied AFTER the framing crop, so it works on every layout. Returns the
    input unchanged when neither effect is active."""
    w, h = canvas
    chain: list[str] = []
    prev = in_label
    if zoom_points:
        z = zoom_expression(zoom_points)
        # dimensions QUOTED: the expression contains commas, which the
        # filtergraph parser would otherwise read as filter separators.
        chain.append(f"[{prev}]scale=w='iw*({z})':h='ih*({z})':flags=lanczos:"
                     f"eval=frame,crop={w}:{h}:(iw-{w})/2:(ih-{h})/2")
        prev = "vz1"
    if shake:
        sx, sy = shake_expressions(shake)
        chain.append(f"[{prev}]crop={w}:{h}:x='(iw-{w})/2+({sx})':y='(ih-{h})/2+({sy})'")
    if not chain:
        return [], in_label
    parts = []
    for i, filt in enumerate(chain):
        nxt = "vout" if i == len(chain) - 1 else f"vz{i + 1}"
        parts.append(f"{filt}[{nxt}]")
    return parts, "vout"
