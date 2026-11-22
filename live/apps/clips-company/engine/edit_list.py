"""The edit list: validation + ffmpeg application.

Contract ported from Clips Kitty (AGPL-3.0, personal use) — `render_opts["edit"]`,
see docs/clips-kitty-engine-map.md §8.4. All seconds are relative to the clip
start, in the clip's ORIGINAL timeline:

    {
        "keep":        [[0.0, 12.4], [15.2, 34.0]],   # absent/None = whole clip
        "mutes":       [[3.1, 3.4]],                  # audio silenced, video kept
        "muted_words": [{"start": 3.1, "end": 3.4, "word": "..."}],  # UI bookkeeping
        "volume":      1.0,          # 0..2, applied to the whole (final) clip
        "mute_all":    false,
        "fade_in":     0.0,          # seconds
        "fade_out":    0.0,
        "speed":       1.0,          # whole-clip playback speed (0.5-3x)
        "hook":        {"text": str, "seconds": float},   # top title, optional
        "music":       {"path": str, "volume": 0-1, "duck": bool},
    }

`EditList.from_dict` is the validation gate: it refuses to render nothing
(everything removed) and treats keeping the whole clip as no cut at all.
`apply_ffmpeg` turns a validated edit into one ffmpeg invocation.
"""

from __future__ import annotations

import shutil
import subprocess
from dataclasses import dataclass, field
from pathlib import Path

MIN_SEGMENT = 0.25  # keep-ranges shorter than this are dropped (unwatchable)


class RenderError(RuntimeError):
    """A render could not be produced; the message carries the ffmpeg tail."""


def _clean_ranges(raw, duration: float) -> list[tuple[float, float]]:
    """Sort, clamp to [0, duration], merge overlaps, drop empty/invalid."""
    ranges = []
    for r in raw or []:
        try:
            a, b = float(r[0]), float(r[1])
        except (TypeError, ValueError, IndexError):
            continue
        a, b = max(0.0, a), min(duration, b)
        if b - a > 0.01:
            ranges.append((a, b))
    ranges.sort()
    merged: list[tuple[float, float]] = []
    for a, b in ranges:
        if merged and a <= merged[-1][1] + 0.01:
            merged[-1] = (merged[-1][0], max(merged[-1][1], b))
        else:
            merged.append((a, b))
    return merged


@dataclass
class EditList:
    duration: float                      # the clip's original duration
    keep: list[tuple[float, float]] | None = None
    mutes: list[tuple[float, float]] = field(default_factory=list)
    volume: float = 1.0
    mute_all: bool = False
    fade_in: float = 0.0
    fade_out: float = 0.0
    speed: float = 1.0                   # whole-clip playback speed (0.5-3x)
    hook: dict | None = None             # {"text": str, "seconds": float} top title
    music: dict | None = None            # {"path": str, "volume": 0-1, "duck": bool}

    @classmethod
    def from_dict(cls, d: dict | None, duration: float) -> "EditList | None":
        """Parse + validate a stored edit; None when there is nothing to do."""
        if not isinstance(d, dict):
            return None
        keep = None
        if d.get("keep"):
            keep = [r for r in _clean_ranges(d["keep"], duration) if r[1] - r[0] >= MIN_SEGMENT]
            if not keep:
                return None  # everything removed: refuse rather than render nothing
            # Keeping the entire clip is not a cut.
            if len(keep) == 1 and keep[0][0] < 0.05 and keep[0][1] > duration - 0.05:
                keep = None
        try:
            volume = max(0.0, min(2.0, float(d.get("volume", 1.0))))
            fade_in = max(0.0, min(3.0, float(d.get("fade_in", 0.0))))
            fade_out = max(0.0, min(3.0, float(d.get("fade_out", 0.0))))
            speed = max(0.5, min(3.0, float(d.get("speed", 1.0))))
        except (TypeError, ValueError):
            volume, fade_in, fade_out, speed = 1.0, 0.0, 0.0, 1.0

        hook = None
        h = d.get("hook")
        if isinstance(h, dict) and str(h.get("text", "")).strip():
            hook = {
                "text": str(h["text"]).strip()[:120],
                "seconds": max(1.0, min(10.0, float(h.get("seconds", 3.0) or 3.0))),
            }

        music = None
        m = d.get("music")
        if isinstance(m, dict) and str(m.get("path", "")).strip():
            music = {
                "path": str(m["path"]).strip(),
                "volume": max(0.0, min(1.0, float(m.get("volume", 0.25) or 0.25))),
                "duck": bool(m.get("duck", True)),
            }

        edit = cls(
            duration=duration,
            keep=keep,
            mutes=_clean_ranges(d.get("mutes"), duration),
            volume=volume,
            mute_all=bool(d.get("mute_all", False)),
            fade_in=fade_in,
            fade_out=fade_out,
            speed=speed,
            hook=hook,
            music=music,
        )
        return None if edit.is_noop() else edit

    def is_noop(self) -> bool:
        return (
            self.keep is None
            and not self.mutes
            and not self.mute_all
            and abs(self.volume - 1.0) < 0.01
            and self.fade_in <= 0
            and self.fade_out <= 0
            and abs(self.speed - 1.0) < 0.01
            and self.hook is None
            and self.music is None
        )

    def final_duration(self) -> float:
        base = self.duration if self.keep is None else sum(b - a for a, b in self.keep)
        return base / self.speed

    def remap(self, t: float) -> float | None:
        """Original-timeline time -> final-timeline time; None if removed."""
        if self.keep is None:
            return t
        offset = 0.0
        for a, b in self.keep:
            if a <= t <= b:
                return offset + (t - a)
            if t < a:
                return None
            offset += b - a
        return None


