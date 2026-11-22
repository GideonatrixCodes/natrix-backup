"""Live dashboard server for the Clips Company bots.

Serves:
  GET /        -> the dashboard HTML
  GET /state   -> JSON snapshot of bots, task queue, reports, engine jobs

Reads the shared SQLite DB and the live Clips Studio engine. Run:
  python dashboard.py            (default port 8766)
"""
from __future__ import annotations

import json
import sqlite3
import sys
import urllib.request
from datetime import datetime
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT))
from core.config import load_config  # noqa: E402

CONFIG = load_config()
DB = Path(CONFIG["company"]["db"])
if not DB.is_absolute():
    DB = PROJECT / DB
API = CONFIG["clips_studio"]["api_base"]
HTML = Path(__file__).resolve().parent / "dashboard.html"


def _db():
    conn = sqlite3.connect(f"file:{DB}?mode=ro", uri=True, timeout=5)
    conn.row_factory = sqlite3.Row
    return conn


def _engine(path):
    try:
        with urllib.request.urlopen(API + path, timeout=6) as r:
            return json.load(r)
    except Exception:
        return None


def _work_mode(bots: dict, jobs: list) -> dict:
    """Company-wide work state: is anything actually running right now?

    Active = a bot has a `processing` task, OR the engine has a queued/running
    job (a Clips Studio session in flight), OR work is pending in the queue.
    """
    active_bots = sorted(n for n, b in bots.items() if b["counts"]["processing"] > 0)
    queued_tasks = sum(b["counts"]["pending"] for b in bots.values())
    engine_active = [j for j in (jobs or []) if j.get("status") in ("queued", "running")]
    reasons = []
    if active_bots:
        reasons.append(f"{len(active_bots)} bot(s) active: {', '.join(active_bots)}")
    for j in engine_active:
        reasons.append(f"engine job {j.get('id')} {j.get('status')}"
                       + (f" ({j.get('video_id')})" if j.get("video_id") else ""))
    if queued_tasks:
        reasons.append(f"{queued_tasks} task(s) queued")
    return {
        "active": bool(active_bots or engine_active or queued_tasks),
        "label": "WORK MODE" if (active_bots or engine_active or queued_tasks) else "STANDBY",
        "bots": active_bots,
        "queued_tasks": queued_tasks,
        "engine_jobs": [{"id": j.get("id"), "status": j.get("status"),
                         "video_id": j.get("video_id", "")} for j in engine_active],
        "reasons": reasons,
    }


def snapshot() -> dict:
    conn = _db()
    bots = {}
    for bot in ("edd", "eddy", "didi", "dexter", "ed", "friday", "natrix"):
        counts = {s: 0 for s in ("pending", "processing", "done", "failed")}
        for row in conn.execute(
            "SELECT status, COUNT(*) c FROM tasks WHERE bot=? GROUP BY status", (bot,)
        ):
            counts[row["status"]] = row["c"]
        latest = conn.execute(
            "SELECT id,kind,status,updated_at FROM tasks WHERE bot=? ORDER BY id DESC LIMIT 1",
            (bot,),
        ).fetchone()
        bots[bot] = {"counts": counts,
                     "latest": dict(latest) if latest else None}
    queue = [dict(r) for r in conn.execute(
        "SELECT id,bot,kind,status,payload,updated_at,error FROM tasks "
        "ORDER BY id DESC LIMIT 40")]
    for q in queue:
        try:
            p = json.loads(q["payload"])
            q["title"] = p.get("title") or p.get("url") or p.get("bot") or ""
            q["url"] = p.get("url", "")
        except Exception:
            q["title"], q["url"] = "", ""
        del q["payload"]
    reports = [dict(r) for r in conn.execute(
        "SELECT id,ts,kind,body FROM reports ORDER BY id DESC LIMIT 8")]
    for r in reports:
        try:
            r["body"] = json.loads(r["body"])
        except Exception:
            pass
    jobs = _engine("/jobs")
    conn.close()
    return {
        "ts": datetime.now().isoformat(timespec="seconds"),
        "bots": bots,
        "queue": queue,
        "reports": reports,
        "engine": {"jobs": jobs, "videos": _engine("/videos")},
        "work": _work_mode(bots, jobs or []),
        "clips_dir": CONFIG["company"]["clips_dir"],
    }


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype):
        data = body.encode("utf-8") if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/state"):
            self._send(200, json.dumps(snapshot()), "application/json")
        elif self.path in ("/", "/index.html"):
            self._send(200, HTML.read_text(encoding="utf-8"), "text/html; charset=utf-8")
        else:
            self._send(404, "not found", "text/plain")

    def log_message(self, *a):  # quiet
        pass


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
    srv = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    print(f"[dashboard] serving on http://127.0.0.1:{port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
