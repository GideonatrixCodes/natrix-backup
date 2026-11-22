"""summerhouse — the editor + poster.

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

# Secret keys this bot needs before it can *actually* post.
SECRET_KEYS = {
    "youtube_shorts": ["YOUTUBE_API_KEY", "YOUTUBE_CHANNEL_ID"],
    "tiktok": ["TIKTOK_CLIENT_ID", "TIKTOK_CLIENT_SECRET", "TIKTOK_CALLBACK_URL"],
    "instagram_reels": ["INSTAGRAM_ACCESS_TOKEN"],
}


def has_secrets(config: dict, platforms: list[str]) -> dict[str, bool]:
    """Which platforms are unlocked (all required env vars present)."""
    missing = {p: [] for p in platforms}
    for p in platforms:
        for key in SECRET_KEYS.get(p, []):
            if not env_or([key], default="").strip():
                missing[p].append(key)
    return {p: not missing[p] for p in platforms}, missing


def env_or(keys, default="") -> str:
    for k in (keys if isinstance(keys, list) else [keys]):
        v = os.environ.get(k)
        if v:
            return v
    return default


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


def submit_job(store: StateStore, payload: dict, ci: dict) -> str:
    base = ci["api_base"]
    resp = post_json(f"{base}/jobs", {"url": payload["url"]})
    if resp.get("already_queued"):
        # Engine already has an identical job - reuse it.
        job_id = resp.get("queued_job_id")
        print(f"[summerhouse] already queued -> engine job {job_id} for {payload['url']}", flush=True)
        return str(job_id)
    if resp.get("already_processed"):
        # Video finished in a prior job - reuse that job record (no new job).
        vid = resp.get("video_id")
        for j in get_json(f"{base}/jobs"):
            if j.get("video_id") == vid and j.get("status") in ("done", "running", "queued"):
                print(f"[summerhouse] already processed -> reusing engine job {j['id']} for {vid}", flush=True)
                return str(j["id"])
        raise RuntimeError(f"video {vid} already processed but no reusable engine job found")
    job_id = resp.get("job_id")
    if not job_id:
        raise RuntimeError(f"engine did not return a job_id: {resp}")
    store.add_task(bot="summerhouse", kind="poll_job", payload={
        "job_id": job_id, "url": payload["url"], "title": payload.get("title", ""),
        "platform": payload.get("platform", "youtube"),
        "score": payload.get("score", 0),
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

    # 5. Build a posting schedule (dry-run by default).
    plat = payload.get("platform", "youtube_shorts")
    _pmap = {"youtube": "youtube_shorts", "instagram": "instagram_reels"}
    platforms = plat if isinstance(plat, list) else [_pmap.get(plat, plat)]
    sched, missing = has_secrets(ci, platforms)
    now = datetime.now()
    window = timedelta(minutes=ci["post_window_minutes"])
    post_at = now + window
    log["scheduling"] = {
        "dry_run": dry_run,
        "platforms_unlocked": sched,
        "platforms_still_gated": [p for p, m in missing.items() if m],
        "would_post_at": post_at.isoformat(),
        "window_minutes": ci["post_window_minutes"],
    }

    result = {"task_id": task_id, "log": log, "status": "done"}
    store.complete_task(task_id, result)
    return result


# ---------------------------------------------------------------------------
def run_polling(store: StateStore, ci: dict, dry_run: bool) -> None:
    while True:
        task = store.take_task(bot="summerhouse")
        if task is None:
            time.sleep(ci["poll_interval_s"])
            continue
        store._last_add_id = task["id"]
        try:
            run_single(task["payload"], store, task["id"], ci, dry_run)
        except Exception as exc:  # noqa: BLE001
            store.fail_task(task["id"], str(exc))
            print(f"[summerhouse] FAIL task={task['id']} {exc}", flush=True)


# ---------------------------------------------------------------------------
def finalize_job(payload: dict, store: StateStore, ci: dict, task_id: int | None) -> None:
    """poll_job: check the engine job; when clips are ready, fetch + save them
    into the configured clips_dir (the user's second-brain Clips folder)."""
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
        if task_id is not None:
            store.complete_task(task_id, result={
                "finalized": True, "clip_count": clip_count, "saved": saved})
        print(f"[summerhouse] finalized job {job_id}: {clip_count} clip(s) saved={saved}", flush=True)
    else:
        if task_id is not None:
            store.update_task(task_id, status="pending")  # retry next cycle
        st = video.get("status") if video else "n/a"
        print(f"[summerhouse] job {job_id} not ready (status={st}); will retry", flush=True)


# ---------------------------------------------------------------------------
def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="summerhouse", description="Editor + poster bot")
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
    ci["post_window_minutes"] = config["summerhouse"].get("post_window_minutes", 120)
    clips_dir = Path(config["company"]["clips_dir"])
    if not clips_dir.is_absolute():
        clips_dir = Path(__file__).resolve().parent.parent / clips_dir
    ci["clips_dir"] = clips_dir
    dry_run = bool(config["summerhouse"]["post_schedule"].get("dry_run", True))

    store = StateStore(Path(config["company"]["db"]))
    print(f"[summerhouse] starting (dry_run={dry_run}) clips_dir={clips_dir}", flush=True)
    if args.full:
        payload = json.loads(args.full)
        task_id = args.task_id or store.add_task(bot="summerhouse", kind="clip_job", payload=payload)
        run_single(payload, store, task_id, ci, dry_run)
        return 0
    if args.once:
        task = store.take_task(bot="summerhouse")
        if not task:
            print("[summerhouse] no pending clip job; ready to pull one.")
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
                task_id = store.add_task(bot="summerhouse", kind="clip_job", payload=payload)
            job_id = submit_job(store, payload, ci)
            store.complete_task(task_id, result={
                "submitted": True, "engine_job_id": job_id, "url": payload["url"],
                "note": "queued in engine; clips fetched when engine is free",
            })
            print(f"[summerhouse] submitted engine job {job_id} for {payload['url']}", flush=True)
        return 0
    run_polling(store, ci, dry_run)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
