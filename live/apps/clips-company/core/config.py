"""Configuration loader + defaults for clips-company.

Secrets live in a local .env file (never committed) and are read from
the environment. The rest of the config lives in config.yaml.
"""

from __future__ import annotations

import os
from pathlib import Path

import yaml

BASE_DIR = Path(__file__).resolve().parent.parent
DEFAULT_CONFIG = BASE_DIR / "config.yaml"

DEFAULTS = {
    "company": {
        "name": "Clips Company",
        "db": str(BASE_DIR / "data" / "company.db"),
        "log_dir": str(BASE_DIR / "logs"),
        "clips_dir": str(BASE_DIR / "clips"),
    },
    "clips_studio": {
        "api_base": "http://127.0.0.1:8765",
        "poll_interval_s": 5,
    },
    "edd": {
        "search_queries": [
            "GTA 6 YouTube live VOD stream gameplay",
            "GTA 6 Twitch VOD gameplay Part 1",
            "GTA 6 Kick stream clips 2026",
        ],
        "candidate_score_threshold": 6,
        "max_candidates_per_run": 6,
    },
    "eddy": {
        "post_schedule": {
            "enabled": True,
            "dry_run": False,  # set True to preview without posting
            "platforms": ["youtube_shorts", "tiktok", "instagram_reels"],
        },
        "post_window_hours": 24,
        "post_window_minutes": 60,
        "poll_interval_s": 10,
    },
    "natrix": {
        "report_interval_s": 300,
        "max_pending_per_bot": 5,
        "assign_interval_s": 60,
    },
    "didi": {"post_schedule": {"enabled": True, "dry_run": True,
             "platforms": ["youtube_shorts","tiktok","instagram_reels"]}, "post_window_minutes": 120},
    "dexter": {},
    "ed": {},
    "friday": {},
    "queue": {
        "max_pending_per_bot": 5,
    },
}


def load_config(path: Path | None = None) -> dict:
    cfg = dict(DEFAULTS)
    if path is None:
        path = DEFAULT_CONFIG
    if Path(path).exists():
        with open(path, encoding="utf-8") as fh:
            user = yaml.safe_load(fh) or {}
        deep_merge(cfg, user)
    return cfg


def deep_merge(base: dict, override: dict) -> dict:
    for key, value in override.items():
        if key in base and isinstance(base[key], dict) and isinstance(value, dict):
            deep_merge(base[key], value)
        else:
            base[key] = value
    return base


def env_or(env_keys: list[str], default: str | None = None) -> str | None:
    for key in env_keys:
        value = os.environ.get(key)
        if value:
            return value
    return default
