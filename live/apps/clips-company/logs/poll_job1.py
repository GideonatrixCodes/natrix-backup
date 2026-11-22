#!/usr/bin/env python3
"""Poll engine job 1 (video mlguGHEeVO0) and log status to a file."""
import json, time, urllib.request, datetime, sys

URL = "http://127.0.0.1:8765/jobs"
LOG = "/c/Users/GideoNatrix/clips-company/logs/poll_job1.log"
TARGET = "1"
INTERVAL = 60


def fetch_jobs():
    with urllib.request.urlopen(URL, timeout=10) as r:
        return json.load(r)


def log(msg):
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    line = f"[{datetime.datetime.now().isoformat()}] {msg}"
    print(line, flush=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def main():
    # wait for a job to actually be running rather than racing startup
    time.sleep(3)
    started = False
    while True:
        try:
            jobs = fetch_jobs()
        except Exception as e:
            log(f"poll error: {e}")
            time.sleep(INTERVAL)
            continue
        for j in jobs:
            if str(j.get("id")) == TARGET:
                st = j.get("status")
                log(f"job {TARGET} status={st} video={j.get('video_id')} started={j.get('started_at')} finished={j.get('finished_at')} attempts={j.get('attempts')}")
                if st == "done":
                    log("JOB DONE")
                    sys.exit(0)
                if st == "failed":
                    log(f"JOB FAILED: {j.get('error')}")
                    sys.exit(1)
                if st in ("queued", "running"):
                    started = True
                else:
                    started = False
        time.sleep(INTERVAL)


if __name__ == "__main__":
    main()
