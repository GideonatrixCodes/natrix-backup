"""Caption styling as data — the ASS contract.

Contract ported from Clips Kitty (AGPL-3.0, personal use) — `video/captions.py`,
see docs/clips-kitty-engine-map.md §8.3. A caption style is a plain dict, so a
clip's render options (and the AI edit assistant) can restyle captions without
touching code. The font whitelist is Windows-stock only, and non-Latin
languages auto-swap to a font that actually has the glyphs — burning Hindi
through Arial produces tofu boxes, permanently, in the video.
"""

from __future__ import annotations

import re

from engine.edit_list import EditList

DEFAULT_STYLE = {
    "font": "Arial",          # must be in FONTS (installed on stock Windows)
    "font_size": 84,          # at 1080x1920 playback resolution
    "color": "#FFFFFF",       # text colour (hex RGB)
    "position": "bottom",     # bottom | middle | top
    "words_per_caption": 3,
    "uppercase": True,
    "highlight": False,           # light up each word as it is spoken
    "highlight_color": "#FFE600",
    "second_speaker": False,      # another colour when it isn't the main speaker talking
    "second_speaker_color": "#5CE1FF",
}

# Fonts shipped with every stock Windows install, so a burned clip renders
# identically on any user's machine. Whitelisted: the name goes into the ASS
# header, and unknown names would silently fall back to a default anyway.
FONTS = [
    "Arial", "Arial Black", "Impact", "Verdana", "Tahoma", "Trebuchet MS",
    "Segoe UI", "Georgia", "Comic Sans MS", "Courier New",
    # Script-capable Windows-stock fonts (auto-selected by language below).
    "Nirmala UI", "Yu Gothic UI", "Malgun Gothic", "Microsoft YaHei", "Leelawadee UI",
]

# The classic caption fonts only cover Latin/Cyrillic/Greek. For languages
# written in other scripts the caption font is swapped to the Windows-stock
# font that actually has the glyphs.
SCRIPT_FONTS = {
    "hi": "Nirmala UI", "mr": "Nirmala UI", "ne": "Nirmala UI",
    "bn": "Nirmala UI", "ta": "Nirmala UI", "te": "Nirmala UI",
    "gu": "Nirmala UI", "kn": "Nirmala UI", "ml": "Nirmala UI",
    "pa": "Nirmala UI", "si": "Nirmala UI",
    "ja": "Yu Gothic UI",
    "ko": "Malgun Gothic",
    "zh": "Microsoft YaHei",
    "th": "Leelawadee UI", "vi": "Segoe UI",
    "ar": "Segoe UI", "fa": "Segoe UI", "ur": "Segoe UI",
}

_LATIN_ONLY = set(FONTS[:10])

# position -> (ASS numpad alignment, vertical margin)
_POSITIONS = {"bottom": (2, 440), "middle": (5, 0), "top": (8, 140)}


def caption_font_for(language: str, chosen: str | None) -> str | None:
    """The font captions should actually burn with: the user's choice, unless
    the content language needs a script that choice can't render."""
    lang = (language or "en").lower()
    if lang in SCRIPT_FONTS and (chosen is None or chosen in _LATIN_ONLY):
        return SCRIPT_FONTS[lang]
    return chosen


