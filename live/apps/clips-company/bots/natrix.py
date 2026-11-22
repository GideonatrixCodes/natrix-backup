"""Ed — the company orchestrator.

Keeps the company healthy and running:
  * watches the shared task queue (SQLite) for work handed by the other bots
  * dispatches each task to the right bot (Edd / Eddy / Didi / Dexter / Jimmy / Friday)
  * appends a timestamped status report (the "flagship" report)
  * accepts ad-hoc tasks from you and hands them to the right bot
  * never fabricates results — it reports exactly what the bots returned

Run modes:
  python ed.py            # daemon: loop on configured cadence
  python ed.py dispatch   # one round of dispatch now
  python ed.py report     # force a status report now
  python ed.py status     # print current state succinctly
  python ed.py assign <bot> <payload.json>
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from core.config import load_config  # noqa: E402
from core.state import StateStore  # noqa: E402

PROJECT = Path(__file__).resolve().parent.parent
BOT_SCRIPTS = {
    "edd": str(PROJECT / "bots" / "edd.py"),
    "eddy": str(PROJECT / "bots" / "eddy.py"),
    "didi": str(PROJECT / "bots" / "didi.py"),
    "dexter": str(PROJECT / "bots" / "dexter.py"),
    "ed": str(PROJECT / "bots" / "ed.py"),
    "friday": str(PROJECT / "bots" / "friday.py"),
}


def dispatch(store: StateStore, bot: str, payload: dict, task_id: int | None = None) -> dict:
    """Hand a task to a bot, run it, and record the dispatch. Never raises:
    a timeout or bot error is recorded and the daemon keeps running."""
    d_task_id = store.add_task(
        bot="natrix", kind="dispatch",
        payload={"bot": bot, "payload": payload},
    )
    store.update_task(d_task_id, status="processing")  # Natrix shows WORKING while dispatching
    script = BOT_SCRIPTS.get(bot)
    if script is None:
        store.fail_task(d_task_id, f"unknown bot: {bot}")
        return {"error": f"unknown bot: {bot}", "task_id": d_task_id}
    cmd = [sys.executable, script, "--dispatch", json.dumps(payload)]
    if task_id is not None:
        cmd += ["--task-id", str(task_id)]
    out, err, rc = "", "", 0
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=300)
        out, err, rc = proc.stdout or "", proc.stderr or "", proc.returncode
    except subprocess.TimeoutExpired as exc:
        raw = exc.stdout or b""
        out = raw.decode("utf-8", "replace") if isinstance(raw, bytes) else str(raw)
        err, rc = "dispatch timed out (engine busy); task left for retry", -1
    except Exception as exc:  # noqa: BLE001
        err, rc = f"dispatch error: {exc}", -2
    for line in out.splitlines():
        print(f"  [{bot}] {line}", flush=True)
    if err:
        print(f"  [{bot}] stderr: {err[-800:]}", flush=True)
    # Crash-proofing: if the child crashed/timed out before it could complete
    # or re-queue its own task, the task would sit in 'processing' forever
    # (the daemon only picks up 'pending'). Re-queue it for a later retry.
    if rc != 0 and task_id is not None:
        t = store.conn.execute(
            "SELECT status FROM tasks WHERE id = ?", (task_id,)
        ).fetchone()
        if t and t["status"] == "processing":
            store.update_task(
                task_id, status="pending",
                error=f"dispatch rc={rc} (child crashed/timed out); auto-requeued for retry")
    store.complete_task(d_task_id, result={
        "dispatched": bot, "payload": payload,
        "stdout_tail": out[-500:], "stderr_tail": err[-500:], "returncode": rc,
    })
    return {"task_id": d_task_id, "bot": bot, "returncode": rc, "summary": out[-400:]}



def _discover_bots(config: dict) -> None:
    """Roster sync: any bot defined in config.yaml (capabilities block) with a
    bots/<name>.py script becomes dispatchable automatically. Add a new bot to
    config + drop its script in bots/ and the orchestrator picks it up — the
    dashboard Agents Office enumerates the same config, so it appears there too."""
    for name, block in config.items():
        if name in ("company", "clips_studio", "natrix") or not isinstance(block, dict):
            continue
        if "capabilities" not in block:
            continue
        script = PROJECT / "bots" / f"{name}.py"
        if script.exists():
            BOT_SCRIPTS.setdefault(name, str(script))


def _auto_cadence(store: StateStore, config: dict) -> None:
    """Always-on crew: Edd keeps researching, Friday keeps auditing. ERROR-AWARE:
    never pile tasks onto a bot that already has one queued/running; if the last
    run FAILED, back off (2x interval) and record the error instead of spamming.
    Cadence intervals come from config (edd.research_interval_s, friday.audit_interval_s)."""
    now = time.time()
    jobs = [
        ("edd", "research_job", {"kind": "research"},
         int((config.get("edd") or {}).get("research_interval_s", 900))),
        ("friday", "security_job", {"type": "full"},
         int((config.get("friday") or {}).get("audit_interval_s", 600))),
    ]
    for bot, kind, payload, interval in jobs:
        try:
            busy = store.conn.execute(
                "SELECT COUNT(*) c FROM tasks WHERE bot=? AND kind=? AND status IN ('pending','processing')",
                (bot, kind)).fetchone()["c"]
            if busy:
                continue  # already queued or working — don't pile on
            last = store.conn.execute(
                "SELECT status,error,updated_at FROM tasks WHERE bot=? AND kind=? ORDER BY id DESC LIMIT 1",
                (bot, kind)).fetchone()
            st = {}
            try:
                st = json.loads(store.get_state(f"natrix.auto.{bot}") or "{}")
            except Exception:
                pass
            if last and last["status"] == "failed":
                # back off on failure: wait 2x interval since the failed run, surface the error
                try:
                    fail_age = now - datetime.fromisoformat(last["updated_at"]).timestamp()
                except Exception:
                    fail_age = 0
                store.set_state(f"natrix.auto.{bot}", json.dumps(
                    {**st, "last_error": (last["error"] or "")[:300], "backoff": True}))
                if fail_age < 2 * interval:
                    continue
            if now - float(st.get("last_enqueue", 0)) < interval:
                continue
            tid = store.add_task(bot=bot, kind=kind, payload={**payload, "trigger": "auto-cadence"})
            store.set_state(f"natrix.auto.{bot}", json.dumps(
                {"last_enqueue": now, "last_task": tid, "backoff": False,
                 "last_error": None if not (last and last["status"] == "failed") else st.get("last_error")}))
            print(f"[natrix] auto-cadence: queued {kind} for {bot} (task {tid})", flush=True)
        except Exception as exc:  # noqa: BLE001
            print(f"[natrix] cadence error for {bot} (continuing): {exc}", flush=True)


def _rounds(store: StateStore) -> None:
    """Natrix checks up on everyone: recover tasks orphaned in 'processing' by a
    dead dispatch (no child alive, no update for 10min). Retry cap of 3 — after
    that the task fails honestly instead of looping forever. Dexter build workers
    are exempt (they legitimately run long; _sweep_dead_workers handles them)."""
    now = datetime.now()
    for row in store.conn.execute(
            "SELECT id,bot,kind,updated_at FROM tasks WHERE status='processing'").fetchall():
        if row["bot"] == "dexter":
            continue
        try:
            age = (now - datetime.fromisoformat(row["updated_at"])).total_seconds()
        except Exception:
            continue
        if age < 600:
            continue
        key = f"natrix.retries.{row['id']}"
        n = int(store.get_state(key, "0") or 0)
        if n >= 3:
            store.fail_task(row["id"], "natrix rounds: stuck processing after 3 recovery attempts — needs a manual look")
            store.set_state(key, "")
            print(f"[natrix] rounds: task {row['id']} failed after 3 recoveries", flush=True)
        else:
            store.set_state(key, str(n + 1))
            store.update_task(row["id"], status="pending",
                              error=f"natrix rounds: orphaned processing ({int(age)}s), recovery {n+1}/3")
            print(f"[natrix] rounds: requeued orphaned task {row['id']} ({row['bot']}/{row['kind']})", flush=True)


def _sweep_dead_workers(store: StateStore) -> None:
    """Crash-proofing for Dexter build mode: a detached worker that dies hard would
    leave its task 'processing' forever (the daemon only picks up 'pending'). If the
    worker pid is gone (or reused by another process) and the task never completed,
    fail it with a real error so it's visible and retryable."""
    try:
        import psutil
    except Exception:
        return
    for row in store.conn.execute(
        "SELECT id FROM tasks WHERE bot='dexter' AND status='processing'"
    ).fetchall():
        raw = store.get_state(f"dexter.worker.{row['id']}")
        if not raw:
            continue
        try:
            w = json.loads(raw)
        except Exception:
            continue
        pid = w.get("pid")
        if not pid:
            continue
        alive = False
        try:
            p = psutil.Process(pid)
            alive = p.is_running() and (
                w.get("create_time") is None
                or abs(p.create_time() - float(w["create_time"])) < 2)
        except Exception:
            alive = False
        if not alive:
            store.fail_task(row["id"], "build worker died before completing (pid %s gone); see worker log" % pid)
            store.set_state(f"dexter.worker.{row['id']}", "")
            print(f"[natrix] swept dead dexter worker for task {row['id']} (pid {pid})", flush=True)


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="natrix", description="Company orchestrator")
    p.add_argument("--config", default="config.yaml")
    p.add_argument("--interval", type=int, default=None,
                   help="assign cadence (s); default from config")
    p.add_argument("command", nargs="?", default="daemon",
                   choices=["daemon", "dispatch", "report", "status", "assign"])
    p.add_argument("rest", nargs=argparse.REMAINDER)
    return p


