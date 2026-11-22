"""Minimal JSON-over-HTTP helper (stdlib only)."""

from __future__ import annotations

import json
import urllib.error
import urllib.request
from typing import Any

UserAgent = "Mozilla/5.0 (compatible; clips-company/1.0)"


def request(method: str, url: str, payload: dict | None = None,
            timeout: int = 30, headers: dict | None = None) -> dict[str, Any]:
    """Do a JSON request and return the parsed body. Raises on HTTP error."""
    req_headers = {
        "Content-Type": "application/json",
        "User-Agent": UserAgent,
    }
    if headers:
        req_headers.update(headers)
    data = None
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:  # noqa: S310
            raw = resp.read()
            text = raw.decode("utf-8", errors="replace")
            if not text.strip():
                return {}
            return json.loads(text)
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code} from {url}: {body}") from exc


def get_json(url: str, timeout: int = 30) -> dict[str, Any]:
    return request("GET", url, timeout=timeout)


def post_json(url: str, payload: dict, timeout: int = 30) -> dict[str, Any]:
    return request("POST", url, payload=payload, timeout=timeout)
