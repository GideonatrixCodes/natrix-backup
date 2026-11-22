# clips-company — agent rules & standing inventory

Read this before touching anything. The honesty/verification charter in
`$HERMES_HOME/SOUL.md` applies here too. **Never fabricate; verify with real
tool output; show visual proof for UI claims.**

## What already exists (do NOT rebuild or duplicate)

| Piece | Where | How it runs |
|---|---|---|
| `vision` (researcher) | `bots/vision.py` | finds/scores GTA 6 VODs, enqueues `clip_job` for summerhouse |
| `summerhouse` (editor+poster) | `bots/summerhouse.py` | drives Clips Studio engine; fast `--dispatch` submit + separate `finalize_job`; `--full` for whole pipeline |
| `chief_of_staff` (orchestrator) | `bots/chief_of_staff.py` | background daemon; crash-proof dispatch; writes reports |
| Shared state | `data/company.db` (SQLite) | `tasks`, `state`, `reports` — single source of truth |
| Live dashboard | `scripts/dashboard.py` + `dashboard.html` | serves `http://127.0.0.1:8766` (`/state` JSON + UI). `/state` exposes `work` (label/reasons); UI shows a ⚡ WORK MODE banner when a bot has a processing task, the engine has a queued/running job, or tasks are pending — else 💤 STANDBY. DB path is resolved against the project root, not cwd. |
| Desktop button plugin | `$HERMES_HOME/desktop-plugins/clips-dashboard-button/plugin.js` | "🐈 Open Clips Dashboard" under Sessions + statusbar chip |
| Cron monitor | job `wait-kai-cenat-then-clip-demo` | watches engine job 1; runs short-video demo when it finishes |
| Config | `config.yaml` + `config/.env.example` | secrets only in `.env` |

## Fixed paths / endpoints
- Clips Studio engine API: `http://127.0.0.1:8765` (`/jobs`, `/videos/{id}`, `/videos/{id}/clips`, `/health`).
- Engine `data/downloads` is an NTFS **junction** → `D:/mysecondbrain_gideonatrix/mysecondbrain/Clips/full vods` (2026-11-20): engine downloads land directly in the vault. Any move/copy logic between those two paths MUST check `os.path.samefile` first (see eddy.stash_vod) or it deletes the VOD.
- Dashboard: `http://127.0.0.1:8766`.
- **Edited clips save to:** `D:/mysecondbrain_gideonatrix/mysecondbrain/Clips` (via `company.clips_dir`). Never redirect to a throwaway dir.
- Project root: `C:/Users/GideoNatrix/clips-company`.

## Verify commands (run these, don't guess)
```bash
curl -s http://127.0.0.1:8765/health          # engine alive?
curl -s http://127.0.0.1:8765/jobs            # job statuses (queued != done)
curl -s http://127.0.0.1:8766/state           # dashboard feed / bot counts
python -c "import sqlite3;print(sqlite3.connect('data/company.db').execute('select bot,status,count(*) from tasks group by bot,status').fetchall())"
```

## Hard rules
1. **`queued` is NOT `done`.** The engine worker is FIFO/single-process; a long
   stream stays `running` for hours. Only `status=done` or `clip_count>0` means finished.
2. **Engine dedups identical URLs** — a repeat `POST /jobs` returns
   `already_queued` + `queued_job_id`; reuse that ID, don't raise or duplicate.
3. **A done task needs a real artifact** written under `clips_dir` and its path
   recorded in `result` before it counts as done.
4. **Posting stays dry-run** (`summerhouse.post_schedule.dry_run: true`) until the
   user populates `config/.env`. Report unlocked vs gated platforms; never fake a post.
5. **Never let a busy engine block/kill the daemon.** Dispatch wraps
   `subprocess.run` in try/except (`TimeoutExpired` + generic); executor splits
   fast-submit from slow-finalize.
6. **Inspect before changing.** Check the DB / running processes / files first.
   Don't restart the engine or reset the queue without checking what's running.

## Current state (as of handoff)
- Waiting on engine **job 1** = Kai Cenat GTA 6 stream (`VZqAPdUvqnQ`, ~11.6 hr).
  The cron monitor auto-runs the short-video clip demo when it finishes.
- Dashboard + orchestrator daemon + button plugin are live.
- See the `multi-agent-automation-pipeline` skill for the full procedure and pitfalls.
