"""vision — the researcher.

Responsibilities:
  1. Find candidate GTA 6 streams/VODs across YouTube / Twitch / Kick.
  2. Normalize, score, and de-duplicate them.
  3. Hand each candidate to summerhouse for editing.

Modes:
  --gather        Autonomous: search the web, then ingest results.
  --ingest        Feed a seed file of URLs (used to bootstrap from the
                  orchestrator's own web_search results).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.parse
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.config import load_config, env_or  # noqa: E402
from core.state import StateStore  # noqa: E402

# ---------------------------------------------------------------------------
# Web acquisition shim.
# Under Hermes the `web_search` tool is available; here we keep a small
# adapter so vision works either way. `gather_web()` is the autonomous path.
# ---------------------------------------------------------------------------
try:  # pragma: no cover - Hermes runtime only
    from hermes_tools import web_search as _hermes_web_search  # type: ignore
    HAVE_HERMES = True
except Exception:  # pragma: no cover
    HAVE_HERMES = False


def _hermes_gather(query: str, limit: int = 6):
    if not HAVE_HERMES:
        return []
    res = _hermes_web_search(query, limit=limit)
    out = []
    for item in res.get("data", {}).get("web", []):
        out.append({"url": item.get("url"), "title": item.get("title"),
                    "description": item.get("description")})
    return out


# ---- URL + platform normalisation -----------------------------------------

YOUTUBE_RE = re.compile(
    r"(?:https?://)?(?:www\.)?(?:youtube\.com|youtu\.be)/(?:watch\?v=)?([^&?\s]+)", re.I
)
TWITCH_RE = re.compile(r"twitch\.tv/(?:channels/)?([^&?\s]+)", re.I)
KICK_RE = re.compile(r"kick\.com/([^&?\s]+)", re.I)

PLATFORM_SCORES = {"youtube": 4, "twitch": 3, "kick": 2, "other": 1}
KEYWORD_SCORES = {
    "gta 6": 3, "grand theft auto": 3, "launch": 2, "gameplay": 2,
    "highlight": 2, "clips": 1, "shorts": 1, "stream": 1,
}
FORBIDDEN = {"youtu.be/invalid", "youtu.be/watch"}  # placeholder not used


def platform_from_url(url: str) -> str:
    parsed = urlparse(url)
    host = parsed.netloc.lower()
    if "youtube.com" in host or "youtu.be" in host:
        return "youtube"
    if "twitch.tv" in host:
        return "twitch"
    if "kick.com" in host:
        return "kick"
    return "other"


def extract_video_url(url: str) -> str:
    """Return a canonical video URL for the pipeline."""

    m = YOUTUBE_RE.search(url)
    if m:
        v = m.group(1)
        if v.startswith("watch?v="):
            return "https://www.youtube.com/watch?v=" + v.split("watch?v=")[-1]
        return "https://www.youtube.com/watch?v=" + v
    if TWITCH_RE.search(url):
        return url  # Twitch generator handles the rest
    if KICK_RE.search(url):
        return url
    return url


def score_candidate(url: str, title: str, desc: str) -> int:
    s = PLATFORM_SCORES.get(platform_from_url(url), 1)
    text = (title + " " + desc + " " + url).lower()
    for kw, w in KEYWORD_SCORES.items():
        if kw in text:
            s += w
    return s


def normalize(candidate: dict) -> dict:
    url = candidate.get("url", "")
    title = candidate.get("title", "")
    desc = candidate.get("description", "")
    video_url = extract_video_url(url)
    if video_url == url:
        video_url = url  # not a youtube video id; pass through
    return {
        "source_url": url,
        "video_url": video_url,
        "platform": platform_from_url(video_url),
        "title": title.strip(),
        "description": desc.strip(),
        "score": score_candidate(video_url, title, desc),
        "raw": candidate,
    }


# ---- gather ---------------------------------------------------------------

def gather_candidates(config: dict) -> list[dict]:
    """Run the web search and normalize the hits."""
    vision_cfg = config.get("vision", {})
    candidates: list[dict] = []
    seen = set()
    for query in vision_cfg.get("search_queries", []):
        hits = _hermes_gather(query, limit=vision_cfg.get("max_candidates_per_run", 6))
        for h in hits:
            if h.get("url") in seen:
                continue
            seen.add(h["url"])
            candidates.append(h)
    # Fall back to raw web_search result objects when hermes is unavailable.
    return [normalize(c) for c in candidates]


# ---- ContentRewards monetization research ---------------------------------
CONTENTREWARDS_JSON = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Clips/contentrewards_campaigns.json")


def research_contentrewards(store, quiet=False):
    """Surface ContentRewards clipping campaigns as monetization targets.

    The campaign list is refreshed by Jarvis scraping contentrewards.com/c/discover
    (a JS page, so it needs the browser). Vision loads the saved list and ranks the
    GTA 6 / Kai Cenat / IShowSpeed campaigns our clips can be submitted to.
    """
    try:
        data = json.loads(CONTENTREWARDS_JSON.read_text(encoding="utf-8"))
    except Exception:
        if not quiet:
            print("[vision] no ContentRewards campaign data yet")
        return []
    camps = data.get("campaigns", [])
    store.set_state("vision.contentrewards", json.dumps(
        {"count": len(camps), "scraped": data.get("scraped"), "campaigns": camps}))
    if not quiet:
        gta = [c for c in camps if "gta6" in c.get("tags", [])]
        print(f"[vision] ContentRewards: {len(camps)} campaigns ({len(gta)} GTA 6) loaded as monetization targets")
        for c in sorted(gta, key=lambda x: -(x.get("rate_per_1k") or x.get("pool", 0) / 1000))[:5]:
            rate = f"${c['rate_per_1k']}/1K" if c.get("rate_per_1k") else f"${c.get('pool', 0):,} pool"
            print(f"[vision]   * {c['name']} - {rate} - {c['url']}")
    return camps


# ---- CLI ------------------------------------------------------------------

def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="vision", description="Researcher bot")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--gather", action="store_true",
                   help="autonomously search the web for candidates")
    p.add_argument("--ingest", metavar="JSONL", help="read seed URLs from a JSONL file")
    p.add_argument("--top", type=int, default=None,
                   help="keep only this many best candidates")
    p.add_argument("--quiet", action="store_true", help="less console noise")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    config = load_config(Path(args.config))
    store = StateStore(Path(config["company"]["db"]))

    candidates: list[dict] = []
    if args.gather:
        candidates = gather_candidates(config)
        if not candidates:
            print("[vision] no candidates gathered (hermès web_tool unavailable)")
        research_contentrewards(store, args.quiet)
    elif args.ingest:
        with open(args.ingest, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                obj = json.loads(line)
                cand = normalize(obj)
                if cand["score"] < config["vision"]["candidate_score_threshold"]:
                    continue
                candidates.append(cand)
    else:
        print("[vision] nothing to do. Use --gather or --ingest")
        return 0

    # De-duplicate on video_url, keep best score.
    best: dict[str, dict] = {}
    for c in candidates:
        key = c["video_url"]
        if key not in best or c["score"] > best[key]["score"]:
            best[key] = c
    ranked = sorted(best.values(), key=lambda x: -x["score"])
    if args.top:
        ranked = ranked[: args.top]

    # Record + hand off to summerhouse.
    for c in ranked:
        task_id = store.add_task(
            bot="summerhouse", kind="clip_job",
            payload={"url": c["video_url"], "title": c["title"],
                     "platform": c["platform"], "score": c["score"]},
        )
        print(f"[vision] -> summerhouse #task{task_id} ({c['platform']}) {c['video_url']} "
              f"score={c['score']} title={c['title'][:60]}")

    store.set_state("vision.candidates_last_run",
                    json.dumps({"ranked": len(ranked), "handed": len(ranked)}))
    if not args.quiet:
        print(f"[vision] done: {len(ranked)} candidate(s) handed to summerhouse")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
