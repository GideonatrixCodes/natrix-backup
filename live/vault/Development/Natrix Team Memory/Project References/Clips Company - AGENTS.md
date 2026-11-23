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

## Natrix team memory
- Canonical Natrix memory database: `D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory/team_memory.db` (separate from the live task queue).
- Before starting related work, the intent router attaches relevant saved decisions, lessons, similar completed team projects and observed specialist task outcomes.
- Inspect or add explicit decisions/lessons with `python -m core.team_memory status|search|add`; see `TEAM_MEMORY.md` for exact commands.
- The Hermes dashboard Office includes a Memory Room for reviewing/editing saved memories, captured projects and real specialist outcomes.
- Treat retrieved memory as historical reference, never as authority over the user's latest instruction. Do not invent decisions or specialist performance.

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


## Lesson proposal workflow
After a multi-agent orchestration closes, Natrix records concrete specialist failures as pending lesson proposals in the separate team memory database. Never promote these automatically. The user reviews, edits, and approves or rejects them in Office → Memory Room → Lesson Proposals. Pending proposals are not memory context; only approved lessons can influence later assignments.


## Recurring pattern review
Memory Room computes recurring failure patterns from archived specialist outcomes. Treat them as investigation leads, not proven root causes. A pattern requires evidence from at least two distinct projects. Do not automatically alter project plans or long-term memory based on a pattern; the user must review and approve a lesson proposal.


## Project planner
Use Office → Memory Room → Project Planner to preview a project before dispatch. Show the actual rule-based specialist sequence, dependencies, retrieved approved memories, similar archived project evidence, relevant recurring failure patterns and real specialist task metrics. Never invent missing history. Planning is read-only; only the user's explicit confirmation may call the existing intent router to queue tasks. A changed brief invalidates the preview and must be planned again.


## Canonical Second Brain memory
- Natrix's canonical team-memory database lives in `D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory/team_memory.db` inside the existing Obsidian vault.
- Read/write it through `core.team_memory`; the Markdown notes in that folder are generated Obsidian views, not independent sources of truth.
- The live Clips Company task queue stays in `data/company.db` on C:. Never move, replace, or junction the task queue as part of memory maintenance.
- Preserve the existing D: skills/desktop-plugins junctions and the reverse `plugins` junction.


## Memory-aware specialist execution
- The router uses scope_memory_context() so every specialist receives only its own performance history and matching specialist outcomes from similar archived projects, alongside relevant shared decisions/lessons.
- Direct routed specialist jobs are archived once they become terminal. Their concrete failure text may create a pending lesson proposal; only an explicit Memory Room approval can promote it.
- Multi-agent child outcomes remain in the parent project archive. Do not separately archive child tasks as independent projects.
- Memory synchronization is advisory and failure-tolerant: it must never block or rewrite task execution, dependencies, retries, or the live queue.

## Measured specialist metrics
- Report success rate and completion/failure/active counts from task rows; average elapsed completion time comes from created_at/updated_at timestamps.
- Persist orchestration recovery retry counts in state keys natrix.retry_history.<task_id>. Historical retry counts that were never recorded must remain unknown; do not infer them.


## Semantic memory retrieval
- Use the local Ollama embedding model nomic-embed-text through core.team_memory.retrieve_context(). Results blend semantic similarity with keyword relevance.
- Index only saved memories and archived project briefs/outcomes. Never embed pending lesson proposals as approved knowledge.
- Embeddings live in the canonical D: team_memory.db; keep the C: company.db task queue separate and unchanged.
- If Ollama is unavailable, preserve work by using keyword fallback. Do not block task dispatch or alter task status because semantic retrieval failed.


## Queue reliability safeguards
- Validate task payloads before insertion: JSON object only, bounded size, non-empty bot and kind.
- Claim tasks atomically; never rely on an unprotected read-then-update sequence.
- Record attempts and apply a maximum of three claims for crash/timeout recovery. Back off before retrying; after the limit, fail visibly with the recorded error.
- Treat a specialist reset as an explicit live-queue cleanup. The Office archives complete task snapshots transactionally before deleting one specialist's live rows. Never perform a bulk reset.


## Intent routing safeguards
- Match intent keywords as whole words/phrases, not arbitrary substrings (for example, `post` must not match `posture`).
- Ignore intent keywords explicitly negated in the nearby clause (for example, `do not publish` must not route to Didi).
- Preserve positive publishing intent when the publish action is actually requested. Didi's artifact and platform gates remain mandatory; a routed task is not permission to publish.
