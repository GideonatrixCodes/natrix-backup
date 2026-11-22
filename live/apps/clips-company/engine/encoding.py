"""Hardware-accelerated encoding selection + loudness normalization.

Ported from Clips Kitty (AGPL-3.0, personal use) — `video/encoding.py`, see
docs/clips-kitty-engine-map.md §8.5. Preference order:

    NVENC (NVIDIA) -> AMF (AMD) -> QSV (Intel) -> VideoToolbox (macOS) -> libx264

Detection test-encodes a frame WITH THE EXACT RENDER ARGUMENTS — an encoder
can be listed by FFmpeg and still fail at runtime (missing hardware, driver
limits). A failed probe just means the next candidate is tried. The choice
is cached per process; the orchestrator ALSO retries a failed hardware
render once on CPU (Kitty observed GPU-encoder refusals under VRAM pressure).

Config: encoder="auto" (default) or force "nvenc"/"amf"/"qsv"/
"videotoolbox"/"cpu".
"""

from __future__ import annotations

import subprocess

from engine import media

CPU_ARGS = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "20"]

# Bitrate-led settings for hardware encoders: constant-quality flags vary
# wildly between driver generations; plain bitrate control works everywhere.
CANDIDATES: dict[str, list[str]] = {
    "nvenc": ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-cq", "23", "-b:v", "0"],
    "amf": ["-c:v", "h264_amf", "-quality", "quality", "-b:v", "8M", "-maxrate", "12M"],
    "qsv": ["-c:v", "h264_qsv", "-global_quality", "23", "-preset", "medium"],
    "videotoolbox": ["-c:v", "h264_videotoolbox", "-b:v", "8M", "-maxrate", "12M"],
}

# Every platform loudness-normalises uploads to roughly -14 LUFS; normalising
# here means a viewer scrolling between clips doesn't reach for the volume.
LOUDNESS_LUFS = -14.0
LOUDNESS_PEAK = -1.5   # dBTP headroom so lossy encoders don't clip
LOUDNORM = f"loudnorm=I={LOUDNESS_LUFS:g}:TP={LOUDNESS_PEAK:g}:LRA=11"
SYNC = "aresample=async=1"  # keep audio aligned to a rewritten timeline

_cache: dict[tuple, tuple[str, list[str]]] = {}


def audio_af(normalize: bool = True) -> str:
    """The -af value for a clip's FINAL audio encode. Single-pass loudnorm:
    a second analysis pass doubles the work for a difference streaming
    normalisation absorbs anyway. normalize=False for intermediates —
    stacking the dynamic pass twice can audibly pump."""
    return f"{SYNC},{LOUDNORM}" if normalize else SYNC


def _probe(args: list[str], exe: str) -> bool:
    """Encode a tiny test clip with the candidate's real argument set."""
    try:
        r = subprocess.run(
            [exe, "-v", "error", "-f", "lavfi", "-i",
             "color=black:s=256x256:d=0.1", *args, "-f", "null", "-"],
            capture_output=True, timeout=30,
        )
        return r.returncode == 0
    except Exception:
        return False


def select(mode: str = "auto", exe: str | None = None) -> tuple[str, list[str]]:
    """(name, args) for the best encoder that actually works on this machine.
    Cached per (mode, exe); call reset_cache() to re-probe."""
    exe = media.ffmpeg_exe(exe)
    key = (mode, exe)
    if key in _cache:
        return _cache[key]
    if mode == "cpu":
        result = ("cpu", list(CPU_ARGS))
    elif mode in CANDIDATES:
        if _probe(CANDIDATES[mode], exe):
            result = (mode, list(CANDIDATES[mode]))
        else:
            result = ("cpu", list(CPU_ARGS))  # forced hw failed its probe
    else:  # auto: first hardware encoder that actually works
        result = ("cpu", list(CPU_ARGS))
        for name, args in CANDIDATES.items():
            if _probe(args, exe):
                result = (name, list(args))
                break
    _cache[key] = result
    return result


def reset_cache() -> None:
    _cache.clear()