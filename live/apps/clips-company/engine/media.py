"""ffprobe/ffmpeg process helpers: probe once, run with honest errors.

Pure file work — the orchestrator's window into the media. `probe` reads
size/fps/duration/audio in ONE ffprobe call; `run` raises RenderError with
the ffmpeg stderr tail so a failed render reports what actually happened.
"""

from __future__ import annotations

import json
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path

from engine.edit_list import RenderError


def ffmpeg_exe(exe: str | None = None) -> str:
    found = exe or shutil.which("ffmpeg")
    if not found:
        raise RenderError("ffmpeg not found on PATH")
    return found


def ffprobe_exe(exe: str | None = None) -> str:
    found = exe or shutil.which("ffprobe")
    if not found:
        raise RenderError("ffprobe not found on PATH")
    return found


@dataclass(frozen=True)
class MediaInfo:
    width: int
    height: int
    fps: float
    duration: float
    has_audio: bool


def probe(path: Path | str, exe: str | None = None) -> MediaInfo:
    """One ffprobe call: video size/fps/duration + audio presence."""
    path = Path(path)
    if not path.exists():
        raise RenderError(f"source missing: {path}")
    cmd = [ffprobe_exe(exe), "-v", "error", "-print_format", "json",
           "-show_streams", "-show_format", str(path)]
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=60)
    except subprocess.TimeoutExpired as e:
        raise RenderError(f"ffprobe timed out: {path}") from e
    if r.returncode != 0:
        raise RenderError(f"ffprobe failed ({r.returncode}): {(r.stderr or '').strip()[-300:]}")
    try:
        data = json.loads(r.stdout or "{}")
    except json.JSONDecodeError as e:
        raise RenderError(f"ffprobe returned invalid JSON for {path}") from e
    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    if video is None:
        raise RenderError(f"no video stream in {path}")
    has_audio = any(s.get("codec_type") == "audio" for s in streams)
    fps = 30.0
    try:
        num, _, den = str(video.get("r_frame_rate", "30/1")).partition("/")
        den_f = float(den or 1)
        if den_f > 0:
            fps = float(num) / den_f
    except (TypeError, ValueError):
        pass
    duration = 0.0
    for src in (video.get("duration"), data.get("format", {}).get("duration")):
        try:
            duration = float(src)
            if duration > 0:
                break
        except (TypeError, ValueError):
            continue
    return MediaInfo(width=int(video["width"]), height=int(video["height"]),
                     fps=fps if fps > 0 else 30.0, duration=duration,
                     has_audio=has_audio)


def run(cmd: list[str], timeout: float = 1800, cwd: Path | str | None = None
        ) -> subprocess.CompletedProcess:
    """Run ffmpeg; RenderError carries the stderr tail on any failure."""
    try:
        r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", timeout=timeout,
                           cwd=str(cwd) if cwd else None)
    except subprocess.TimeoutExpired as e:
        raise RenderError(f"ffmpeg timed out after {timeout}s") from e
    if r.returncode != 0:
        tail = "\n".join((r.stderr or "").strip().splitlines()[-6:])
        raise RenderError(f"ffmpeg failed ({r.returncode}): {tail}")
    return r