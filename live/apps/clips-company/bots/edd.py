"""Edd — the researcher.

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
from datetime import datetime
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
    edd_cfg = config.get("edd", {})
    candidates: list[dict] = []
    seen = set()
    queries = [(q, edd_cfg.get("max_candidates_per_run", 6))
               for q in edd_cfg.get("search_queries", [])]
    # Watched creators: catch new GTA 6 VODs from the streamers behind the
    # ContentRewards campaigns. `joined` filters once the user names his set.
    seen_streamers = set()
    for w in load_watchlist():
        s = (w.get("streamer") or "").strip()
        if not s or w.get("joined") is False or s.lower() in seen_streamers:
            continue
        seen_streamers.add(s.lower())
        queries.append((f"{s} GTA 6 VOD stream", edd_cfg.get("streamer_query_limit", 3)))
    for query, limit in queries:
        hits = _hermes_gather(query, limit=limit)
        for h in hits:
            if h.get("url") in seen:
                continue
            seen.add(h["url"])
            candidates.append(h)
    # Fall back to raw web_search result objects when hermes is unavailable.
    return [normalize(c) for c in candidates]


# ---- ContentRewards monetization research ---------------------------------
CONTENTREWARDS_JSON = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Clips/contentrewards_campaigns.json")
JOINED_JSON = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Clips/contentrewards_joined.json")
FINALIZE_MAP = Path("C:/Users/Gideonatrix/clips-company/logs/finalize_map.json")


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
            print("[edd] no ContentRewards campaign data yet")
        return []
    camps = data.get("campaigns", [])
    store.set_state("edd.contentrewards", json.dumps(
        {"count": len(camps), "scraped": data.get("scraped"), "campaigns": camps}))
    watch = load_watchlist()
    store.set_state("edd.watchlist", json.dumps(
        {"count": len(watch), "streamers": watch}, ensure_ascii=False))
    if not quiet:
        gta = [c for c in camps if "gta6" in c.get("tags", [])]
        print(f"[edd] ContentRewards: {len(camps)} campaigns ({len(gta)} GTA 6) loaded as monetization targets")
        for c in sorted(gta, key=lambda x: -(x.get("rate_per_1k") or x.get("pool", 0) / 1000))[:5]:
            rate = f"${c['rate_per_1k']}/1K" if c.get("rate_per_1k") else f"${c.get('pool', 0):,} pool"
            print(f"[edd]   * {c['name']} - {rate} - {c['url']}")
    return camps


# ---- Streamer watchlist (parsed from the campaign names) -------------------

STREAMER_NOISE = {"gta", "6", "vi", "marathon", "campaign", "clipping", "clips",
                  "pool", "stream", "cpm", "x", "and", "the", "with", "part", "of"}
STREAMER_BRANDS = {"puffco", "expedia", "1win"}


def parse_streamers(name: str) -> list[str]:
    """Pull creator names out of a campaign title.

    The Discover export has no streamer column — the creator only lives inside
    the name ("$5,000 Dylan Page GTA VI Marathon Campaign", "BenDaDonnn x Puffco
    GTA 6"). Split on '/' and ' x ', then drop GTA/campaign noise and brand
    partners so what remains is the creator(s) to watch.
    """
    out: list[str] = []
    for part in re.split(r"\s*/\s*|\s+[xX]\s+", name):
        toks = []
        for t in re.split(r"\s+", part.strip()):
            core = t.strip("|-–—.,:")
            if not core or core.lower() in STREAMER_NOISE or core.lower() in STREAMER_BRANDS:
                continue
            if re.fullmatch(r"\$[\d,\.]+", t):
                continue
            toks.append(core)
        if toks:
            out.append(" ".join(toks))
    return out


def match_campaign(cand: dict, watchlist: list[dict]) -> dict | None:
    """Pick the single ContentRewards campaign this candidate maps to.

    "One campaign per post ever" makes a wrong guess worse than none, so match
    the title first and only fall back to the description when it names exactly
    one watched creator (compilations that mention several map to None).
    """
    def as_campaign(w: dict) -> dict:
        return {"streamer": w["streamer"], "name": w["campaign"], "url": w["url"],
                "model": w["model"], "tags": w.get("tags", [])}

    def best(hits: list[dict]) -> dict | None:
        if not hits:
            return None
        hits = sorted(hits, key=lambda w: (w.get("joined") is not True,
                                          w.get("model") != "pool",
                                          -(w.get("pool") or 0)))
        return as_campaign(hits[0])

    title = cand.get("title", "").lower()
    desc = cand.get("description", "").lower()
    w = best([x for x in watchlist
              if x.get("streamer") and str(x["streamer"]).lower() in title])
    if w:
        return w
    desc_hits = [x for x in watchlist
                 if x.get("streamer") and str(x["streamer"]).lower() in desc]
    if len({x["streamer"].lower() for x in desc_hits}) == 1:
        return best(desc_hits)
    return None


def _vid(url: str) -> str:
    return (url or "").split("v=")[-1].split("&")[0]


def _finalized_keys() -> set[str]:
    """Video ids/URLs Eddy already finalized (survives a `tasks` wipe).

    The queue is not durable — a bare `DELETE FROM tasks` resets the de-dup —
    so also read Eddy's out-of-queue finalize_map.json, which is append-only.
    """
    out: set[str] = set()
    try:
        m = json.loads(FINALIZE_MAP.read_text(encoding="utf-8"))
    except Exception:
        return out
    for vid, rec in m.items():
        out.add(str(vid))
        u = (rec or {}).get("url")
        if u:
            out.add(u)
    return out


def load_joined() -> set[str]:
    """Campaign names the user actually joined (empty = nothing declared yet)."""
    try:
        data = json.loads(JOINED_JSON.read_text(encoding="utf-8"))
    except Exception:
        return set()
    if isinstance(data, dict):
        return {str(x) for x in (data.get("joined") or [])}
    return {str(x) for x in data}


def load_watchlist() -> list[dict]:
    """Creator watchlist derived from the ContentRewards campaigns.

    `joined` is True/False once `contentrewards_joined.json` lists the user's
    campaigns, None while it is undeclared; gather skips entries marked False.
    """
    try:
        data = json.loads(CONTENTREWARDS_JSON.read_text(encoding="utf-8"))
    except Exception:
        return []
    joined = load_joined()
    out = []
    for c in data.get("campaigns", []):
        is_joined = (c.get("name") in joined) if joined else None
        for s in parse_streamers(c.get("name", "")):
            out.append({"streamer": s, "campaign": c.get("name"), "url": c.get("url"),
                        "model": c.get("model"), "tags": c.get("tags", []), "joined": is_joined})
    return out


# ---- Trend research (what's hot about GTA 6 right now) --------------------
TRENDS_NOTE = Path("D:/mysecondbrain_gideonatrix/mysecondbrain/Clips/GTA6_trends.md")

def research_trends(store, quiet=False):
    """Research current trending GTA 6 content + viral title patterns. Delegates the
    web research to the gateway agent (which has web_search), so it works standalone.
    Result feeds Eddy (what to clip) and Didi (what titles work)."""
    from core.gateway import gateway_chat, extract_json
    prompt = ("Research what is CURRENTLY trending about GTA 6 this week on YouTube Shorts and TikTok: "
              "the hot moments/topics people are posting, and the viral title/hook patterns that are working. "
              "Use web search for real, current results. Respond with ONLY JSON: "
              '{"topics":[".."],"keywords":[".."],"title_patterns":[".."],"hot_moments":[".."]}')
    try:
        reply = gateway_chat(prompt, title="edd trend research")
        trends = extract_json(reply, {"topics":[],"keywords":[],"title_patterns":[],"hot_moments":[]})
    except Exception:
        trends = {"topics":[],"keywords":[],"title_patterns":[],"hot_moments":[]}
    trends["researched_at"] = datetime.now().isoformat(timespec="seconds")
    store.set_state("edd.trends", json.dumps(trends, ensure_ascii=False))
    try:
        TRENDS_NOTE.parent.mkdir(parents=True, exist_ok=True)
        md = "# GTA 6 trends (researched " + trends["researched_at"] + ")\n\n"
        for k in ("topics","hot_moments","keywords","title_patterns"):
            md += "## " + k + "\n" + "\n".join("- " + str(x) for x in trends.get(k, [])) + "\n\n"
        TRENDS_NOTE.write_text(md, encoding="utf-8")
    except Exception:
        pass
    if not quiet:
        print(f"[edd] trends researched: {len(trends.get('topics',[]))} topics, "
              f"{len(trends.get('keywords',[]))} keywords, {len(trends.get('title_patterns',[]))} title patterns", flush=True)
    return trends

def build_research(cand: dict, trends: dict) -> dict:
    """Per-video research brief that flows Edd -> Eddy -> Didi. Eddy uses it to
    know what to caption/title and which sections matter; Didi uses it to know
    what to type when posting. Grounded in the candidate + Edd's trend research."""
    text = (cand.get("title", "") + " " + cand.get("description", "")).lower()
    kw = [k for k in trends.get("keywords", []) if k and str(k).lower() in text]
    topics = [t for t in trends.get("topics", []) if t and str(t).lower() in text]
    hot = [str(m) for m in trends.get("hot_moments", [])][:6]
    focus = hot or ["funny fails and glitches", "hype reactions", "chaotic or high-skill moments"]
    angle = ("Lean into: " + ", ".join(map(str, (topics + kw)[:3]))) if (topics or kw) else \
            "React to the most chaotic/funny moment; keep it honest"
    return {
        "source": "edd",
        "why_hot": (topics + kw)[:8],
        "hook": (cand.get("description", "") or cand.get("title", ""))[:200],
        "clip_focus": focus,
        "caption_angle": angle,
        "title_patterns": trends.get("title_patterns", [])[:5],
        "hashtags": ["#" + re.sub(r"[^a-z0-9]", "", str(k).lower()) for k in (kw + ["GTA6"])[:6] if str(k).strip()],
        "description": cand.get("description", "")[:500],
        "researched_at": trends.get("researched_at", ""),
    }


def load_trends(store):
    try:
        return json.loads(store.get_state("edd.trends") or "{}")
    except Exception:
        return {}


def build_brief(trends: dict, grounded: list[dict], ranked: list[dict]) -> dict:
    """Research brief persisted for Eddy (clipping) and Didi (posting).

    Eddy reads ``brief["brief"]`` (forwarded as the engine's research_context)
    and ``brief["clip_focus"]`` (the sections to highlight); Didi reads
    ``brief["trends"]`` for keywords/title patterns. Kept in one place so the
    writer and the readers cannot drift apart.
    """
    clip_focus: list[str] = []
    for c in grounded:
        for f in (c.get("research", {}) or {}).get("clip_focus", []) or []:
            if f and str(f) not in clip_focus:
                clip_focus.append(str(f))
    if not clip_focus:
        clip_focus = [str(m) for m in trends.get("hot_moments", [])][:8]
    context = (
        "GTA 6 trend research ({}): topics: {} | hot moments: {} | "
        "title patterns: {} | clip focus: {}"
    ).format(
        trends.get("researched_at", ""),
        "; ".join(map(str, trends.get("topics", []))) or "n/a",
        "; ".join(map(str, trends.get("hot_moments", []))) or "n/a",
        "; ".join(map(str, trends.get("title_patterns", []))) or "n/a",
        "; ".join(clip_focus[:8]) or "n/a",
    )
    return {
        "trends": trends,
        "grounded": grounded,
        "all_ranked": ranked,
        "brief": context,
        "clip_focus": clip_focus[:8],
        "researched_at": trends.get("researched_at", ""),
    }


# ---- CLI ------------------------------------------------------------------

def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="edd", description="Researcher bot")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--dispatch", metavar="JSON", help="run one research task from Ed")
    p.add_argument("--task-id", type=int, default=None, help="queue task id to complete when dispatched")
    p.add_argument("--trends", action="store_true", help="research current GTA 6 trends")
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
    if args.dispatch:
        dp = json.loads(args.dispatch)
        if dp.get("kind") == "trend_research" or args.trends:
            trends = research_trends(store, args.quiet)
            if args.task_id:
                store.complete_task(args.task_id, {"research": "trends",
                                                   "topics": len(trends.get("topics", [])),
                                                   "keywords": len(trends.get("keywords", []))})
            return 0
        research_contentrewards(store, args.quiet)
        candidates = gather_candidates(config)
    elif args.trends:
        research_trends(store, args.quiet)
        return 0
    elif args.gather:
        candidates = gather_candidates(config)
        if not candidates:
            print("[edd] no candidates gathered (hermès web_tool unavailable)")
        research_contentrewards(store, args.quiet)
    elif args.ingest:
        with open(args.ingest, encoding="utf-8") as fh:
            for line in fh:
                line = line.strip()
                if not line:
                    continue
                obj = json.loads(line)
                cand = normalize(obj)
                if cand["score"] < config["edd"]["candidate_score_threshold"]:
                    continue
                candidates.append(cand)
    else:
        print("[edd] nothing to do. Use --gather or --ingest")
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

    # Record + hand off to Eddy, annotated with what's trending so he edits to match.
    trends = load_trends(store)
    trend_kw = trends.get("keywords", []) + trends.get("topics", [])
    # ---- Research gate (user requirement): Edd only downloads content that his
    # own research backs. A web hit is download-allowed when it matches the
    # trending keywords/topics Edd researched, OR when it is one of the
    # ContentRewards monetization campaigns Edd's research surfaced. Everything
    # else is parked (it did not come from Edd's info search), so Eddy never
    # sees it as a download.
    cr_campaigns = json.loads(store.get_state("edd.contentrewards") or "{}").get("campaigns", [])
    cr_url_ids = {c.get("url") for c in cr_campaigns if c.get("url")}

    def research_grounded(cand: dict) -> bool:
        text = (cand.get("title", "") + " " + cand.get("description", "")).lower()
        matched = [k for k in trend_kw if k and str(k).lower() in text]
        grounded_by_trend = bool(matched)
        grounded_by_campaign = cand.get("video_url") in cr_url_ids
        return grounded_by_trend or grounded_by_campaign

    grounded: list[dict] = []
    for c in ranked:
        if research_grounded(c):
            grounded.append(c)

    # Hand each research-grounded candidate to Eddy as a clip_job, carrying the
    # per-video research brief (why_hot / clip_focus / caption_angle / hashtags)
    # that run_single forwards to Didi's post_job. De-duplicate on URL so a
    # re-run (auto-cadence) does not pile up repeat clip_jobs for the same video.
    handed = 0
    seen_clip_jobs: set[str] = _finalized_keys()
    for row in store.conn.execute("SELECT payload FROM tasks WHERE bot='eddy' AND kind='clip_job'"):
        try:
            u = json.loads(row["payload"]).get("url")
        except Exception:
            u = None
        if u:
            seen_clip_jobs.add(u)
            seen_clip_jobs.add(_vid(u))
    watch = load_watchlist()
    for c in grounded:
        c["research"] = build_research(c, trends)
        if c["video_url"] in seen_clip_jobs or _vid(c["video_url"]) in seen_clip_jobs:
            continue
        basis = [k for k in trend_kw
                 if k and str(k).lower() in (c["title"] + " " + c.get("description", "")).lower()][:6]
        store.add_task(
            bot="eddy", kind="clip_job",
            payload={"url": c["video_url"], "title": c["title"],
                     "platform": c["platform"], "score": c["score"],
                     "trend_basis": basis, "research": c["research"],
                     "campaign": match_campaign(c, watch)},
        )
        seen_clip_jobs.add(c["video_url"])
        handed += 1
        if not args.quiet:
            print(f"[edd] -> Eddy clip_job {c['video_url']} score={c['score']} "
                  f"title={c['title'][:60]}", flush=True)

    # Persist the research brief so Didi (posting) and Eddy (clipping) can read it
    # later, even when they pick up a task on another cycle.
    brief = build_brief(trends, grounded, ranked)
    store.set_state("edd.research_brief", json.dumps(brief, ensure_ascii=False))
    store.set_state("edd.candidates_last_run",
                    json.dumps({"ranked": len(ranked), "handed": handed,
                                "untrended_parked": len(ranked) - len(grounded)}))
    if args.task_id:
        store.complete_task(args.task_id, {"research": "gather+contentrewards",
                                           "ranked": len(ranked), "handed_to_eddy": handed})
    if not args.quiet:
        print(f"[edd] done: {len(ranked)} ranked, {handed} handed to Eddy", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
