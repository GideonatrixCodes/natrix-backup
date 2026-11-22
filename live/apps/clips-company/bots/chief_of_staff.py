"""chief_of_staff — the company orchestrator.

Keeps the company healthy and running:
  * watches the shared task queue (SQLite) for work handed by the other bots
  * dispatches each task to the right bot (vision / summerhouse)
  * appends a timestamped status report (the "flagship" report)
  * accepts ad-hoc tasks from you and hands them to the right bot
  * never fabricates results — it reports exactly what the bots returned

Run modes:
  python chief_of_staff.py            # daemon: loop on configured cadence
  python chief_of_staff.py dispatch   # one round of dispatch now
  python chief_of_staff.py report     # force a status report now
  python chief_of_staff.py status     # print current state succinctly
  python chief_of_staff.py assign <bot> <payload.json>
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
    "vision": str(PROJECT / "bots" / "vision.py"),
    "summerhouse": str(PROJECT / "bots" / "summerhouse.py"),
}


def dispatch(store: StateStore, bot: str, payload: dict, task_id: int | None = None) -> dict:
    """Hand a task to a bot, run it, and record the dispatch. Never raises:
    a timeout or bot error is recorded and the daemon keeps running."""
    d_task_id = store.add_task(
        bot="chief_of_staff", kind="dispatch",
        payload={"bot": bot, "payload": payload},
    )
    script = BOT_SCRIPTS.get(bot)
    if script is None:
        store.fail_task(d_task_id, f"unknown bot: {bot}")
        return {"error": f"unknown bot: {bot}", "task_id": d_task_id}
    cmd = [sys.executable, script, "--dispatch", json.dumps(payload)]
    if task_id is not None:
        cmd += ["--task-id", str(task_id)]
    out, err, rc = "", "", 0
    try:
        proc = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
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



def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="chief_of_staff", description="Company orchestrator")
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
        "summary": {
            "vision": f"handed {store.count('vision', 'done')}/"
                      f"{store.count('vision', 'processing')} completed",
            "summerhouse": f"generated {store.count('summerhouse', 'done')}/"
                           f"{store.count('summerhouse', 'processing')} clips",
        },
    }
    store.append_report("chief_of_staff", report)
    if not quiet:
        print("\n" + "=" * 60)
        print(f"[chief_of_staff] REPORT @ {report['ts']}")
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
    interval = args.interval or int(config["chief_of_staff"]["assign_interval_s"])

    if args.command == "dispatch":
        # collect one pending task across bots and run it
        for bot in BOT_SCRIPTS:
            task = store.take_task(bot=bot)
            if task:
                return dispatch(store, bot, task["payload"], task_id=task["id"])
        print("[chief_of_staff] nothing pending")
        return 0

    if args.command == "assign":
        if len(args.rest) < 2:
            print("usage: chief_of_staff.py assign <vision|summerhouse> <payload.json>")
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
    print(f"[chief_of_staff] daemon started pid={__import__('os').getpid()}", flush=True)
    cadence = args.interval or int(config["chief_of_staff"]["assign_interval_s"])
    while True:
        try:
            for bot in list(BOT_SCRIPTS):
                task = store.take_task(bot=bot)
                if task:
                    dispatch(store, bot, task["payload"], task_id=task["id"])
            run_report(store, config, quiet=True)
        except KeyboardInterrupt:
            print("\n[chief_of_staff] interrupted")
            break
        except Exception as exc:  # noqa: BLE001
            print(f"[chief_of_staff] cycle error (continuing): {exc}", flush=True)
        time.sleep(cadence)


if __name__ == "__main__":
    raise SystemExit(main())