def clean_style(style: dict | None) -> dict:
    """Validate + clamp a caption style dict (the ai-edit / render contract).

    Unknown keys are dropped; values outside their range are clamped, never
    trusted. Returns a new dict merged over DEFAULT_STYLE.
    """
    out = dict(DEFAULT_STYLE)
    if not isinstance(style, dict):
        return out
    if style.get("font") in FONTS:
        out["font"] = style["font"]
    for key in ("color", "highlight_color", "second_speaker_color"):
        v = style.get(key)
        if isinstance(v, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", v.strip()):
            out[key] = v.strip().upper()
    if style.get("position") in _POSITIONS:
        out["position"] = style["position"]
    for key, lo, hi in (("font_size", 40, 140), ("words_per_caption", 1, 6)):
        try:
            out[key] = max(lo, min(hi, int(style.get(key, out[key]))))
        except (TypeError, ValueError):
            pass
    for key in ("uppercase", "highlight", "second_speaker"):
        out[key] = bool(style.get(key, out[key]))
    return out


def build_caption_lines(
    words: list[dict],
    clip_start: float,
    clip_end: float,
    words_per_caption: int = 3,
) -> list[dict]:
    """Word-synced caption lines for one clip, as editable data:
    [{"start", "end", "text"}] with times relative to the clip start.

    `words` are the transcript's timed words in SOURCE timeline seconds
    ({"word": str, "start": float, "end": float}). Words without timestamps
    fall back to spreading the clip's duration evenly across the lines — the
    same fallback Clips Kitty uses for transcripts cached before word timings.
    """
    size = max(1, int(words_per_caption))
    duration = max(0.0, clip_end - clip_start)
    words = [w for w in (words or []) if w.get("word")]
    if not words:
        return []
    timed = [w for w in words if w.get("start") is not None and w.get("end") is not None]
    # A transcript cached before word timings were enabled has none: spread the
    # clip's words evenly instead of guessing from gaps.
    if not timed:
        return _even_lines(words, duration, size)
    inside = [w for w in timed if float(w["start"]) < clip_end
              and float(w["end"]) > clip_start]
    if not inside:
        return []
    lines: list[dict] = []
    for i in range(0, len(inside), size):
        group = inside[i:i + size]
        start = max(0.0, float(group[0]["start"]) - clip_start)
        end = min(duration, float(group[-1]["end"]) - clip_start)
        if end <= start:
            continue
        lines.append({
            "start": round(start, 2),
            "end": round(end, 2),
            "text": " ".join(str(w["word"]) for w in group),
        })
    return lines


def _even_lines(words: list[dict], duration: float, size: int) -> list[dict]:
    """Caption lines with the clip's duration spread evenly across the words."""
    lines: list[dict] = []
    n_lines = max(1, (len(words) + size - 1) // size)
    for i in range(0, len(words), size):
        group = words[i:i + size]
        slot = i // size
        start = duration * slot / n_lines
        end = duration * (slot + 1) / n_lines
        lines.append({
            "start": round(start, 2),
            "end": round(end, 2),
            "text": " ".join(str(w["word"]) for w in group),
        })
    return lines


def _ass_time(t: float) -> str:
    t = max(0.0, t)
    h = int(t // 3600)
    m = int((t % 3600) // 60)
    s = t % 60
    return f"{h}:{m:02d}:{s:05.2f}"


def _ass_hex(color: str) -> str:
    """#RRGGBB -> ASS &H00BBGGRR (BGR, alpha 00 = opaque)."""
    c = color.lstrip("#")
    r, g, b = c[0:2], c[2:4], c[4:6]
    return f"&H00{b}{g}{r}".upper()


def _escape(text: str) -> str:
    return text.replace("{", r"\{").replace("}", r"\}").replace("\n", r"\N")


def build_ass(
    lines: list[dict],
    style: dict | None = None,
    *,
    language: str | None = None,
    canvas: tuple[int, int] = (1080, 1920),
    clip_id: str = "",
) -> str:
    """An ASS subtitle file for FFmpeg's burn-in, from editable lines.

    `lines` are build_caption_lines output (or the user's corrected lines).
    `clip_id` is used in the default style name only.
    """
    st = clean_style(style)
    font = caption_font_for(language, st["font"]) or "Arial"
    align, margin = _POSITIONS[st["position"]]
    w, h = canvas
    out = [
        "[Script Info]",
        f"Title: {clip_id or 'captions'}",
        "ScriptType: v4.00+",
        f"PlayResX: {w}",
        f"PlayResY: {h}",
        "WrapStyle: 0",
        "ScaledBorderAndShadow: yes",
        "",
        "[V4+ Styles]",
        (
            f"Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, "
            f"OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, "
            f"ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, "
            f"Alignment, MarginL, MarginR, MarginV, Encoding"
        ),
        (
            f"Style: Default,{font},{st['font_size']},{_ass_hex(st['color'])},"
            f"&H000000FF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,3,0,"
            f"{align},{margin},{margin},{margin},1"
        ),
        "",
        "[Events]",
        "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    ]
    for line in lines:
        try:
            start, end = float(line["start"]), float(line["end"])
        except (KeyError, TypeError, ValueError):
            continue
        text = str(line.get("text", ""))
        if st["uppercase"]:
            text = text.upper()
        out.append(
            f"Dialogue: 0,{_ass_time(start)},{_ass_time(end)},Default,,0,0,0,,"
            f"{_escape(text)}"
        )
    return "\n".join(out) + "\n"


def remap_lines(lines: list[dict], edit: EditList) -> list[dict]:
    """Shift caption lines onto the EDITED timeline (keep-cuts + speed).

    Ported from Clips Kitty `video_editor/captions.py:16`. A line may span
    several keep-ranges after a mid-line cut: keep the remapped portion from
    each and merge contiguous pieces back together. Lines fully removed drop
    out; playback speed compresses the timeline, captions compress with it.
    """
    if edit.keep is None:
        return _scale_speed(lines, edit.speed)
    out = []
    for line in lines:
        try:
            start, end = float(line["start"]), float(line["end"])
        except (KeyError, TypeError, ValueError):
            continue
        pieces = []
        for a, b in edit.keep:
            s, e = max(start, a), min(end, b)
            if e - s <= 0.05:
                continue
            new_s, new_e = edit.remap(s), edit.remap(e)
            if new_s is None or new_e is None:
                continue
            pieces.append((new_s, new_e))
        if not pieces:
            continue
        new_start = min(p[0] for p in pieces)
        new_end = max(p[1] for p in pieces)
        if new_end - new_start > 0.05:
            out.append({**line, "start": round(new_start, 2), "end": round(new_end, 2)})
    return _scale_speed(sorted(out, key=lambda l: l["start"]), edit.speed)


def _scale_speed(lines: list[dict], speed: float) -> list[dict]:
    if abs(speed - 1.0) < 0.01:
        return lines
    return [
        {**l, "start": round(float(l["start"]) / speed, 2), "end": round(float(l["end"]) / speed, 2)}
        for l in lines
    ]


def append_hook(ass: str, hook: dict, canvas: tuple[int, int] = (1080, 1920),
                language: str | None = None) -> str:
    """Burn the hook title (big text, top, first seconds) through the SAME
    ASS path as captions — correct at final resolution. Adds a Hook style +
    one event on layer 1 (above captions). Ported from video_editor/overlay.py.
    """
    text = _escape(str(hook.get("text", "")).strip().upper())
    if not text:
        return ass
    seconds = max(1.0, min(10.0, float(hook.get("seconds", 3.0) or 3.0)))
    font = caption_font_for(language, None) or "Arial Black"
    style = (
        f"Style: Hook,{font},110,&H00FFFFFF,&H000000FF,&H00000000,&H80000000,"
        f"-1,0,0,0,100,100,0,0,1,4,0,8,60,60,140,1"
    )
    event = f"Dialogue: 1,{_ass_time(0.0)},{_ass_time(seconds)},Hook,,0,0,0,,{text}"
    lines = ass.splitlines()
    for i, ln in enumerate(lines):
        if ln.startswith("Style: Default,"):
            lines.insert(i + 1, style)
            break
    lines.append(event)
    return "\n".join(lines) + "\n"


# Title-card presets: the short-form "big text over the clip" look. Each maps
# to an ASS style (font, size, alignment, margins); colour/size can be
# overridden per title by validated values.
TITLE_STYLES = {
    "pop":          {"font": "Arial Black", "size": 150, "align": 5, "ml": 60, "mr": 60, "mv": 0},
    "lower_third":  {"font": "Arial Black", "size": 100, "align": 2, "ml": 60, "mr": 60, "mv": 90},
    "top_banner":   {"font": "Arial Black", "size": 100, "align": 8, "ml": 60, "mr": 60, "mv": 140},
}


def clean_title(raw) -> dict | None:
    """Validate a title dict; None when absent/empty. Only known keys survive,
    times/sizes clamp, colour must be #RRGGBB."""
    if not isinstance(raw, dict):
        return None
    text = str(raw.get("text", "")).strip()
    if not text:
        return None
    style_name = raw.get("style") if raw.get("style") in TITLE_STYLES else "pop"

    def num(key, lo, hi, default):
        try:
            return max(lo, min(hi, float(raw.get(key, default))))
        except (TypeError, ValueError):
            return default

    out = {"text": text[:200], "start": num("start", 0.0, 3600.0, 0.0),
           "seconds": num("seconds", 0.3, 15.0, 2.5), "style": style_name}
    color = raw.get("color")
    if isinstance(color, str) and re.fullmatch(r"#[0-9a-fA-F]{6}", color.strip()):
        out["color"] = color.strip().upper()
    size = raw.get("size")
    if isinstance(size, (int, float)) and not isinstance(size, bool):
        out["size"] = int(max(40, min(220, size)))
    return out


def append_title(ass: str, title: dict, canvas: tuple[int, int] = (1080, 1920),
                 language: str | None = None) -> str:
    """Burn a title card through the SAME ASS path as captions/hook. Adds a
    Title style + one event on layer 3 (above everything). `title` is the
    cleaned output of clean_title; unknown style falls back to 'pop'."""
    if not title:
        return ass
    spec = TITLE_STYLES.get(title.get("style"), TITLE_STYLES["pop"])
    text = _escape(str(title.get("text", "")).strip())
    if not text:
        return ass
    font = caption_font_for(language, None) or spec["font"]
    size = int(title.get("size", spec["size"]))
    fill = title.get("color") or "#FFFFFF"
    start = max(0.0, float(title.get("start", 0.0)))
    end = start + max(0.3, float(title.get("seconds", 2.5)))
    style = (
        f"Style: Title,{font},{size},{_ass_hex(fill)},&H000000FF,&H00000000,"
        f"&H80000000,-1,0,0,0,100,100,0,0,1,4,0,{spec['align']},"
        f"{spec['ml']},{spec['mr']},{spec['mv']},1"
    )
    event = (f"Dialogue: 3,{_ass_time(start)},{_ass_time(end)},Title,,0,0,0,,"
             f"{text}")
    lines = ass.splitlines()
    for i, ln in enumerate(lines):
        if ln.startswith("Style: Default,"):
            lines.insert(i + 1, style)
            break
    lines.append(event)
    return "\n".join(lines) + "\n"
