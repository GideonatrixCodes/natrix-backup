"""Didi — the poster + viral title re-editor.

Takes finished clips from Eddy, regenerates high-CTR viral titles/captions/hashtags
via the gateway LLM, stores them in the analytics DB (Viral Studio), and schedules
posts. Posting is credential-gated: dry-run until platform keys are supplied.
"""
from __future__ import annotations
import argparse, json, os, sqlite3, sys
from datetime import datetime, timedelta
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.config import load_config
from core.state import StateStore
from core.gateway import gateway_chat, extract_json

SECRET_KEYS = {
    "youtube_shorts": ["YOUTUBE_API_KEY","YOUTUBE_CHANNEL_ID"],
    "tiktok": ["TIKTOK_CLIENT_ID","TIKTOK_CLIENT_SECRET","TIKTOK_CALLBACK_URL"],
    "instagram_reels": ["INSTAGRAM_ACCESS_TOKEN"],
}
ANALYTICS_DB = Path("C:/Users/GideoNatrix/jarvis-network/analytics.db")

def env_or(keys, default=""):
    for k in (keys if isinstance(keys,list) else [keys]):
        v = os.environ.get(k)
        if v: return v
    return default

def has_secrets(platforms):
    missing = {p:[] for p in platforms}
    for p in platforms:
        for key in SECRET_KEYS.get(p,[]):
            if not env_or([key]).strip(): missing[p].append(key)
    return {p:not missing[p] for p in platforms}, missing

def load_trends(store):
    try:
        return json.loads(store.get_state("edd.trends") or "{}")
    except Exception:
        return {}

def ensure_fresh_trends(store, max_age_hours=24):
    """Collaborate with Edd: if trend research is stale, queue Edd to refresh it."""
    t = load_trends(store)
    ra = t.get("researched_at")
    stale = True
    if ra:
        try:
            stale = (datetime.now() - datetime.fromisoformat(ra)).total_seconds() > max_age_hours*3600
        except Exception:
            pass
    if stale:
        dup = store.conn.execute("SELECT COUNT(*) c FROM tasks WHERE bot='edd' AND kind='trend_research' AND status IN ('pending','processing')").fetchone()
        if not dup["c"]:
            store.add_task(bot="edd", kind="trend_research", payload={"kind":"trend_research"})
    return t

def campaign_hint(campaign) -> str:
    """Normalise the campaign field into a prompt hint.

    Eddy's paths emit either a dict ({streamer,name,url,model,tags}) or a plain
    string (finalize_map.json). Missing -> empty string; we never invent one.
    """
    if isinstance(campaign, dict):
        bits = []
        for k in ("streamer", "name", "url", "model", "tags"):
            v = campaign.get(k)
            if not v:
                continue
            bits.append(f"{k}=" + (", ".join(map(str, v)) if isinstance(v, list) else str(v)))
        return " ".join(bits)
    if isinstance(campaign, str) and campaign.strip():
        return "name=" + campaign.strip()
    return ""


def viral_boost(title, video_id, trends=None, reasons=None, research=None, campaign=None):
    trends = trends or {}
    brief = {}
    try:
        brief = json.loads(store.get_state("edd.research_brief") or "{}")
    except Exception:
        pass
    edtrends = brief.get("trends") or {}
    keywords = trends.get("keywords", []) + edtrends.get("keywords", [])
    title_patterns = trends.get("title_patterns", []) + edtrends.get("title_patterns", [])
    trend_hint = ""
    if keywords:
        trend_hint = ("\nCurrently trending keywords: " + ", ".join(map(str, keywords[:10])) +
                      ". Viral title patterns working now: " + " | ".join(map(str, title_patterns[:5])) +
                      ". Lean into these where honest.")
    research_hint = ""
    if research:
        research_hint = ("\nRESEARCH BRIEF from Edd (ground ALL copy in this — it is what the video is about): "
                         + "Why it's hot: " + ", ".join(map(str, research.get("why_hot", []) or []))
                         + ". Hook: " + str(research.get("hook", ""))[:200]
                         + ". Best sections to highlight: " + ", ".join(map(str, research.get("clip_focus", []) or []))
                         + ". Caption angle: " + str(research.get("caption_angle", ""))
                         + ". Suggested hashtags: " + " ".join(map(str, research.get("hashtags", []) or []))
                         + ". Source description: " + str(research.get("description", ""))[:300])
    brief_hint = ""
    if brief.get("brief"):
        brief_hint = ("\n\nED RESEARCH BRIEF (also from Edd's info search — the brief Ed produced, so you know what to type): "
                      + json.dumps(brief["brief"], ensure_ascii=False)[:1200])
    fix_hint = ("\\nThis video is UNDERPERFORMING because: " + "; ".join(reasons) + ". Fix that specific weakness.") if reasons else ""
    ch = campaign_hint(campaign)
    campaign_line = (
        "\\nTARGET CAMPAIGN — one campaign per post, ever. Write the titles, caption and hashtags "
        "for THIS campaign's streamer and tags; do not generically spray #gta6. Campaign: " + ch
        if ch else
        "\\nNo target campaign supplied — keep the copy honest and broad; do NOT invent a campaign."
    )
    prompt = ("You are a viral YouTube/TikTok strategist for a reaction channel (GTA 6, Kai Cenat, "
              "IShowSpeed). For the video below write 3 high-CTR titles (curiosity-driven, honest, no fake "
              "claims), 1 short punchy caption, and 6 hashtags. Video: " + title + trend_hint + research_hint + campaign_line + fix_hint +
              '\nRespond with ONLY JSON: {"titles":["..","..",".."],"caption":"..","hashtags":"#.. #.."}')
    reply = gateway_chat(prompt, title="didi viral boost")
    v = extract_json(reply, {"titles":[reply],"caption":"","hashtags":""})
    try:
        conn = sqlite3.connect(ANALYTICS_DB)
        conn.execute("INSERT INTO viral VALUES(?,?,?,?)",
                     (video_id,"boost",json.dumps(v,ensure_ascii=False),datetime.now().isoformat(timespec="seconds")))
        conn.commit(); conn.close()
    except Exception:
        pass
    return v