def run_report(store: StateStore, config: dict, quiet: bool = False) -> dict:
    pending = {b: store.count(b) for b in BOT_SCRIPTS}
    # latest task per bot
    latest = {}
    for row in store.conn.execute(
        "SELECT bot, MAX(id) AS mid FROM tasks GROUP BY bot"
    ):
        t = store.conn.execute(
            "SELECT * FROM tasks WHERE id = ?", (row["mid"],)
        ).fetchone()
        if t:
            latest[row["bot"]] = t["status"]
    report = {
        "ts": datetime.now().isoformat(),
        "company": config["company"]["name"],
        "pending": pending,
        "latest_task": latest,
        "summary": {b: f"{store.count(b, 'done')} done / {store.count(b, 'pending')} queued"
                    for b in BOT_SCRIPTS},
    }
    store.append_report("natrix", report)
    if not quiet:
        print("\n" + "=" * 60)
        print(f"[ed] REPORT @ {report['ts']}")
        print(json.dumps(report, ensure_ascii=False, indent=2))
        print("=" * 60 + "\n")
    return report


def run_assign(store: StateStore, bot: str, payload_path: str) -> dict:
    with open(payload_path, encoding="utf-8") as fh:
        payload = json.load(fh)
    return dispatch(store, bot, payload)


