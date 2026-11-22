"""Window-scoring stage — the resilient replacement for Clips Kitty's
`analysis/highlights.py` + `analysis/fusion.py` LLM pass.

Contract (kept close to the original so a port is mechanical):
    score_windows(windows, llm) -> {"scored_by": "llm"|"fallback", "clips": [...]}

Each clip: {start, end, score, engagement, trending, hook, reason}. The LLM is
asked first (strict JSON, its own schema); if it is unavailable, refuses, or
returns nothing parseable, the stage degrades to the deterministic scorer instead
of killing the job — the failure mode that stalls Clips Kitty's whole queue.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterable

from .llm_resilient import LLMUnavailable, fallback_score, parse_clips_json

PROMPT = """You scout short-video clips from a stream VOD.

Transcript windows (start_s, end_s, text):
{windows}

Return JSON only: {{"clips": [{{"start": <s>, "end": <s>, "score": 0-100,
"engagement": 0-100, "trending": 0-100, "hook": "<=6 words", "reason": "<1 short sentence>"}}]}

Pick moments a clip would be built around. No markdown, no commentary."""


@dataclass
class Window:
    start: float
    end: float
    text: str = ""
    energy: float = 0.0  # 0..1 loudness/excitement for this window


def _prompt(windows: list[Window]) -> str:
    lines = [f"- {w.start:.1f}s-{w.end:.1f}s: {w.text.strip()}" for w in windows]
    return PROMPT.replace("{windows}", "\n".join(lines) or "(no transcript)")


def _num(v: Any, default: float | None = None) -> float | None:
    try:
        f = float(v)
    except (TypeError, ValueError):
        return default
    return f if f == f else default  # NaN guard


def _normalize(raw: Iterable[dict] | None, windows: list[Window]) -> list[dict]:
    """Coerce the model's clips into our contract, clamped to the window bounds."""
    if not raw:
        return []
    lo = min(w.start for w in windows)
    hi = max(w.end for w in windows)
    out: list[dict] = []
    seen: set[tuple[int, int]] = set()
    for c in raw:
        if not isinstance(c, dict):
            continue
        start = _num(c.get("start"), -1.0)
        end = _num(c.get("end"), -1.0)
        if start is None or end is None or start < 0 or end <= start:
            continue
        start = max(lo, min(hi, start))
        end = max(lo, min(hi, end))
        if end <= start:
            continue
        key = (round(start), round(end))
        if key in seen:
            continue
        seen.add(key)
        out.append({
            "start": round(start, 2), "end": round(end, 2),
            "score": _num(c.get("score"), 50.0),
            "engagement": _num(c.get("engagement"), 50.0),
            "trending": _num(c.get("trending"), 50.0),
            "hook": str(c.get("hook") or "").strip()[:60],
            "reason": str(c.get("reason") or "").strip()[:160],
        })
    return out


def _fallback(windows: list[Window]) -> list[dict]:
    out = []
    for w in windows:
        text = (w.text or "").strip()
        out.append({
            "start": round(w.start, 2), "end": round(w.end, 2),
            "score": fallback_score(text, w.energy),
            "engagement": None, "trending": None,
            "hook": " ".join(text.split()[:6])[:60],
            "reason": "deterministic fallback (LLM unavailable)",
        })
    return out


def _top(clips: list[dict], max_clips: int, min_score: float) -> list[dict]:
    ranked = sorted(clips, key=lambda c: (c.get("score") or 0), reverse=True)
    return [c for c in ranked if (c.get("score") or 0) >= min_score][:max_clips]


def score_windows(windows: list[Window], llm: Any = None, max_clips: int = 5,
                  min_score: float = 20.0) -> dict:
    """Score transcript windows into clip candidates.

    `llm` is any object with `generate(prompt, json_mode=...) -> str` (our
    ResilientLLM qualifies). Never raises: a dead LLM degrades to the
    deterministic scorer and says so in `fallback_reason`.
    """
    windows = [w for w in windows if w is not None]
    if not windows:
        return {"scored_by": "none", "clips": [], "fallback_reason": "no windows"}
    if llm is not None:
        try:
            raw = llm.generate(_prompt(windows), json_mode=True)
            clips = _normalize(parse_clips_json(raw), windows)
            if clips:
                return {"scored_by": "llm", "clips": _top(clips, max_clips, min_score)}
            reason = "llm returned nothing parseable"
        except LLMUnavailable as e:
            reason = f"llm unavailable: {e}"
        except Exception as e:  # a broken backend must not kill the job
            reason = f"llm error: {type(e).__name__}: {e}"
    else:
        reason = "no llm configured"
    return {"scored_by": "fallback", "clips": _top(_fallback(windows), max_clips, min_score),
            "fallback_reason": reason}
