#!/usr/bin/env python3
"""Watch engine jobs; when one finishes, finalize it via bots/eddy.py --dispatch
(fetch clips -> save artifact JSON to vault Clips -> stash VOD -> hand Didi a post_job)."""
import json, os, sqlite3, subprocess, time, urllib.request

ENGINE = "http://127.0.0.1:8765"
PY = "C:/Users/Gideonatrix/AppData/Local/Python/pythoncore-3.12-64/python"
EDDY = "C:/Users/Gideonatrix/clips-company/bots/eddy.py"
COMPANY_DB = "C:/Users/Gideonatrix/clips-company/data/company.db"
LOG = "C:/Users/Gideonatrix/clips-company/logs/finalize_watch.log"
STATE = "C:/Users/Gideonatrix/clips-company/logs/finalized.txt"


def load_done():
    try:
        with open(STATE, encoding="utf-8") as f:
            return {int(x) for x in f.read().split() if x.strip()}
    except Exception:
        return set()


def mark_done(jid):
    with open(STATE, "a", encoding="utf-8") as f:
        f.write(f"{jid}\n")


def log(msg):
    line = f"[{time.strftime('%Y-%m-%dT%H:%M:%S')}] {msg}"
    print(line, flush=True)
    os.makedirs(os.path.dirname(LOG), exist_ok=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def get_jobs():
    with urllib.request.urlopen(ENGINE + "/jobs", timeout=10) as r:
        return json.load(r)


MAP = "C:/Users/Gideonatrix/clips-company/logs/finalize_map.json"


def eddy_tasks():
    out = {}
    # Static fallback: the company tasks table was truncated (15:40), so the
    # per-reel title/research comes from this map when the DB has no clip_jobs.
    try:
        with open(MAP, encoding="utf-8") as f:
            for vid, rec in json.load(f).items():
                out[vid] = {
                    "title": rec.get("title", ""),
                    "platform": rec.get("platform", "youtube"),
                    "url": rec.get("url", ""),
                    "research": rec.get("research"),
                    "campaign": rec.get("campaign"),
                }
    except Exception as e:
        log(f"map read err {e}")
    try:
        c = sqlite3.connect(COMPANY_DB)
        c.row_factory = sqlite3.Row
        for r in c.execute("select payload from tasks where bot='eddy' and kind='clip_job'"):
            try:
                p = json.loads(r["payload"])
            except Exception:
                continue
            vid = (p.get("url", "") or "").split("v=")[-1]
            if vid:
                out[vid] = p
        c.close()
    except Exception as e:
        log(f"tasks read err {e}")
    return out


def main():
    done = load_done()
    log(f"finalize watcher started (already finalized: {sorted(done)})")
    while True:
        try:
            js = get_jobs()
        except Exception as e:
            log(f"poll err {e}")
            time.sleep(30)
            continue
        tasks = eddy_tasks()
        for j in js:
            jid, vid, st = j["id"], j.get("video_id", ""), j["status"]
            if jid in done:
                continue
            if st == "done":
                p = tasks.get(vid, {})
                payload = {
                    "job_id": jid, "video_id": vid,
                    "title": p.get("title") or j.get("title") or vid,
                    "platform": p.get("platform", "youtube"),
                    "url": p.get("url", ""), "research": p.get("research"),
                    "campaign": p.get("campaign"),
                }
                log(f"job {jid} DONE ({vid}) -> finalize")
                ok = False
                try:
                    r = subprocess.run([PY, EDDY, "--dispatch", json.dumps(payload)],
                                       capture_output=True, text=True, timeout=240)
                    out = r.stdout.strip()
                    log(f"  rc={r.returncode} | {out[:300]} | {r.stderr.strip()[:200]}")
                    ok = (r.returncode == 0 and "finalized" in out)
                except Exception as e:
                    log(f"  finalize err {e}")
                if ok:
                    done.add(jid)
                    mark_done(jid)
                else:
                    log(f"  finalize not confirmed; will retry job {jid}")
            elif st in ("failed", "cancelled"):
                log(f"job {jid} {st} ({vid}) err={str(j.get('error',''))[:80]}")
                done.add(jid)  # in-memory only; not persisted as finalized
        time.sleep(45)


if __name__ == "__main__":
    main()