def main(argv: list[str] | None = None) -> int:
    args = build_arg_parser().parse_args(argv)
    config = load_config(Path(args.config))
    store = StateStore(Path(config["company"]["db"]))
    _discover_bots(config)
    interval = args.interval or int(config["natrix"]["assign_interval_s"])

    if args.command == "dispatch":
        # collect one pending task across bots and run it
        for bot in BOT_SCRIPTS:
            task = store.take_task(bot=bot)
            if task:
                return dispatch(store, bot, task["payload"], task_id=task["id"])
        print("[ed] nothing pending")
        return 0

    if args.command == "assign":
        if len(args.rest) < 2:
            print("usage: natrix.py assign <edd|eddy|didi|dexter|ed|friday> <payload.json>")
            return 2
        return run_assign(store, args.rest[0], args.rest[1])

    if args.command == "report":
        return 0 if run_report(store, config) else 1

    if args.command == "status":
        pending = {b: store.count(b) for b in BOT_SCRIPTS}
        print(json.dumps({"pending": pending,
                          "latest": {b: None for b in BOT_SCRIPTS},  # filled below
                          "total_report_count": len(store.get_reports())}, indent=2))
        for row in store.conn.execute(
            "SELECT bot, MAX(id) AS mid FROM tasks GROUP BY bot"
        ):
            t = store.conn.execute(
                "SELECT * FROM tasks WHERE id = ?", (row["mid"],)
            ).fetchone()
            print(f"  latest[{row['bot']}]: {t['status']}" if t else f"  latest[{row['bot']}]: -")
        return 0

    # Daemon mode: keep the queue moving; never crash on a bot error/timeout.
    print(f"[ed] daemon started pid={__import__('os').getpid()}", flush=True)
    cadence = args.interval or int(config["natrix"]["assign_interval_s"])
    while True:
        try:
            for bot in list(BOT_SCRIPTS):
                # Serialize Dexter builds: never start a second build while one is running
                if bot == "dexter" and store.conn.execute(
                    "SELECT COUNT(*) c FROM tasks WHERE bot='dexter' AND status='processing'"
                ).fetchone()["c"]:
                    continue
                task = store.take_task(bot=bot)
                if task:
                    dispatch(store, bot, task["payload"], task_id=task["id"])
            _auto_cadence(store, config)
            _rounds(store)
            run_report(store, config, quiet=True)
            store.set_state("natrix.heartbeat", datetime.now().isoformat())
            _sweep_dead_workers(store)
        except KeyboardInterrupt:
            print("\n[ed] interrupted")
            break
        except Exception as exc:  # noqa: BLE001
            print(f"[ed] cycle error (continuing): {exc}", flush=True)
        time.sleep(cadence)


if __name__ == "__main__":
    raise SystemExit(main())
