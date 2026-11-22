"""Color filter presets (LUT-style looks) applied at render time.

Ported from Clips Kitty (AGPL-3.0, personal use) — `video/filters.py`, see
docs/clips-kitty-engine-map.md §8.5. Each preset is an FFmpeg video-filter
chain. Preset names are validated against this registry everywhere, so an
unknown name can never inject filter syntax into FFmpeg. Manual adjustments
are clamped to sane creative ranges and only numbers survive.
"""

from __future__ import annotations

PRESETS: dict[str, str] = {
    "none": "",
    "vibrant": "eq=saturation=1.35:contrast=1.08",
    "warm": "colorbalance=rm=0.10:bm=-0.10,eq=saturation=1.10:brightness=0.01",
    "cool": "colorbalance=rm=-0.08:bm=0.10,eq=saturation=1.05",
    "cinematic": "colorbalance=rs=-0.05:bs=0.08:rh=0.06:bh=-0.06,eq=contrast=1.12:saturation=0.92",
    "vintage": "curves=preset=vintage,eq=saturation=0.85",
    "bw": "hue=s=0,eq=contrast=1.15",
    "fade": "colorlevels=rimin=0.04:gimin=0.04:bimin=0.04,eq=saturation=0.82:contrast=0.94",
    # --- Trending looks (CapCut / TikTok-style LUTs) ---
    "golden": (
        "colorbalance=rm=0.12:bm=-0.12:rh=0.08:bh=-0.10,"
        "colorlevels=romin=0.035:gomin=0.025:bomin=0.015,"
        "eq=saturation=1.10:brightness=0.015"
    ),
    "tealorange": (
        "colorbalance=rs=-0.12:gs=-0.02:bs=0.12:rh=0.10:bh=-0.12,"
        "eq=contrast=1.10:saturation=1.06"
    ),
    "cleangirl": (
        "eq=brightness=0.05:contrast=0.95:saturation=0.92,"
        "colorbalance=rm=-0.02:bm=0.03,"
        "colorlevels=romin=0.02:gomin=0.02:bomin=0.02"
    ),
    "pinkglow": (
        "colorbalance=rm=0.10:gm=-0.04:bm=0.06,"
        "eq=brightness=0.04:saturation=1.05:contrast=0.96"
    ),
    "peachy": (
        "colorbalance=rm=0.12:gm=0.02:bm=-0.04:rh=0.06,"
        "eq=brightness=0.03:saturation=1.12"
    ),
    "dreamy": (
        "colorlevels=rimin=0.03:gimin=0.03:bimin=0.03"
        ":romin=0.05:gomin=0.04:bomin=0.05,"
        "eq=saturation=0.88:contrast=0.90:brightness=0.03,"
        "colorbalance=rm=0.04:bm=0.02"
    ),
    "coast": (
        "colorbalance=rm=-0.10:bm=0.14:rh=-0.04:bh=0.08,"
        "eq=saturation=1.10:contrast=1.05:brightness=0.01"
    ),
    "glow": (
        "colorlevels=rimax=0.94:gimax=0.94:bimax=0.94,"
        "eq=brightness=0.04:contrast=1.02:saturation=1.06"
    ),
}

# Manual picture adjustments (applied after presets). Ranges clamped: eq
# brightness -1..1 (0 = unchanged), saturation 0..3, contrast 1 = unchanged.
ADJUST_RANGES = {
    "brightness": (-0.5, 0.5, 0.0),
    "saturation": (0.0, 3.0, 1.0),
    "contrast": (0.5, 2.0, 1.0),
    "temperature": (-1.0, 1.0, 0.0),
    "tint": (-1.0, 1.0, 0.0),
    "sharpen": (0.0, 1.0, 0.0),
    "vignette": (0.0, 1.0, 0.0),
}

_EQ_KEYS = ("brightness", "saturation", "contrast")


def filter_chain(name: str | None) -> str:
    """The FFmpeg vf fragment for a preset ('' for none/unknown)."""
    if not name:
        return ""
    return PRESETS.get(name, "")


def is_valid(name: str) -> bool:
    return name in PRESETS


def adjust_chain(adjust: dict | None) -> str:
    """FFmpeg fragment for manual adjustments, '' at neutral defaults.
    Values are clamped and only numbers survive — nothing user-provided is
    interpolated as syntax."""
    if not adjust:
        return ""
    vals: dict[str, float] = {}
    for key, (lo, hi, default) in ADJUST_RANGES.items():
        try:
            value = float(adjust.get(key, default))
        except (TypeError, ValueError):
            continue
        value = max(lo, min(hi, value))
        if abs(value - default) > 0.005:
            vals[key] = value
    parts: list[str] = []
    eq = [f"{k}={vals[k]:.3f}" for k in _EQ_KEYS if k in vals]
    if eq:
        parts.append("eq=" + ":".join(eq))
    cb: list[str] = []
    if "temperature" in vals:  # + warm (red up / blue down), - cool
        cb.append(f"rm={0.15 * vals['temperature']:.3f}")
        cb.append(f"bm={-0.15 * vals['temperature']:.3f}")
    if "tint" in vals:  # + magenta (green down), - green
        cb.append(f"gm={-0.12 * vals['tint']:.3f}")
    if cb:
        parts.append("colorbalance=" + ":".join(cb))
    if "sharpen" in vals:
        parts.append(f"unsharp=5:5:{1.5 * vals['sharpen']:.3f}")
    if "vignette" in vals:
        parts.append(f"vignette=angle={0.3 + 1.2 * vals['vignette']:.3f}")
    return ",".join(parts)


def combined_chain(preset: str | None, adjust: dict | None) -> str:
    """Preset look + manual adjustments as one vf fragment."""
    return ",".join(p for p in (filter_chain(preset), adjust_chain(adjust)) if p)