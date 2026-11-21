# Didi posting lane — viral title generation + safe dry-run drafts

## `viral_boost` is a function, not a tool
`viral_boost(title, video_id, trends=None, reasons=None, research=None, campaign=None)` lives in
`clips-company/bots/didi.py`. It is NOT in the Hermes tool catalog — `tool_search` returns nothing
for it. It builds a prompt from `edd.trends` + `edd.research_brief` keywords/title_patterns plus an
optional `research` dict, calls `core.gateway.gateway_chat`, parses JSON
(`{"titles":[3],"caption":"..","hashtags":".."}`), and INSERTs the result into the analytics DB.
Importing it directly is the only way to generate copy without side effects on the company DB.

## Gate: do not post_job an un-cut clip
`didi.main(--dispatch)` -> `run_post()` does three things: creates+completes a `post_job` task,
writes the viral row, and runs `UPDATE vods SET status='posted'`. That status is Eddy's cleanup
signal (deletes the full VOD, disk lifecycle). Check engine state before dispatching
(`curl -s http://127.0.0.1:8765/jobs`): only dispatch when the job is `done` or `clip_count>0`.
`queued` is not `done` and a long stream stays `running` for hours.

## Artifact gate on an INCOMING post_job
Never run a `post_job` whose `clips_saved` is null/empty. Eddy's `finalize_job` gates on
`video.status == 'done' OR clip_count > 0`, so it can pass and still save nothing when
`GET /videos/{id}/clips` returns `[]` (render/registration gap) — the handoff then arrives with
`clip_count: 0, clips_saved: null`. Require BOTH: `clips_saved` names a path AND that file exists
under `clips_dir`. A post_job with no artifact is an incomplete handoff: flag it back, don't post.

**The gate is now enforced in code, not just by discipline:** `run_post()` checks
`payload["clips_saved"]` and, if missing or the file does not exist, completes the task with
`status="held"` + a `reason` and returns BEFORE the `vods.status='posted'` write — so a VOD can no
longer be marked posted (and deleted by Eddy's cleanup) on an artifact-less handoff. Treat a `held`
as your signal that the artifact never reached `clips_dir`: re-finalize, don't retry the post.
Test changes to this path against a COPY of `data/company.db` (`shutil.copy` then
`StateStore(copy)`), stub `didi.gateway_chat` for determinism, and assert both branches:
missing artifact -> `held` + `vods` unchanged; real artifact -> proceeds.

## Campaign targeting
`campaign_hint(campaign)` normalises the field Eddy sends — dict `{streamer,name,url,model,tags}`
(from `clip_job`) or a plain string (from `finalize_map.json`) — into prompt text; missing/`None`
yields empty and `viral_boost` then emits an explicit "do NOT invent a campaign" line instead.
`run_post` forwards `payload["campaign"]` and records it in the task result. Under "one campaign per
post ever" a wrong or guessed campaign is worse than none, so never default one in.

## Dry-run draft for a queued cut
```python
import json, os, sys
from pathlib import Path
ROOT = Path("C:/Users/GideoNatrix/clips-company")
sys.path.insert(0, str(ROOT))

def _load_key():
    # core/gateway.py reads $HERMES_HOME/.env; a non-default profile .env may have no key
    for cand in [Path("C:/Users/GideoNatrix/AppData/Local/hermes/.env"),
                 Path(os.environ.get("LOCALAPPDATA", "")) / "hermes/profiles/didi/.env"]:
        try:
            for line in cand.read_text(encoding="utf-8").splitlines():
                if line.startswith("API_SERVER_KEY=") and line.split("=", 1)[1].strip():
                    return line.split("=", 1)[1].strip()
        except Exception:
            pass
    return ""
os.environ.setdefault("API_SERVER_KEY", _load_key())

from core.config import load_config
from core.state import StateStore
from bots.didi import viral_boost, load_trends

cfg = load_config(ROOT / "config.yaml")
store = StateStore(Path(cfg["company"]["db"]))
trends = load_trends(store)
brief = json.loads(store.get_state("edd.research_brief") or "{}")
edt = brief.get("trends") or {}
research = {"why_hot": edt.get("hot_moments", []),
            "hook": (edt.get("title_patterns") or [""])[0],
            "clip_focus": edt.get("hot_moments", [])[:4],
            "caption_angle": (edt.get("topics") or [""])[0],
            "hashtags": edt.get("keywords", [])[:8]}
viral = viral_boost("<source title>", "<video_id>", trends, research=research)
print(json.dumps(viral, indent=2, ensure_ascii=False))
```
Build `research` only from fields that exist in the real state (map `hot_moments`->`why_hot`,
`topics[0]`->`caption_angle`, `keywords`->`hashtags`). Never invent facts to fill a field.

## Read-back verification (run these, don't guess)
```bash
curl -s http://127.0.0.1:8765/health          # engine alive?
curl -s http://127.0.0.1:8765/jobs             # job statuses (queued != done)
curl -s http://127.0.0.1:8766/state            # dashboard feed + per-bot task counts
python -c "import sqlite3;c=sqlite3.connect('data/company.db');print(c.execute(\"select bot,status,count(*) from tasks group by bot,status\").fetchall())"
python -c "import sqlite3;a=sqlite3.connect('C:/Users/GideoNatrix/jarvis-network/analytics.db');print(a.execute('select * from viral order by rowid desc limit 3').fetchall())"
```
Analytics `viral` columns are `(video_id, kind, options, ts)` — the JSON payload is in `options`.
There is no `payload` and no `created_at`; querying either raises `no such column`.
Confirm a draft left no trace: `didi` task counts unchanged and no `vods` row for the video_id.

## Platform gate
`didi.post_schedule.dry_run` defaults to true and `clips-company/config/` ships only `.env.example`.
`has_secrets()` needs per-platform keys (youtube_shorts: YOUTUBE_API_KEY + YOUTUBE_CHANNEL_ID;
tiktok: TIKTOK_CLIENT_ID/SECRET/CALLBACK_URL; instagram_reels: INSTAGRAM_ACCESS_TOKEN). Report
gated vs unlocked; never claim a post happened.
