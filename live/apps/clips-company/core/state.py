"""SQLite-backed task queue + state store for the company bots.

Single source of truth. All three bots read/write here.

Schema:
  tasks     -> queue items handed between bots
  state     -> durable key/value (config snapshot, scheduler cadence, last-run)
  reports   -> append-only log of status reports (chief_of_staff)
"""

from __future__ import annotations

import json
import sqlite3
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS tasks (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    bot          TEXT NOT NULL,
    kind         TEXT NOT NULL,
    payload      TEXT NOT NULL,
    status       TEXT NOT NULL DEFAULT 'pending',
    created_at   TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    updated_at   TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    result       TEXT,
    error        TEXT
);
CREATE TABLE IF NOT EXISTS state (
    key   TEXT PRIMARY KEY,
    value TEXT
);
CREATE TABLE IF NOT EXISTS reports (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    ts    TEXT NOT NULL,
    kind  TEXT NOT NULL,
    body  TEXT NOT NULL
);
"""


class StateStore:
    def __init__(self, db_path: Path):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self.conn = sqlite3.connect(self.db_path, check_same_thread=False)
        self.conn.row_factory = sqlite3.Row
        self._migrate()

    def _migrate(self) -> None:
        self.conn.executescript(SCHEMA)
        self.conn.commit()

    # ---- tasks ---------------------------------------------------------
    def add_task(self, bot: str, kind: str, payload: dict) -> int:
        cur = self.conn.execute(
            "INSERT INTO tasks (bot, kind, payload, status) VALUES (?, ?, ?, 'pending')",
            (bot, kind, json.dumps(payload, ensure_ascii=False)),
        )
        self.conn.commit()
        return int(cur.lastrowid)

    def take_task(self, bot: str) -> dict | None:
        """Claim the longest-waiting pending task (round-robin).

        Ordering by updated_at means a poll_job that re-queues itself goes to
        the back of the line instead of monopolizing every cycle (id-ordering
        starved all newer tasks while one poll_job waited on a busy engine).
        Fresh tasks still run FIFO: their updated_at equals created_at.
        """
        row = self.conn.execute(
            "SELECT * FROM tasks WHERE bot = ? AND status = 'pending' "
            "ORDER BY updated_at ASC, id ASC LIMIT 1",
            (bot,),
        ).fetchone()
        if row is None:
            return None
        self.update_task(row["id"], status="processing")
        return self._row_to_dict(row)

    def complete_task(self, task_id: int, result: dict | None = None,
                      error: str | None = None) -> None:
        # Success clears any stale error from earlier retries — the office must
        # not keep showing an old ⚠ on work that has since completed.
        self.update_task(task_id, status="done", result=result,
                         error=error if error is not None else "")

    def fail_task(self, task_id: int, error: str) -> None:
        self.update_task(task_id, status="failed", error=error)

    def update_task(self, task_id: int, status: str | None = None,
                    result: dict | None = None, error: str | None = None) -> None:
        sets = ["updated_at = datetime('now', 'localtime')"]
        args: list[Any] = []
        if status is not None:
            sets.append("status = ?"); args.append(status)
        if result is not None:
            sets.append("result = ?"); args.append(json.dumps(result, ensure_ascii=False))
        if error is not None:
            sets.append("error = ?"); args.append(error)
        args.append(task_id)
        self.conn.execute(f"UPDATE tasks SET {', '.join(sets)} WHERE id = ?", args)
        self.conn.commit()

    def pending_tasks(self, bot: str) -> list[dict]:
        rows = self.conn.execute(
            "SELECT * FROM tasks WHERE bot = ? AND status = 'pending' ORDER BY id ASC",
            (bot,),
        ).fetchall()
        return [self._row_to_dict(r) for r in rows]

    def count(self, bot: str, status: str = "pending") -> int:
        row = self.conn.execute(
            "SELECT COUNT(*) AS c FROM tasks WHERE bot = ? AND status = ?",
            (bot, status),
        ).fetchone()
        return int(row["c"])

    # ---- state ---------------------------------------------------------
    def get_state(self, key: str, default: str | None = None) -> str | None:
        row = self.conn.execute("SELECT value FROM state WHERE key = ?", (key,)).fetchone()
        return row["value"] if row is not None else default

    def set_state(self, key: str, value: str) -> None:
        self.conn.execute(
            "INSERT INTO state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            (key, value),
        )
        self.conn.commit()

    # ---- reports -------------------------------------------------------
    def append_report(self, kind: str, body: dict) -> int:
        self.conn.execute(
            "INSERT INTO reports (ts, kind, body) VALUES (datetime('now','localtime'), ?, ?)",
            (kind, json.dumps(body, ensure_ascii=False)),
        )
        self.conn.commit()
        return int(self.conn.execute("SELECT last_insert_rowid()").fetchone()[0])

    def get_reports(self, limit: int = 50) -> list[dict]:
        rows = self.conn.execute(
            "SELECT id, ts, kind, body FROM reports ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
        return [self._row_to_dict(r) for r in rows][::-1]

    @staticmethod
    def _row_to_dict(row: sqlite3.Row) -> dict:
        d = dict(row)
        if d.get("payload"):
            try:
                d["payload"] = json.loads(d["payload"])
            except json.JSONDecodeError:
                pass
        if d.get("result"):
            try:
                d["result"] = json.loads(d["result"])
            except json.JSONDecodeError:
                pass
        return d
