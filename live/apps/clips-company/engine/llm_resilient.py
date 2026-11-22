"""Resilient local-LLM client — first module of our own clipping engine.

Why this exists: Clips Kitty's analysis stage dies on the first transport error
from a dead local Ollama (bounded retry, one host, no circuit breaker, no
degraded mode), so a stalled LLM means 0 clips for the whole queue. This module
adds the three things that design lacks:

  * multi-host failover (primary -> secondary) per request
  * a circuit breaker (opens after N consecutive failures, cooldown, half-open
    probe) so a dead LLM fails in milliseconds instead of stalling the queue
  * a deterministic fallback scorer, so a job still yields clips when every
    LLM host is down

Stdlib only (urllib), no third-party deps. Interface is intentionally compatible
with the shape our engine needs: generate(prompt, json_mode=...) -> str, plus
parse_clips_json() for the tolerant JSON read.
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.request

DEFAULT_TIMEOUT = 60.0


class LLMError(RuntimeError):
    """Terminal model refusal (4xx) — asking again won't help."""


class LLMUnavailable(RuntimeError):
    """Every host failed / the breaker is open. Callers should degrade, not die."""

    def __init__(self, message: str, host_errors: dict[str, str] | None = None):
        super().__init__(message)
        self.host_errors = host_errors or {}


class Circuit:
    """Per-host circuit breaker: closed -> open -> half-open -> closed."""

    def __init__(self, threshold: int = 3, cooldown: float = 120.0):
        self.threshold = threshold
        self.cooldown = cooldown
        self.failures = 0
        self.opened_at: float | None = None
        self.state = "closed"  # closed | open | half-open

    def allow(self) -> bool:
        if self.state == "closed":
            return True
        if self.state == "open":
            if self.opened_at is not None and time.monotonic() - self.opened_at >= self.cooldown:
                self.state = "half-open"
                return True
            return False
        return True  # half-open: one probe request is allowed

    def record_success(self) -> None:
        self.failures = 0
        self.opened_at = None
        self.state = "closed"

    def record_failure(self) -> None:
        self.failures += 1
        if self.state == "half-open" or self.failures >= self.threshold:
            self.state = "open"
            self.opened_at = time.monotonic()


