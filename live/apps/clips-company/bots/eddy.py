"""Eddy — the editor (editing only; Didi handles posting).

Responsibilities:
  1. Take candidate clips from the queue (handed by vision).
  2. Generate clips with the local Clips Studio engine via its HTTP API.
  3. Score the clips and schedule posts for best reach.
  4. Post (only after the user supplies platform API credentials; otherwise
     it runs in dry-run and prints exactly what WOULD be posted).

The posting step is deliberately credential-gated: this bot never invents
API keys or sends anything until you explicitly enable real posting.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import time
from datetime import datetime, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.config import load_config  # noqa: E402
from core.http import post_json, get_json  # noqa: E402
from core.state import StateStore  # noqa: E402





def env_or(keys, default="") -> str:
    for k in (keys if isinstance(keys, list) else [keys]):
        v = os.environ.get(k)
        if v:
            return v
    return default


# ---------------------------------------------------------------------------
# VOD lifecycle / disk-space management.
# Full VODs live in clips_dir/"full vods". Eddy only downloads a new VOD while
# fewer than max_active_vods are still un-posted; once Didi posts a VOD's viral
# clips, Eddy deletes that VOD so the hard drive doesn't fill up.
VOD_SCHEMA = """
CREATE TABLE IF NOT EXISTS vods (
    video_id   TEXT PRIMARY KEY,
    title      TEXT,
    path       TEXT,
    status     TEXT NOT NULL DEFAULT 'downloading',
    clip_count INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
);
"""

def _vods(store):
    store.conn.executescript(VOD_SCHEMA)
    return store.conn

def active_vod_count(store):
    _vods(store)
    row = store.conn.execute(
        "SELECT COUNT(*) c FROM vods WHERE status IN ('downloading','awaiting_post')").fetchone()
    return int(row["c"])

def vod_folder_gb(ci):
    d = Path(ci["vod_dir"])
    if not d.exists(): return 0.0
    return sum(f.stat().st_size for f in d.glob("*.mp4")) / 1e9

def sync_engine_vods(store, ci):
    """Register engine jobs queued/running before this feature existed, so the
    gate counts them (jobs 11-14 were queued before the vods table)."""
    try:
        for j in get_json(ci["api_base"] + "/jobs") or []:
            if j.get("status") in ("queued", "running") and j.get("video_id"):
                register_vod(store, j["video_id"], j.get("title", ""))
    except Exception:
        pass

def can_start_new_vod(store, ci):
    if active_vod_count(store) >= int(ci.get("max_active_vods", 2)):
        return False
    cap = float(ci.get("max_vod_gb", 20))
    used = vod_folder_gb(ci)
    if used >= cap:
        try: post_json(ci["api_base"] + "/queue/pause", {})
        except Exception: pass
        print(f"[eddy] GB cap reached ({used:.1f}/{cap:.0f} GB) - engine queue paused", flush=True)
        return False
    return True

def reconcile_stale_vods(store, ci):
    """Self-heal after engine restarts: a 'downloading' row with no clips and no
    live engine job can never finish and would block the gate forever. Clear the
    stale tracking row (the VOD file on disk is NEVER touched); a fresh clip_job
    re-registers it. Only acts when the engine is reachable and the row is >30min
    old, so a transient reading never clears live work."""
    _vods(store)
    try:
        jobs = get_json(ci["api_base"] + "/jobs")
    except Exception:
        return
    if jobs is None:
        return
    live = {j.get("video_id") for j in jobs if j.get("status") in ("queued", "running")}
    from datetime import datetime as _dt
    for row in store.conn.execute(
            "SELECT video_id,updated_at FROM vods WHERE status='downloading' AND clip_count=0").fetchall():
        if row["video_id"] in live:
            continue
        try:
            age = (_dt.now() - _dt.fromisoformat(row["updated_at"])).total_seconds()
        except Exception:
            age = 99999
        if age > 1800:
            store.conn.execute("DELETE FROM vods WHERE video_id=?", (row["video_id"],))
            print(f"[eddy] cleared stale downloading vod {row['video_id']} (no engine job; file untouched)", flush=True)
    store.conn.commit()

def has_post_job(store, video_id):
    row = store.conn.execute(
        "SELECT COUNT(*) c FROM tasks WHERE bot='didi' AND kind='post_job' "
        "AND status IN ('pending','processing','done') AND payload LIKE ?",
        ('%"video_id": "' + video_id + '"%',)).fetchone()
    return int(row["c"]) > 0

def register_vod(store, video_id, title):
    _vods(store)
    store.conn.execute(
        "INSERT OR IGNORE INTO vods (video_id,title,status) VALUES (?,?, 'downloading')",
        (video_id, title))
    store.conn.commit()

def stash_vod(store, video_id, ci, clip_count=0):
    """Move the finished VOD from the engine downloads dir into 'full vods'."""
    _vods(store)
    src = Path(ci["engine_downloads"]) / f"{video_id}.mp4"
    dst_dir = Path(ci["vod_dir"]); dst_dir.mkdir(parents=True, exist_ok=True)
    dst = dst_dir / f"{video_id}.mp4"
    moved = False
    if src.exists():
        try:
            if dst.exists() and os.path.samefile(src, dst):
                # downloads dir is a junction to the vault 'full vods' folder:
                # src and dst are the SAME file — never unlink/rename it away.
                moved = True
            else:
                if dst.exists(): dst.unlink()
                src.rename(dst); moved = True
        except Exception:
            try:
                import shutil; shutil.move(str(src), str(dst)); moved = True
            except Exception:
                pass
    store.conn.execute(
        "INSERT INTO vods (video_id,path,status,clip_count) VALUES (?,?, 'awaiting_post', ?) "
        "ON CONFLICT(video_id) DO UPDATE SET path=excluded.path, status='awaiting_post', "
        "clip_count=excluded.clip_count, updated_at=datetime('now','localtime')",
        (video_id, str(dst) if moved else str(src), clip_count))
    store.conn.commit()
    print(f"[eddy] VOD {video_id} stashed -> {dst if moved else src} (awaiting Didi's posts)", flush=True)

def archive_clips(video_id, ci):
    """Copy rendered clip mp4s into the durable vault (Clips/<video_id>/) BEFORE
    the full VOD is deleted — engine DB wipes have happened; the vault is durable."""
    import shutil
    clips_root = Path(ci.get("engine_clips",
        "C:/Users/GideoNatrix/AppData/Local/Clips Studio/data/clips"))
    dest = Path(ci["clips_dir"]) / video_id
    copied = 0
    if clips_root.exists():
        for folder in clips_root.glob("*/*"):
            if folder.is_dir() and f"[{video_id}]" in folder.name:
                dest.mkdir(parents=True, exist_ok=True)
                for mp4 in folder.glob("*.mp4"):
                    tgt = dest / mp4.name
                    if not tgt.exists():
                        try: shutil.copy2(mp4, tgt); copied += 1
                        except Exception: pass
    if copied:
        print(f"[eddy] archived {copied} clip(s) for {video_id} -> {dest}", flush=True)
    return copied

def cleanup_posted_vods(store, ci):
    """Delete VODs whose clips Didi has finished posting; also drop failed downloads."""
    _vods(store)
    freed = 0
    for row in store.conn.execute("SELECT video_id,path FROM vods WHERE status='posted'").fetchall():
        archive_clips(row["video_id"], ci)  # durable copy BEFORE delete
        fp = Path(row["path"]) if row["path"] else None
        if fp and fp.exists():
            try: freed += fp.stat().st_size; fp.unlink()
            except Exception: continue
        store.conn.execute("UPDATE vods SET status='deleted', updated_at=datetime('now','localtime') WHERE video_id=?",
                           (row["video_id"],))
    # resume the engine once back under the GB cap
    try:
        if freed and vod_folder_gb(ci) < float(ci.get("max_vod_gb", 20)):
            post_json(ci["api_base"] + "/queue/resume", {})
    except Exception:
        pass
    # failed engine downloads waste space — remove them
    ed = Path(ci["engine_downloads"])
    if ed.exists():
        for f in ed.glob("*.mp4"):
            vid = f.stem
            v = store.conn.execute("SELECT status FROM vods WHERE video_id=?", (vid,)).fetchone()
            if v is None:
                # not tracked: only delete if the engine marks the video failed
                try:
                    rec = get_video_record(ci["api_base"], vid)
                    if rec and rec.get("status") == "failed":
                        freed += f.stat().st_size; f.unlink()
                except Exception:
                    pass
    store.conn.commit()
    if freed:
        print(f"[eddy] cleanup freed {freed/1e9:.2f} GB of posted/failed VODs", flush=True)
    return freed


# ---------------------------------------------------------------------------
def clip_job_url(job_payload: dict) -> str:
    return job_payload["url"]


def get_video_record(base: str, video_id: str) -> dict:
    """Engine >=2.1.0: /videos/{id} is a DELETE-only route (GET -> 405).
    Read the video record from the GET /videos list instead."""
    try:
        vids = get_json(f"{base}/videos")
    except Exception:
        return {}
    if isinstance(vids, dict):
        vids = vids.get("videos", [])
    for v in vids or []:
        if isinstance(v, dict) and v.get("video_id") == video_id:
            return v
    return {}


def load_trends(store: StateStore) -> dict:
    try:
        return json.loads(store.get_state("edd.trends") or "{}")
    except Exception:
        return {}


def load_brief(store: StateStore) -> dict:
    """Research brief Edd produced this cycle: ground for caption/title/sections."""
    try:
        return json.loads(store.get_state("edd.research_brief") or "{}")
    except Exception:
        return {}

def submit_job(store: StateStore, payload: dict, ci: dict) -> str:
    base = ci["api_base"]
    # Trend-aware: Edd's research tells us what's hot about GTA 6 right now.
    trends = load_trends(store)
    basis = payload.get("trend_basis") or []
    brief = load_brief(store)
    if trends.get("keywords") or basis or brief.get("brief"):
        print(f"[eddy] editing to Edd research: matched={basis} | sections={brief.get('clip_focus',[])[:6]} "
              f"(researched {trends.get('researched_at','?')})", flush=True)
    engine_payload = {"url": payload["url"]}
    if brief.get("brief"):
        # JobIn's supported direction field is `focus` (research_context /
        # trend_basis are silently dropped by pydantic). Keep it to a couple
        # of sentences: the scorer reads it as the clip's direction.
        engine_payload["focus"] = brief["brief"].strip()[:600]
    if basis:
        engine_payload["trend_basis"] = basis
    resp = post_json(f"{base}/jobs", engine_payload)
    if resp.get("already_queued"):
        # Engine already has an identical job - reuse it.
        job_id = resp.get("queued_job_id")
        print(f"[eddy] already queued -> engine job {job_id} for {payload['url']}", flush=True)
        return str(job_id)
    if resp.get("already_processed"):
        # Video finished in a prior job - reuse that job record (no new job).
        vid = resp.get("video_id")
        for j in get_json(f"{base}/jobs"):
            if j.get("video_id") == vid and j.get("status") in ("done", "running", "queued"):
                print(f"[eddy] already processed -> reusing engine job {j['id']} for {vid}", flush=True)
                return str(j["id"])
        raise RuntimeError(f"video {vid} already processed but no reusable engine job found")
    job_id = resp.get("job_id")
    if not job_id:
        raise RuntimeError(f"engine did not return a job_id: {resp}")
    store.add_task(bot="eddy", kind="poll_job", payload={
        "job_id": job_id, "url": payload["url"], "title": payload.get("title", ""),
        "platform": payload.get("platform", "youtube"),
        "score": payload.get("score", 0),
        "trend_basis": payload.get("trend_basis", []),
        "research": payload.get("research"),
    })
    return str(job_id)


def wait_for_job(job_id: str, base: str, poll_s: int = 5, timeout_s: int = 600) -> dict:
    """Poll until the engine marks the job done or we time out."""
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        job = get_json(f"{base}/jobs")
        for j in job:
            if str(j.get("id")) == job_id:
                if j.get("status") == "done":
                    return j
                if j.get("status") == "failed":
                    raise RuntimeError(f"job {job_id} failed: {j.get('error')}")
                break
        time.sleep(poll_s)
    raise RuntimeError(f"job {job_id} timed out after {timeout_s}s (still {status})")


# ---------------------------------------------------------------------------
def run_single(payload: dict, store: StateStore, task_id: int, ci: dict,
               dry_run: bool) -> dict:
    start = datetime.now()
    log = {"engine": {}, "video": {}, "clips": {}, "scheduling": {}}

    # 1. Submit to the engine.
    job_id = submit_job(store, payload, ci)
    log["engine"]["job_id"] = job_id

    # 2. Wait for it.
    job = wait_for_job(job_id, ci["api_base"], poll_s=ci["poll_interval_s"])
    video_id = job.get("video_id") or payload["url"].split("v=")[-1]
    log["engine"]["status"] = job.get("status")
    log["engine"]["video_id"] = video_id
    log["engine"]["duration_s"] = job.get("duration", 0)

    # 3. Wait until the video record shows content ready.
    base = ci["api_base"]
    clip_path = f"{base}/videos/{video_id}/clips"
    deadline = time.time() + 3600
    last_status = None
    while time.time() < deadline:
        video = get_video_record(base, video_id)
        if video:
            if video.get("status") == "done" or video.get("clip_count", 0) > 0:
                log["video"] = {"status": video.get("status"),
                                "clip_count": video.get("clip_count", 0),
                                "duration": video.get("duration", 0)}
                break
            last_status = video.get("status")
        time.sleep(ci["poll_interval_s"])

    # 4. Fetch the clips.
    clips = get_json(clip_path)
    log["clips"] = {"records": len(clips) if isinstance(clips, list) else 0}
    if isinstance(clips, list) and clips:
        os.makedirs(ci["clips_dir"], exist_ok=True)
        out = ci["clips_dir"] / f"{payload['platform']}_{payload['title'][:18].replace(' ','_')}.json"
        with open(out, "w", encoding="utf-8") as fh:
            json.dump(clips, fh, ensure_ascii=False, indent=2)
        log["clips"]["saved"] = str(out)

    # 5. Stash the full VOD, then hand off to Didi (Eddy only edits).
    stash_vod(store, video_id, ci, log["clips"].get("records", 0))
    cleanup_posted_vods(store, ci)
    if not has_post_job(store, video_id):
        research = payload.get("research")
        if research:
            print(f"[eddy] research brief from Edd: why_hot={research.get('why_hot')} "
                  f"focus={research.get('clip_focus', [])[:3]} angle={research.get('caption_angle','')}", flush=True)
        store.add_task(bot="didi", kind="post_job", payload={
            "video_id": video_id, "title": payload.get("title", ""),
            "platform": payload.get("platform", "youtube"),
            "clip_count": log["clips"].get("records", 0),
            "clips_saved": log["clips"].get("saved"),
            "url": payload.get("url", ""),
            "research": research,
            "campaign": payload.get("campaign"),
        })
    log["handoff"] = "didi (viral titles + posting)"

    result = {"task_id": task_id, "log": log, "status": "done"}
    store.complete_task(task_id, result)
    return result


# ---------------------------------------------------------------------------
def run_polling(store: StateStore, ci: dict, dry_run: bool) -> None:
    while True:
        task = store.take_task(bot="eddy")
        if task is None:
            time.sleep(ci["poll_interval_s"])
            continue
        store._last_add_id = task["id"]
        try:
            run_single(task["payload"], store, task["id"], ci, dry_run)
        except Exception as exc:  # noqa: BLE001
            store.fail_task(task["id"], str(exc))
            print(f"[eddy] FAIL task={task['id']} {exc}", flush=True)


# ---------------------------------------------------------------------------
def finalize_job(payload: dict, store: StateStore, ci: dict, task_id: int | None) -> None:
    """poll_job: check the engine job; when clips are ready, fetch + save them
    into the configured clips_dir (the user's second-brain Clips folder)."""
    sync_engine_vods(store, ci)  # keep pre-existing engine jobs registered in the gate
    job_id = str(payload.get("job_id"))
    base = ci["api_base"]
    video_id = payload.get("video_id") or payload.get("url", "").split("v=")[-1]
    video = get_video_record(base, video_id)
    clip_count = video.get("clip_count", 0) if video else 0
    if video and (video.get("status") == "done" or clip_count > 0):
        clips = get_json(f"{base}/videos/{video_id}/clips")
        saved = None
        if isinstance(clips, list) and clips:
            os.makedirs(ci["clips_dir"], exist_ok=True)
            title = (payload.get("title") or video_id)[:18].replace(" ", "_")
            out = ci["clips_dir"] / f"{payload.get('platform', 'youtube')}_{title}.json"
            with open(out, "w", encoding="utf-8") as fh:
                json.dump(clips, fh, ensure_ascii=False, indent=2)
            saved = str(out)
        stash_vod(store, video_id, ci, clip_count)
        if not has_post_job(store, video_id):
            store.add_task(bot="didi", kind="post_job", payload={
                "video_id": video_id, "title": payload.get("title", ""),
                "platform": payload.get("platform", "youtube"),
                "clip_count": clip_count, "clips_saved": saved, "url": payload.get("url", ""),
                "research": payload.get("research"),
                "campaign": payload.get("campaign")})
        cleanup_posted_vods(store, ci)
        if task_id is not None:
            store.complete_task(task_id, result={
                "finalized": True, "clip_count": clip_count, "saved": saved, "handed_to": "didi"})
        print(f"[eddy] finalized job {job_id}: {clip_count} clip(s) saved={saved} -> Didi", flush=True)
    else:
        cleanup_posted_vods(store, ci)  # also reclaim posted VODs while polling
        if task_id is not None:
            store.update_task(task_id, status="pending")  # retry next cycle
        st = video.get("status") if video else "n/a"
        print(f"[eddy] job {job_id} not ready (status={st}); will retry", flush=True)


# ---------------------------------------------------------------------------
def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="eddy", description="Editor bot (editing only)")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--once", action="store_true",
                   help="run a single task then exit (for testing)")
    p.add_argument("--dispatch", metavar="JSON",
                   help="process one clip job from a JSON payload (chief_of_staff)")
    p.add_argument("--task-id", type=int, default=None,
                   help="id of the already-claimed queue task to complete")
    p.add_argument("--full", metavar="JSON",
                   help="run the FULL pipeline (submit+wait+fetch clips) on a payload")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    config = load_config(Path(args.config))
    ci = dict(config["clips_studio"])
    clips_dir = Path(config["company"]["clips_dir"])
    if not clips_dir.is_absolute():
        clips_dir = Path(__file__).resolve().parent.parent / clips_dir
    ci["clips_dir"] = clips_dir
    ecfg = config.get("eddy", {})
    ci["vod_dir"] = ecfg.get("vod_dir", str(clips_dir / "full vods"))
    ci["engine_downloads"] = ecfg.get("engine_downloads",
        "C:/Users/GideoNatrix/AppData/Local/Clips Studio/data/downloads")
    ci["max_active_vods"] = ecfg.get("max_active_vods", 2)
    dry_run = True  # Eddy never posts; Didi owns posting

    store = StateStore(Path(config["company"]["db"]))
    print(f"[eddy] starting (dry_run={dry_run}) clips_dir={clips_dir}", flush=True)
    if args.full:
        payload = json.loads(args.full)
        task_id = args.task_id or store.add_task(bot="eddy", kind="clip_job", payload=payload)
        run_single(payload, store, task_id, ci, dry_run)
        return 0
    if args.once:
        task = store.take_task(bot="eddy")
        if not task:
            print("[eddy] no pending clip job; ready to pull one.")
            return 0
        run_single(task["payload"], store, task["id"], ci, dry_run)
        return 0
    if args.dispatch:
        payload = json.loads(args.dispatch)
        task_id = args.task_id
        if "job_id" in payload:
            finalize_job(payload, store, ci, task_id)
        else:
            if task_id is None:
                task_id = store.add_task(bot="eddy", kind="clip_job", payload=payload)
            sync_engine_vods(store, ci)
            reconcile_stale_vods(store, ci)
            cleanup_posted_vods(store, ci)
            if not can_start_new_vod(store, ci):
                store.update_task(task_id, status="pending")
                print(f"[eddy] download gated: {active_vod_count(store)} VOD(s) still awaiting Didi's posts; retry later", flush=True)
                return 0
            register_vod(store, payload["url"].split("v=")[-1], payload.get("title", ""))
            job_id = submit_job(store, payload, ci)
            store.complete_task(task_id, result={
                "submitted": True, "engine_job_id": job_id, "url": payload["url"],
                "note": "queued in engine; clips fetched when engine is free",
            })
            print(f"[eddy] submitted engine job {job_id} for {payload['url']}", flush=True)
        return 0
    run_polling(store, ci, dry_run)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
