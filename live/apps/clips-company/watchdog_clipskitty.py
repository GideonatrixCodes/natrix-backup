"""Clips Kitty engine watchdog — keeps http://127.0.0.1:8765 alive.

Why this exists: the engine had NO supervisor. When its process went away
nothing brought it back, so Eddy's desk panel silently read "unreachable" and
the dashboard looked fine while the pipeline was dead.

Two traps it guards against, both hit for real:

  * The wrong database. `core/paths.py` resolves a relative `data_dir` to the
    checkout's `data/` — which is EMPTY in a source checkout — instead of the
    real library. The engine then boots green against an empty DB and the real
    library looks untouched. So we pin CLIPS_STUDIO_DATA_DIR (honoured at
    main.py:116) to the absolute library, and we REFUSE to start unless that
    library actually has a state.db.
  * Restart storms. The engine resumes interrupted jobs on start and can die
    on the same dead-LLM path (observed: a restart requeued 5 videos and they
    all went `failed`). A plain restart loop would spin forever, so a start
    that dies young backs off instead of retrying immediately.

Run hidden at logon via Startup/ClipsKitty.vbs. Stdlib only.
"""
from __future__ import annotations

import json
import os
import socket
import subprocess
import time
import urllib.request
from pathlib import Path

PY = r"C:\Users\GideoNatrix\AppData\Local\Python\pythoncore-3.12-64\pythonw.exe"
REPO = Path(r"C:\Users\GideoNatrix\clips-studio-src")
MAIN = REPO / "main.py"
CONFIG = Path(r"C:\Users\GideoNatrix\clips-company\config\clipskitty-serve.yaml")

PORT = 8765
LOCK_PORT = 8793          # held for the life of the process; a second watchdog exits
LOCAL_APP_DATA = Path(os.environ.get("LOCALAPPDATA") or (Path.home() / "AppData" / "Local"))
DATA_DIR = LOCAL_APP_DATA / "Clips Studio" / "data"

LOG = Path(r"C:\Users\GideoNatrix\clips-company\logs\clipskitty.log")
STATUS = Path(r"C:\Users\GideoNatrix\clips-company\logs\clipskitty-status.json")
HEALTH = f"http://127.0.0.1:{PORT}/health"

# Shared with the dashboard (/ck-status) so the panel can say "restarting" or
# "engine up, LLM down" instead of one flat "unreachable".
STATE = {"last_start": 0.0, "backoff_until": 0.0, "starts": 0, "starting": False}

POLL_S = 15.0             # healthy cadence
START_GRACE_S = 25.0      # uvicorn bind + first health beat
MIN_LIFETIME_S = 90.0     # a start that dies sooner counts as a crash
BACKOFF_S = 300.0
FLAGS = 0x00000008 | 0x08000000   # DETACHED_PROCESS | CREATE_NO_WINDOW


def log(msg: str) -> None:
    """Append one line. Retries: right after a spawn the child holds the log handle
    it inherited, and a bare open() can lose a sharing race — silently dropping a
    start/REFUSE line is exactly how a supervisor stops being debuggable."""
    line = f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}\n"
    for attempt in range(6):
        try:
            LOG.parent.mkdir(parents=True, exist_ok=True)
            with open(LOG, "a", encoding="utf-8") as fh:
                fh.write(line)
            return
        except Exception:
            if attempt == 5:
                return
            time.sleep(0.5)


def write_status() -> None:
    """Publish the supervisor's view so the dashboard can distinguish an engine
    that is restarting from one that is up but has no LLM. Atomic (tmp + replace)
    so a reader never sees a half-written file."""
    try:
        now = time.time()
        payload = {
            "ts": now,
            "age_s": None,
            "engine_up": up(),
            "starting": bool(STATE["starting"]),
            "last_start": STATE["last_start"] or None,
            "starts": STATE["starts"],
            "backoff_remaining_s": max(0.0, round(STATE["backoff_until"] - now, 1)),
            "data_dir": str(DATA_DIR),
        }
        STATUS.parent.mkdir(parents=True, exist_ok=True)
        tmp = STATUS.with_suffix(".tmp")
        tmp.write_text(json.dumps(payload), encoding="utf-8")
        tmp.replace(STATUS)
    except Exception:
        pass


def up() -> bool:
    try:
        with urllib.request.urlopen(HEALTH, timeout=5) as r:
            return r.status == 200
    except Exception:
        return False


def start() -> bool:
    """Launch the engine. Returns False (without spawning) if it would be unsafe."""
    if not MAIN.is_file():
        log(f"REFUSE: engine entry missing: {MAIN}")
        return False
    if not CONFIG.is_file():
        log(f"REFUSE: config missing: {CONFIG}")
        return False
    db = DATA_DIR / "state.db"
    if not db.is_file():
        log(f"REFUSE: no state.db at {db} — refusing to boot against a fresh/empty "
            f"library and orphan the real one")
        return False

    env = dict(os.environ)
    env["CLIPS_STUDIO_DATA_DIR"] = str(DATA_DIR)   # main.py:116 — absolute wins
    LOG.parent.mkdir(parents=True, exist_ok=True)
    # Log BEFORE spawning: the child inherits this log handle, and a line written
    # after the spawn can be overwritten by the child's first flush. Decision
    # first, action second — the order the log should read in anyway.
    log(f"start: engine launching (data_dir={DATA_DIR}, config={CONFIG.name})")
    with open(LOG, "ab") as fh:
        subprocess.Popen(
            [PY, str(MAIN), "--config", str(CONFIG), "serve", "--port", str(PORT)],
            cwd=str(REPO), env=env,
            stdout=fh, stderr=subprocess.STDOUT,
            stdin=subprocess.DEVNULL, creationflags=FLAGS,
        )
    return True


def main() -> int:
    lock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        lock.bind(("127.0.0.1", LOCK_PORT))
        lock.listen(1)
    except OSError:
        return 0        # another watchdog already holds the lock — do not duplicate

    log(f"watchdog up (health={HEALTH}, lock={LOCK_PORT})")
    write_status()
    while True:
        if up():
            STATE["backoff_until"] = 0.0
            STATE["starting"] = False
            write_status()
            time.sleep(POLL_S)
            continue

        wait = POLL_S
        if STATE["last_start"] and (time.time() - STATE["last_start"]) < MIN_LIFETIME_S:
            wait = BACKOFF_S
            STATE["backoff_until"] = time.time() + BACKOFF_S
            log(f"engine was down (previous start died young) — backing off {BACKOFF_S:.0f}s")
        write_status()
        time.sleep(wait)

        if up():
            continue
        if start():
            STATE["last_start"] = time.time()
            STATE["starts"] += 1
            STATE["starting"] = True
        write_status()
        time.sleep(START_GRACE_S)


if __name__ == "__main__":
    raise SystemExit(main())
