"""Sound-effect library: named sounds mixed onto a clip's audio at
clip-relative timestamps (the "*CLAPS*" / vine-boom layer of reaction shorts).

Pure data + one lookup: an effect NAME resolves to a file under
assets/sfx/. Names are matched against the directory (never taken from user
paths) so render_opts can never read arbitrary files. Ships with a few
clearly-labelled SYNTHESISED placeholders — drop licensed sounds with the
same filenames next to them (or rename; `available()` lists what's live).
"""

from __future__ import annotations

from pathlib import Path

from engine.edit_list import RenderError

SFX_DIR = Path(__file__).resolve().parent.parent / "assets" / "sfx"
_EXTS = (".wav", ".mp3", ".ogg", ".m4a")


def available() -> list[str]:
    """Names usable in render_opts['sfx'][].name, sorted."""
    if not SFX_DIR.is_dir():
        return []
    return sorted({p.stem.lower() for p in SFX_DIR.iterdir()
                   if p.suffix.lower() in _EXTS and p.is_file()})


def resolve(name: str) -> Path:
    """The library file for an effect name. Raises RenderError with the
    available list for anything unknown or path-like."""
    key = str(name).strip().lower()
    if not key or "/" in key or "\\" in key or "\x00" in key or key.startswith("."):
        raise RenderError(f"unknown sound effect {name!r} (available: {available()})")
    for p in SFX_DIR.iterdir():
        if p.is_file() and p.suffix.lower() in _EXTS and p.stem.lower() == key:
            return p
    raise RenderError(f"unknown sound effect {name!r} (available: {available()})")