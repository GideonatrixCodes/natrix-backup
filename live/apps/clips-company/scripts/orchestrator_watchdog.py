"""Orchestrator watchdog — keeps Ed (bots/ed.py) alive.

Single-instance lock on 127.0.0.1:8772. Every 20s it reads Ed's heartbeat from
company.db; if Ed has not beat in >60s it relaunches ed.py (pythonw, hidden).
Launched at logon by Startup/JarvisOrchestrator.vbs. Never opens a console.
"""
import socket, sqlite3, subprocess, sys, time
from datetime import datetime
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
DB = PROJECT / "data" / "company.db"
LOG = PROJECT / "logs" / "ed.log"
PYW = r"C:\Users\GideoNatrix\AppData\Local\Python\pythoncore-3.12-64\pythonw.exe"
DETACHED = 0x00000008 | 0x00000200
LOCK_PORT = 8772

def single_instance():
    s = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        s.bind(("127.0.0.1", LOCK_PORT)); s.listen(1); return s
    except OSError:
        return None

def heartbeat_age():
    try:
        conn = sqlite3.connect(f"file:{DB}?mode=ro", uri=True, timeout=5)
        row = conn.execute("SELECT value FROM state WHERE key='ed.heartbeat'").fetchone()
        conn.close()
        if not row: return None
        return (datetime.now() - datetime.fromisoformat(row[0])).total_seconds()
    except Exception:
        return None

def launch_ed():
    LOG.parent.mkdir(parents=True, exist_ok=True)
    fh = open(LOG, "ab")
    subprocess.Popen([PYW, "bots/ed.py"], cwd=PROJECT, stdout=fh, stderr=fh, creationflags=DETACHED)

def main():
    lock = single_instance()
    if lock is None:
        return  # another watchdog already running
    while True:
        try:
            age = heartbeat_age()
            if age is None or age > 60:
                launch_ed()
                time.sleep(30)  # give Ed time to start + beat
        except Exception:
            pass
        time.sleep(20)

if __name__ == "__main__":
    main()