class ResilientLLM:
    """Failover + breaker around a list of Ollama-compatible hosts."""

    def __init__(self, hosts: list[str], model: str, timeout: float = DEFAULT_TIMEOUT,
                 breaker_threshold: int = 3, breaker_cooldown: float = 120.0):
        if not hosts:
            raise ValueError("at least one host is required")
        self.hosts = [h.rstrip("/") for h in hosts]
        self.model = model
        self.timeout = timeout
        self.breakers = {h: Circuit(breaker_threshold, breaker_cooldown) for h in self.hosts}

    # ------------------------------------------------------------------ utils
    def _post(self, host: str, payload: dict) -> str:
        req = urllib.request.Request(
            host + "/api/generate",
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            body = resp.read().decode("utf-8", "replace")
        return json.loads(body).get("response", "")

    # -------------------------------------------------------------- generate
    def generate(self, prompt: str, json_mode: bool = False) -> str:
        """Ask the first healthy host. Failover per host, breaker per host.

        Mirrors Clips Kitty's useful detail: JSON mode is dropped after the first
        attempt (local models fence JSON), and a 4xx is terminal.
        """
        host_errors: dict[str, str] = {}
        use_format = json_mode
        for host in self.hosts:
            circuit = self.breakers[host]
            if not circuit.allow():
                host_errors[host] = "circuit open"
                continue
            payload = {"model": self.model, "prompt": prompt, "stream": False}
            if use_format:
                payload["format"] = "json"
            try:
                text = self._post(host, payload)
                circuit.record_success()
                return text
            except urllib.error.HTTPError as e:
                body = ""
                try:
                    body = e.read().decode("utf-8", "replace")[:200]
                except Exception:
                    pass
                if 400 <= e.code < 500:
                    # Terminal: bad request / unknown model. Do not fail over.
                    raise LLMError(f"{host} refused ({e.code}): {body}") from e
                host_errors[host] = f"HTTP {e.code}: {body}"
                circuit.record_failure()
            except (urllib.error.URLError, TimeoutError, ConnectionError, OSError) as e:
                host_errors[host] = f"{type(e).__name__}: {e}"
                circuit.record_failure()
            use_format = False  # second attempt onward: no JSON mode
        raise LLMUnavailable("all LLM hosts failed", host_errors)

    def healthy_hosts(self) -> list[str]:
        return [h for h in self.hosts if self.breakers[h].allow()]


# ------------------------------------------------------------- tolerant JSON
_FENCE = re.compile(r"^```(?:json)?\s*|\s*```$")


def _balanced_objects(text: str):
    """Yield each balanced top-level {...} chunk, so stray prose braces can't
    mis-span the parse (first '{' to last '}' would swallow "{is} ... {more}").
    Quoted braces and escaped quotes are handled."""
    start = text.find("{")
    while start != -1:
        depth, in_str, esc = 0, False, False
        for i in range(start, len(text)):
            ch = text[i]
            if in_str:
                if esc:
                    esc = False
                elif ch == "\\":
                    esc = True
                elif ch == '"':
                    in_str = False
                continue
            if ch == '"':
                in_str = True
            elif ch == "{":
                depth += 1
            elif ch == "}":
                depth -= 1
                if depth == 0:
                    yield text[start:i + 1]
                    break
        start = text.find("{", start + 1)


def _shape(data: Any) -> list | None:
    if isinstance(data, list):
        return data
    for key in ("clips", "windows", "candidates"):
        if isinstance(data.get(key), list):
            return data[key]
    return None


def parse_clips_json(raw: str) -> list | None:
    """Tolerant read: strip code fences, then try each balanced JSON object until
    one parses into our shape.

    Returns None when nothing usable is present, [] when the model validly found
    no clips — the caller must not treat those the same way.
    """
    text = _FENCE.sub("", (raw or "").strip())
    for chunk in _balanced_objects(text):
        try:
            data = json.loads(chunk)
        except json.JSONDecodeError:
            continue
        shaped = _shape(data)
        if shaped is not None:
            return shaped
    return None


# ------------------------------------------------------- deterministic fallback
# Used only when every LLM host is down. Deliberately simple and explainable:
# a weighted hype lexicon over the transcript window plus the audio energy, so a
# job still produces ranked clips instead of dying.
HYPE_LEXICON = {
    "no way": 3, "what": 2, "insane": 4, "crazy": 4, "mad": 3, "dead": 3,
    "laugh": 3, "lmao": 4, "lol": 2, "win": 3, "won": 3, "first": 2,
    "finally": 3, "never": 2, "ever": 2, "best": 3, "worst": 2, "kill": 3,
    "killed": 3, "shot": 2, "die": 3, "died": 3, "fire": 3, "goat": 4,
    "clutch": 4, "epic": 4, "huge": 3, "massive": 3, "brutal": 4, "clean": 2,
    "oh my god": 5, "omg": 4, "unbelievable": 4, "wow": 3, "reaction": 2,
}
_NEGATIONS = {"not", "no", "never", "nobody", "nothing"}


def fallback_score(text: str, energy: float = 0.0) -> float:
    """0-100 deterministic clip score for one transcript window."""
    words = re.findall(r"[a-z']+", (text or "").lower())
    if not words:
        return 0.0
    score = 0.0
    for i, w in enumerate(words):
        if w in HYPE_LEXICON:
            # negation up to three words back ("not insane", "not at all insane"),
            # but "no way" is an exclamation, not a negation of what follows.
            negated = False
            for j in range(i - 1, max(-1, i - 4), -1):
                if words[j] in _NEGATIONS:
                    if words[j] == "no" and j + 1 < len(words) and words[j + 1] == "way":
                        break
                    negated = True
                    break
            score += HYPE_LEXICON[w] * (-1 if negated else 1)
    # density, not length: a 20s window and a 2min window compare fairly
    density = score / max(1, len(words)) * 20.0
    energy_term = max(0.0, min(1.0, float(energy))) * 15.0
    return round(max(0.0, min(100.0, density * 8.0 + energy_term)), 1)
