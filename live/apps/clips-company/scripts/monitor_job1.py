"""Watchdog: print the Kai Cenat job's status (deterministic, no timestamps).

Used as a cron `monitor`. While the job is still running this prints
'running' every tick (no change -> agent stays asleep). When the engine
marks it done/failed the output changes and the agent is woken to run the
short-video end-to-end demo.
"""
import json
import urllib.request

VIDEO_ID = "VZqAPdUvqnQ"  # Kai Cenat GTA 6 Part 1

try:
    with urllib.request.urlopen("http://127.0.0.1:8765/jobs", timeout=10) as r:
        jobs = json.load(r)
    status = "not_found"
    for j in jobs:
        if j.get("video_id") == VIDEO_ID:
            status = j.get("status", "unknown")
            break
    print(status)
except Exception:
    print("engine_unreachable")