def run_post(payload, store, task_id, cfg):
    title = payload.get("title") or payload.get("video_id","")
    video_id = payload.get("video_id") or title
    trends = ensure_fresh_trends(store)
    research = payload.get("research")
    viral = viral_boost(title, video_id, trends, research=research, campaign=payload.get("campaign"))
    platforms = cfg.get("platforms",["youtube_shorts"])
    dry_run = bool(cfg.get("dry_run",True))
    unlocked, missing = has_secrets(platforms)
    post_at = datetime.now()+timedelta(minutes=cfg.get("post_window_minutes",120))
    scheduling = {"dry_run":dry_run,"platforms_unlocked":unlocked,
                  "platforms_still_gated":[p for p,m in missing.items() if m],
                  "would_post_at":post_at.isoformat(),"window_minutes":cfg.get("post_window_minutes",120)}
    result = {"task_id":task_id,"video_id":video_id,"viral":viral,"scheduling":scheduling,"status":"done",
              "research":research,"campaign":payload.get("campaign")}
    # Guard: never mark a VOD posted (which triggers Eddy's disk cleanup) unless the
    # real clip artifact exists under clips_dir. See clips-company/AGENTS.md rule 3.
    artifact = payload.get("clips_saved")
    if not artifact or not Path(str(artifact)).exists():
        result = {"task_id":task_id,"video_id":video_id,"viral":viral,"scheduling":scheduling,
                  "status":"held",
                  "reason":"no clip artifact under clips_dir (clips_saved missing or absent) - "
                           "refusing to mark the VOD posted (clips-company/AGENTS.md rule 3)",
                  "research":research,"campaign":payload.get("campaign")}
        store.complete_task(task_id, result)
        print(f"[didi] HELD '{title[:40]}': artifact {artifact!r} missing; VOD NOT marked posted", flush=True)
        return result
    store.complete_task(task_id, result)
    # Mark the VOD posted -> Eddy's cleanup deletes the full VOD (disk lifecycle).
    try:
        store.conn.execute("""CREATE TABLE IF NOT EXISTS vods (
            video_id TEXT PRIMARY KEY, title TEXT, path TEXT,
            status TEXT NOT NULL DEFAULT 'downloading', clip_count INTEGER DEFAULT 0,
            created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
            updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime')))""")
        store.conn.execute("UPDATE vods SET status='posted', updated_at=datetime('now','localtime') WHERE video_id=?",
                           (video_id,))
        store.conn.commit()
    except Exception:
        pass
    print(f"[didi] viral titles ready for '{title[:40]}'; posting dry_run={dry_run} would_post_at={post_at.isoformat()}", flush=True)
    return result

# ---- Performance watchdog: spot underperformers and smartly fix them --------
PERF_COOLDOWN_HOURS = 24   # don't thrash: min gap between interventions on one video

def _perf_conn():
    conn = sqlite3.connect(ANALYTICS_DB); conn.row_factory = sqlite3.Row
    conn.execute("CREATE TABLE IF NOT EXISTS perf_history (video_id TEXT, ts TEXT, views INTEGER, likes INTEGER)")
    conn.execute("CREATE TABLE IF NOT EXISTS perf_actions (video_id TEXT, ts TEXT, action TEXT, details TEXT)")
    return conn

def _age_hours(v):
    for k in ("published","updated"):
        val = v[k] if k in v.keys() else None
        if val:
            try:
                return max(0.0,(datetime.now()-datetime.fromisoformat(str(val).replace("Z",""))).total_seconds()/3600)
            except Exception:
                pass
    return None

