"""One-shot pipeline demo: seed vision with real GTA 6 candidates, hand them
to eddy, and print a chief-of-staff report.

Run:  python scripts/run_pipeline.py
"""

from __future__ import annotations

import json
import subprocess
import sys
import time
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT))

from core.config import load_config  # noqa: E402
from core.state import StateStore  # noqa: E402

CANDIDATES = [
    {"url": "https://www.youtube.com/watch?v=VSQjwXv3QQk",
     "title": "OFFICIAL GTA 6 LIVE Gameplay LAUNCH", "platform": "youtube"},
    {"url": "https://www.youtube.com/watch?v=R45Sqqv7kRw",
     "title": "GTA 6 FULL GAME Walkthrough Part 1 PS5", "platform": "youtube"},
    {"url": "https://www.youtube.com/watch?v=rj42q2rmpqY",
     "title": "GTA 6 IS FINALLY HERE! LIVE Gameplay", "platform": "youtube"},
    {"url": "https://www.youtube.com/watch?v=iq9enDpIYCw",
     "title": "First Look at GTA 6 Gameplay | LIVE Reaction", "platform": "youtube"},
    {"url": "https://www.youtube.com/watch?v=X1RAT7BZk9A",
     "title": "Grand Theft Auto VI OFFICIAL 26 Min Gameplay", "platform": "youtube"},
    {"url": "https://www.youtube.com/watch?v=aNBzGXt67s0",
     "title": "How to Make GTA 6 Clips", "platform": "youtube"},
]


def main() -> int:
    config = load_config()
    store = StateStore(Path(config["company"]["db"]))
    (PROJECT / "clips").mkdir(exist_ok=True)
    seed_file = PROJECT / "candidates.jsonl"
    with open(seed_file, "w", encoding="utf-8") as fh:
        for c in CANDIDATES:
            fh.write(json.dumps(c) + "\n")

    print("=" * 62)
    print("STEP 1 -> EDD: research/organise (seeded candidates)")
    print("=" * 62)
    proc = subprocess.run(
        [sys.executable, "bots/edd.py", "--ingest", str(seed_file)],
        capture_output=True, text=True, cwd=PROJECT,
    )
    print(proc.stdout)
    if proc.returncode != 0:
        print("STDERR:", proc.stderr[-1000:])
        return proc.returncode

    time.sleep(2)  # let eddy pull the queue

    print("=" * 62)
    print("STEP 2 -> EDDY: submit jobs to the live Clips Studio engine")
    print("=" * 62)
    pending = store.pending_tasks("eddy")
    print(f"[drivers] pending clip jobs for eddy: {len(pending)}")
    for task in pending:
        print("   ", task["payload"]["url"], "|", task["payload"]["title"][:50])

    time.sleep(4)  # let eddy submit its first jobs

    print("\n[drivers] eddy work so far:")
    for t in store.conn.execute(
        "SELECT id, status, result FROM tasks WHERE bot='eddy' "
        "ORDER BY id DESC LIMIT 10"
    ):
        res = t["result"] or "{}"
        try:
            res = json.loads(res)
            res = json.dumps(res, ensure_ascii=False)[:220]
        except Exception:
            pass
        print("   #", t["id"], t["status"], "-", res)

    print("=" * 62)
    print("STEP 3 -> ED: status report")
    print("=" * 62)
    subprocess.run([sys.executable, "bots/ed.py", "report"],
                   cwd=PROJECT, capture_output=False)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
