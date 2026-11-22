"""Jarvis Network dashboard watchdog — keeps http://127.0.0.1:8768 alive.

Restarts server.py if /state stops responding. Launched hidden at logon via
Startup/JarvisNetwork.vbs. Stdlib-only server, so any stable Python works.
"""
import subprocess
import time
import urllib.request

PY = r"D:\OmniVoice\.venv\Scripts\pythonw.exe"
SERVER = r"C:\Users\GideoNatrix\jarvis-network\server.py"
LOG = r"C:\Users\GideoNatrix\jarvis-network\server.log"
HEALTH = "http://127.0.0.1:8768/health"
FLAGS = 0x00000008 | 0x08000000  # DETACHED_PROCESS | CREATE_NO_WINDOW


def up() -> bool:
    try:
        with urllib.request.urlopen(HEALTH, timeout=5) as r:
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
        _lock.bind(("127.0.0.1", 8769)); _lock.listen(1)
    except OSError:
        raise SystemExit(0)  # another watchdog already holds the lock — do not duplicate
    while True:
        if not up():
            start()
            time.sleep(10)
        time.sleep(15)