def assess_video(v, hist, median_views):
    views = v["views"] or 0; likes = v["likes"] or 0
    eng = (likes/views) if views else 0.0
    age = _age_hours(v)
    growth = None; stalled = False
    if hist:
        growth = views - (hist[-1]["views"] or 0)
        stalled = growth <= max(2, int(views*0.01))
    reasons = []
    # young + very low views => weak title/thumbnail (CTR problem)
    if age is not None and age < 48 and views < max(20, median_views*0.25):
        reasons.append("very low views for a young video (weak title/thumbnail CTR)")
    # low engagement => weak hook/content
    if views >= 30 and eng < 0.02:
        reasons.append(f"low engagement ({eng*100:.1f}% likes/views — weak hook)")
    # stalled growth on an established video
    if stalled and views >= 30 and age is not None and age > 48:
        reasons.append("views have stalled (growth plateaued)")
    # far below channel median
    if median_views > 0 and views < median_views*0.3 and views >= 5:
        reasons.append("far below the channel's typical views")
    return {"views":views,"likes":likes,"engagement":round(eng,4),"age_hours":age,
            "growth":growth,"stalled":stalled,"underperforming":bool(reasons),"reasons":reasons}

def decide_action(a):
    r = " ".join(a["reasons"]).lower()
    if "thumbnail" in r or "ctr" in r:
        return "refresh_title_and_thumbnail"   # Didi titles + Jimmy thumbnail
    if "hook" in r or "engagement" in r:
        return "refresh_caption_and_reedit"    # Didi caption + Eddy tighter hook
    return "refresh_title_and_hashtags"

def performance_watch(payload, store, task_id, cfg):
    """Scan tracked videos, flag underperformers, and smartly regenerate fixes.
    Actually pushing changes to the platform is credential-gated (dry-run)."""
    now = datetime.now().isoformat(timespec="seconds")
    conn = _perf_conn()
    vids = [dict(r) for r in conn.execute("SELECT * FROM videos").fetchall()]
    views_list = sorted(v["views"] or 0 for v in vids)
    median_views = views_list[len(views_list)//2] if views_list else 0
    trends = ensure_fresh_trends(store)
    flagged = []
    for v in vids:
        hist = [dict(r) for r in conn.execute("SELECT * FROM perf_history WHERE video_id=? ORDER BY ts",(v["id"],)).fetchall()]
        conn.execute("INSERT INTO perf_history VALUES(?,?,?,?)",(v["id"],now,v["views"] or 0,v["likes"] or 0))
        a = assess_video(v, hist, median_views)
        if not a["underperforming"]:
            continue
        last = conn.execute("SELECT ts FROM perf_actions WHERE video_id=? ORDER BY ts DESC LIMIT 1",(v["id"],)).fetchone()
        if last:
            try:
                if (datetime.now()-datetime.fromisoformat(last["ts"])).total_seconds() < PERF_COOLDOWN_HOURS*3600:
                    continue  # cooldown — don't thrash
            except Exception:
                pass
        flagged.append((v,a))
    # worst first (fewest views relative to median), cap interventions per run
    flagged.sort(key=lambda va: (va[1]["views"]/(median_views or 1)))
    max_fixes = int(cfg.get("max_fixes_per_run", 3))
    actions = []
    for v,a in flagged[:max_fixes]:
        action = decide_action(a)
        new_viral = viral_boost(v["title"], v["id"], trends, a["reasons"])
        detail = {"action":action,"reasons":a["reasons"],"metrics":{k:a[k] for k in ("views","likes","engagement","growth","stalled")},
                  "new_titles":new_viral.get("titles",[]),"new_caption":new_viral.get("caption",""),
                  "platform_update":"dry_run (needs platform credentials)"}
        conn.execute("INSERT INTO perf_actions VALUES(?,?,?,?)",(v["id"],now,action,json.dumps(detail,ensure_ascii=False)))
        actions.append({"video_id":v["id"],"title":v["title"],"action":action,"reasons":a["reasons"]})
        print(f"[didi] underperformer '{v['title'][:35]}' -> {action} ({'; '.join(a['reasons'])})", flush=True)
    conn.commit(); conn.close()
    result = {"task_id":task_id,"scanned":len(vids),"flagged":len(flagged),"fixed":len(actions),
              "median_views":median_views,"actions":actions,"status":"done"}
    store.complete_task(task_id, result)
    if not actions:
        print(f"[didi] performance watch: {len(vids)} scanned, all healthy (median {median_views} views)", flush=True)
    return result


def main(argv=None):
    p = argparse.ArgumentParser(prog="didi", description="Poster + viral title re-editor")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--dispatch", metavar="JSON")
    p.add_argument("--task-id", type=int, default=None)
    args = p.parse_args(argv)
    config = load_config(Path(args.config))
    cfg = config["didi"]["post_schedule"]
    store = StateStore(Path(config["company"]["db"]))
    if args.dispatch:
        payload = json.loads(args.dispatch)
        kind = payload.get("kind","post_job")
        if kind == "performance_watch":
            task_id = args.task_id or store.add_task(bot="didi", kind="performance_watch", payload=payload)
            performance_watch(payload, store, task_id, cfg)
            return 0
        task_id = args.task_id or store.add_task(bot="didi", kind="post_job", payload=payload)
        run_post(payload, store, task_id, cfg)
        return 0
    print("[didi] nothing to do (use --dispatch). Waiting for Eddy's finished clips.")
    return 0

if __name__ == "__main__":
    raise SystemExit(main())