def _remap_ranges(
    ranges: list[tuple[float, float]],
    keep: list[tuple[float, float]] | None,
) -> list[tuple[float, float]]:
    """Map original-timeline ranges onto the edited timeline.

    The edit list is in the clip's ORIGINAL timeline (timeline.py docstring), so
    mutes must be remapped through the keep-ranges — a mute at 4..5s with
    keep=[[0,2],[4,6]] lands at 2..3s in the output, not 4..5s.
    """
    if keep is None:
        return list(ranges)
    out: list[tuple[float, float]] = []
    for a, b in ranges:
        offset = 0.0
        for ka, kb in keep:
            lo, hi = max(a, ka), min(b, kb)
            if hi > lo:
                out.append((offset + lo - ka, offset + hi - ka))
            offset += kb - ka
    return out


def _ffmpeg(exe: str | None) -> str:
    found = exe or shutil.which("ffmpeg")
    if not found:
        raise RenderError("ffmpeg not found on PATH")
    return found


def apply_ffmpeg(
    src: Path | str,
    dst: Path | str,
    edit: EditList,
    *,
    ffmpeg_exe: str | None = None,
    crf: int = 20,
    preset: str = "medium",
    seek: tuple[float, float] | None = None,
    timeout: float = 1800,
    extra_vf: list[str] | None = None,
) -> Path:
    """Render `src` through `edit` into `dst` with one ffmpeg call.

    keep-ranges are trimmed and concatenated first; speed, mutes, volume,
    fades and music are chained after; `extra_vf` (e.g. a subtitles burn) is
    applied to the video last. Re-encodes (filters require it).
    `seek=(start, end)` cuts the window from the source with input seeking in
    the SAME call (the orchestrator's cut+edit merge); edit times stay
    clip-relative because input seeking resets timestamps to 0.
    Raises RenderError with the ffmpeg stderr tail on failure.
    """
    src, dst = Path(src), Path(dst)
    if not src.exists():
        raise RenderError(f"source missing: {src}")
    dst.parent.mkdir(parents=True, exist_ok=True)

    parts: list[str] = []
    n = 0

    def lab(prefix: str) -> str:
        nonlocal n
        n += 1
        return f"{prefix}{n}"

    if edit.keep:
        chunks = []
        for a, b in edit.keep:
            vl, al = lab("v"), lab("a")
            parts.append(f"[0:v]trim=start={a:.3f}:end={b:.3f},setpts=PTS-STARTPTS[{vl}]")
            parts.append(f"[0:a]atrim=start={a:.3f}:end={b:.3f},asetpts=PTS-STARTPTS[{al}]")
            chunks.append(f"[{vl}][{al}]")
        v, a = lab("c"), lab("c")
        parts.append(f"{''.join(chunks)}concat=n={len(chunks)}:v=1:a=1[{v}][{a}]")
    else:
        v, a = "0:v", "0:a"

    if abs(edit.speed - 1.0) > 1e-3:
        nv = lab("v")
        parts.append(f"[{v}]setpts=PTS/{edit.speed:.4f}[{nv}]")
        v = nv
        na = lab("a")
        parts.append(f"[{a}]atempo={edit.speed:.4f}[{na}]")
        a = na

    for ma, mb in _remap_ranges(edit.mutes, edit.keep):
        na = lab("a")
        parts.append(f"[{a}]volume=enable='between(t,{ma:.3f},{mb:.3f})':volume=0[{na}]")
        a = na

    if edit.mute_all:
        na = lab("a")
        parts.append(f"[{a}]volume=0[{na}]")
        a = na
    elif abs(edit.volume - 1.0) > 1e-3:
        na = lab("a")
        parts.append(f"[{a}]volume={edit.volume:.3f}[{na}]")
        a = na

    if edit.fade_in > 0:
        na = lab("a")
        parts.append(f"[{a}]afade=t=in:st=0:d={edit.fade_in:.3f}[{na}]")
        a = na
        nv = lab("v")
        parts.append(f"[{v}]fade=t=in:st=0:d={edit.fade_in:.3f}[{nv}]")
        v = nv
    if edit.fade_out > 0:
        end = max(0.0, edit.final_duration() - edit.fade_out)
        na = lab("a")
        parts.append(f"[{a}]afade=t=out:st={end:.3f}:d={edit.fade_out:.3f}[{na}]")
        a = na
        nv = lab("v")
        parts.append(f"[{v}]fade=t=out:st={end:.3f}:d={edit.fade_out:.3f}[{nv}]")
        v = nv

    if extra_vf:
        nv = lab("v")
        parts.append(f"[{v}]{','.join(extra_vf)}[{nv}]")
        v = nv

    cmd = [_ffmpeg(ffmpeg_exe), "-hide_banner", "-nostats", "-y"]
    if seek is not None:
        cmd += ["-ss", f"{seek[0]:.3f}", "-to", f"{seek[1]:.3f}"]
    cmd += ["-i", str(src)]
    graph = ";".join(parts)

    if edit.music:
        music = Path(edit.music["path"])
        if not music.exists():
            raise RenderError(f"music missing: {music}")
        cmd += ["-i", str(music)]
        bg = lab("bg")
        parts.append(f"[1:a]volume={edit.music['volume']:.3f}[{bg}]")
        mixed = lab("m")
        if edit.music.get("duck"):
            # Duck the music under the voice: sidechain the voice onto it.
            parts.append(
                f"[{a}][{bg}]sidechaincompress=threshold=0.02:ratio=8:attack=5:release=250[{mixed}]"
            )
        else:
            parts.append(f"[{a}][{bg}]amix=inputs=2:duration=first:dropout_transition=0[{mixed}]")
        a = mixed
        graph = ";".join(parts)

    cmd += [
        "-filter_complex", graph,
        "-map", v if v.startswith("0:") else f"[{v}]",
        "-map", a if a.startswith("0:") else f"[{a}]",
        "-c:v", "libx264", "-preset", preset, "-crf", str(crf),
        "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart",
        str(dst),
    ]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=timeout)
    except subprocess.TimeoutExpired as e:
        raise RenderError(f"ffmpeg timed out after {timeout}s") from e
    if r.returncode != 0 or not dst.exists():
        tail = "\n".join((r.stderr or "").strip().splitlines()[-6:])
        raise RenderError(f"ffmpeg failed ({r.returncode}): {tail}")
    return dst
