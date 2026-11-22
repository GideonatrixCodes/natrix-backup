"""OmniVoice voice-server watchdog (Jarvis's voice stays alive).

Checks http://127.0.0.1:8767/health; if the server is down, (re)starts it
detached with no console window. Started hidden at logon via the Startup
folder .vbs. Idempotent: a healthy server is never duplicated (port bind also
guards against a second instance).
"""
import os
import subprocess
import time
import urllib.request

PY = r"D:\OmniVoice\.venv\Scripts\pythonw.exe"
SERVER = r"D:\OmniVoice\omnivoice_server.py"
LOG = r"D:\OmniVoice\server.log"
HEALTH = "http://127.0.0.1:8767/health"
PAUSE = r"D:\OmniVoice\VOICE_OFF"  # dashboard toggle: while this file exists, stay down
# DETACHED_PROCESS | CREATE_NO_WINDOW -> no console flash, survives parent exit
FLAGS = 0x00000008 | 0x08000000


def up() -> bool:
    try:
        with urllib.request.urlopen(HEALTH, timeout=3) as r:
            return r.status == 200
    except Exception:
        return False


def start() -> None:
    with open(LOG, "ab") as log:
        subprocess.Popen([PY, SERVER], stdout=log, stderr=subprocess.STDOUT,
                         stdin=subprocess.DEVNULL, creationflags=FLAGS)


if __name__ == "__main__":
    import socket
    _lock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    try:
        _lock.bind(("127.0.0.1", 8770)); _lock.listen(1)
    except OSError:
        raise SystemExit(0)  # another watchdog already holds the lock — do not duplicate
    while True:
        if os.path.exists(PAUSE):
            time.sleep(15)
            continue
        if not up():
            if os.path.exists(PAUSE):  # re-check: OFF may have landed during the health probe
                time.sleep(15)
                continue
            start()
            time.sleep(90)  # allow model load before re-checking (no duplicate spawns)
        time.sleep(15)
