---
name: multi-agent-automation-pipeline
description: "Autonomous pipeline: research, executor, coordinator."
version: 1.0.0
author: Hermes Agent
license: MIT
metadata:
  hermes:
    tags: [autonomous-agents, multi-agent, queue, automation]
    homepage: https://github.com/NousResearch/hermes-agent
---

# multi-agent-automation-pipeline

Build and run a team of autonomous bots (researcher -> executor -> orchestrator) that share one SQLite queue, act on a local HTTP API, and report a status summary. The clips-company pipeline uses this shape with the LIVE roles `edd` (researches/topics) -> `eddy` (executes against the local Clips Studio engine) -> `didi` (posts), dispatched by `natrix`; `vision`/`summerhouse`/`chief_of_staff` are its legacy predecessors. Role map + handoff diagnostics: the `clips-company-workflow` skill.

## When to Use

Use this skill when you need to stand up an autonomous team that:
- acquires items from a live source (web / YouTube / Twitch / Kick VODs) and turns them into work items;
- drives a local HTTP API (no code changes to the app itself) to execute the item;
- coordinates between the running pieces and reports a visible, citable status summary.
Typical triggers: "set up a bot that...", "go find me content and do X automatically", "who is doing what, and what did they hand off?".

## Standing rules (always on)

1. **Be honest, show proof visibly.** Report real tool output; never fabricate results, URLs, or file contents. A claim without corresponding tool output stays unsaid.
2. **Credential-gated writes stay dry-run until unlocked.** Posting, publishing, deleting, or paying must not fire until API keys are supplied. Default to saying "what it WOULD do" and the exact window it would run in.
3. **Secrets live in `.env` only.** Never commit a key; run `config/.env.example` -> `.env`. Document each required key with the handler that consumes it.
4. **One source of truth.** The shared SQLite queue is where bots hand off and the orchestrator reads results from. The orchestrator does not invent facts; it reports queue records.
5. **A failure is a failure, and a failed task is retryable.** Mark the task `failed`, set its `error` field, increment `attempts` - do not narrate the failure in prose.
6. **The user must be able to SEE the bots working.** Ship a live visual dashboard (bot cards with working/idle status + counts, engine jobs, task queue, recent reports) plus a company-wide WORK MODE/STANDBY banner driven by a `/state.work` signal, not just terminal logs; verify the render with a browser screenshot. See `references/visual-dashboard.md`.
7. **Save produced artifacts into the user's vault.** Edited clips/outputs go to a dedicated folder under `D:/mysecondbrain_gideonatrix/mysecondbrain` (e.g. `.../Clips`), wired via `company.clips_dir` - not a throwaway project dir.
8. **Jarvis's voice is OmniVoice (local TTS) — do not break it.** `tts.provider=omnivoice` drives a persistent GPU server on `127.0.0.1:8767` with a logon watchdog. Before changing TTS or killing that server, read `references/jarvis-voice.md` and verify with `curl :8767/health`.
9. **Jarvis Network dashboard (`127.0.0.1:8768`) shows real integration status.** Node active/inactive comes from live checks, never hardcoded/faked. See `references/jarvis-network.md`; light up gray nodes only by genuinely connecting accounts.
8. **Survive model rotation.** If the user switches models or distrusts weaker ones, persist the honesty/verification mandate in the always-loaded layers, not only this skill: a charter appended to `$HERMES_HOME/SOUL.md` (loads every session), a compact user-memory mandate (every turn), and a project `AGENTS.md` carrying the standing inventory + copy-paste verify commands. Hand off a state description you verified with real commands, never an assumed one. A skill alone loads only when triggered, so it cannot guarantee a weaker model sees the rules.
10. **Back up the vault + dashboard to the user's Google Drive for crash recovery.** Use rclone with the user's OAuth login (no API keys) — see `references/drive-backup.md`. Never claim a backup works until the files are verified present in Drive. **Videos never go to Drive** — Eddy's VODs/clips stay on the PC only; the sync excludes all video extensions and `Clips/full vods/**`.
11. **Route work to the crew by capability — don't hoard it.** The crew exists so tasks run through the bot whose skills/plugins/tools match: dev/build → Dexter, art → Ed, security → Friday, research → Edd, editing → Eddy, posting/viral → Didi. Enqueue through the shared queue so the work is visible in Agents Office; doing it in-session or via generic subagents when a crew bot matches defeats the setup the user deliberately built. Lead, brief, and verify from the orchestrator seat — the bot does the work. If the matching bot's runner can't yet execute the job (e.g. only drafts plans), upgrade the runner, don't bypass the bot.

## Procedure

1. **Scaffold shared state.** One SQLite file with `tasks` (bot, kind, payload, status, created_at, updated_at, result, error), `state` (key/value), `reports` (append-only). Bots write to it; the orchestrator reports from it.
2. **Scaffold config.** `config.yaml` (paths, cadence, thresholds, engine base URL) + `config/.env.example` (keys required). Load via `core/config.py`; secrets via its env reader.
3. **Research bot** - acquire candidates (web search or local feed), normalize URLs, score, de-duplicate, and enqueue `clip_job` tasks (broker field `bot=executor`) for the executor.

3a. **Researcher (Edd) - candidate brief handoff**

The researcher's output is a scorable candidate plus a research brief that grounds the cut in real evidence. Hand off to `eddy` a `clip_job` whose payload carries the brief under `payload.research`, so Eddy can caption and cut from it and Didi can post from it.

Procedure:
1. **Acquire** live candidates with `web_search`; de-duplicate on `video_url`, keeping the highest score.
2. **Score** with the crew scoring function (`PLATFORM_SCORES` + `KEYWORD_SCORES` in `bots/edd.py`) - not by opinion.
3. **Filter** against `edd.candidate_score_threshold` (currently 6); do not brief anything below the bar.
4. **Brief** every cleared candidate through `build_research()` so the brief fields are `why_hot`, `hook`, `clip_focus`, `caption_angle`, `hashtags`.
5. **Hand off** candidate + brief as `clip_job` to `eddy`, with the brief under `payload.research`.

Standing rule:
**Ground the brief in the verified source, never in hype.** Every brief field must trace to a real candidate title, description snippet, or search result. Do not invent `why_hot`, hooks, or focus moments the source does not support; if the source does not show the hook, pass only what it does support and flag the candidate as weak.

4. **Execution bot** - take a `clip_job`, act on the external system (submit to the local engine, poll status, fetch artifacts), save artifacts, and schedule the post. Mark the `clip_job` task `done`; record the artifact path in `result`.
5. **Orchestrator** - watch the queue, run one dispatch round per cycle, accept ad-hoc tasks, append a timestamped report. Run as a background daemon so the bots self-schedule. Dispatch must be crash-proof and the executor must split fast-submit from slow-finalize so a busy engine never blocks or kills the daemon (`references/engine-driver.md`).
6. **Live dashboard** - serve the shared state as JSON + a polling HTML page so the user watches the bots work; verify with a browser screenshot (`references/visual-dashboard.md`).

## Tracked build projects (specialist team + Office)

When the user asks for a build with named specialists and wants the project, assignments, stages, progress and completion tracked in Natrix Office: check for an existing routed workstream first, run the stages (the matching crew bot when its runner works; otherwise take ownership and say plainly that the crew runner failed), register one project row with one stage row per specialist, then complete each linked task so the automatic checkpoint + static QA hook fires — with `result["files"] = [absolute paths under the QA roots]`; a list under `result["artifacts"]` is silently ignored and QA reports `no_reported_artifact`. Full recipe, table shapes and verify commands: `references/office-project-tracking.md`.

## Order of operations

1. Reset the queue to pending before a fresh run: `UPDATE tasks SET status='pending' WHERE bot=?`.
2. Research bot seeds candidates -> enqueues `clip_job` tasks.
3. Orchestrator dispatches the oldest pending `clip_job` per cycle; executor takes it, runs, completes.
4. After each cycle, orchestrator appends a report.

## Decision points

- **One-off / round-robin dispatch** (`--dispatch`) vs **long-running daemon** (`--polling`)? Use `--dispatch` for scheduled runs and ad-hoc tasks; `--polling` for a continuously looping daemon.
- **Dev/build job longer than the dispatch subprocess timeout (120s)?** Route to Dexter `dev_job` with payload `mode:"build"`: fast-submit spawns a detached `--build-worker` that drives a persistent gateway-agent session (`core.gateway.gateway_build`, timeout up to ~3600s, session kept alive for resume) and completes/fails the task itself; natrix sweeps dead workers by pid+create_time each cycle. Never raise the dispatch timeout to wait synchronously — that blocks the whole queue. See the crew section in `references/jarvis-network.md`.
- **Posting enabled?** Posting now lives on Didi: `didi.post_schedule.dry_run: true` while keys are absent (`summerhouse.*` is legacy — do not flip it). Set to `false` only after `config/.env.example` was copied to `.env` and every required key is populated. Current role map (edd/eddy/didi/natrix) lives in the `clips-company-workflow` skill.

## Pitfalls

- **A delegated research/ingest call that returns an empty set is a failure, not a result.** Do not trust the call's success exit; read the persisted state back and confirm it is non-empty. An empty trends/brief state silently starves every downstream title/clip step, and the caller has no signal that anything went wrong.
- **Dashboard empty / bots idle despite recent reports:** a zero-row `tasks` table with non-zero `sqlite_sequence.seq` and non-zero freelist pages means DELETE committed but the file not vacuumed. The dashboard reads tasks for bot counts; an empty table shows idle/STANDBY even though `reports` and `state` show recent activity. Recover before reporting the system healthy: carve free pages (`scripts/carve_tasks.py`) to JSON, verify bot/status/created_at shape, then restore with INSERT of explicit ids. After restore, re-query `/state` and check WORK MODE banner + bot badges. This is the documented SQLite undelete path; do not VACUUM before carving.
- **The engine dedups identical-URL jobs.** A second `POST /jobs` for the same URL returns `already_queued` + `queued_job_id`; reuse that ID instead of raising, or the engine grows duplicate jobs.
- **Treat "queued" as NOT done.** The engine worker is FIFO and single-process; a long job (11.6-hr stream) sits "running" for hours, never "done". Only `status=done` or `clip_count > 0` means the run finished.
- **A "done" job must have a real artifact.** The executor must actually write `clips/*.json` and record the path in `result` before the task counts as done.
- **Gate every posting path.** Report which platforms are unlocked vs. waiting on secrets; a posting path that silently succeeds when the key is missing is a security bug.
- **`dry_run` gates the external post, not the internal bookkeeping.** A dispatch run still creates+completes queue tasks and flips lifecycle status (e.g. `vods.status='posted'`), which downstream cleanup acts on. Never use a live dispatch to "preview" an item whose artifacts aren't finished — call the generator function directly to produce the read-only artifact.
- **Never let a busy backend block or kill the daemon.** Wrap the dispatch `subprocess.run` in try/except for `TimeoutExpired` and generic errors, record the outcome, and keep looping. Split the executor into fast `submit` (enqueue + return) and separate `finalize` (poll + fetch artifacts, re-queue if not ready); a dispatch that waits synchronously on a FIFO engine stuck behind a multi-hour job times out and crashes the orchestrator.
- **Cron demo re-runs: check before restarting.** A monitor state change (e.g. engine_unreachable → failed, or → not_found when the user deleted the job / the engine DB was reset) can fire after an earlier cron run already completed the demo. not_found is NOT a reason to restart: check /queue for paused:true (deliberate user action — leave it) and for a user-queued job before touching anything. Inspect `/jobs` + the latest summerhouse task first; if a short-video job is already `done` with `clip_count>0`, a saved artifact JSON and real mp4s on disk, report that verified result instead of restarting an idle engine and duplicating work.
- **Engine restart wipes job IDs -> stale `job_id` finalize tasks loop forever.** After a queue reset, `finalize_job` can't find the old job, sets the task back to `pending`, and the daemon re-dispatches it every cycle (thousands of junk dispatch rows). Repair: check the engine `state.db` `videos` table — if the video has no record or is stuck `queued` with no job in `/jobs`, it can never finalize. Mark those summerhouse tasks `failed` with an explicit error; if duplicate fresh-URL tasks are pending (vision re-seeds duplicates), no work is lost — the daemon resubmits them and engine URL-dedup prevents duplicate jobs. Also fail tasks stuck in `processing` from a dead dispatch. Verified 2026-11-19: failing 6 stale tasks stopped a ~10s retry loop and the queue resumed real submissions within one cycle.
- **Dashboard `/state` empty reply = stale viewer process.** If `GET /` returns 200 but `/state` closes the connection instantly (curl http:000 in milliseconds), test the on-disk code in-process: `sys.path.insert(0,'scripts'); import dashboard; dashboard.snapshot()`. If that succeeds, the running `pythonw dashboard.py` predates a code change — restart ONLY the dashboard process (confirm identity via Win32_Process CommandLine + the port's PID first; never touch the engine), then re-verify `/state` returns JSON and screenshot the UI.
- **`engine_unreachable` can be transient — re-check live before acting.** The single-process engine's HTTP stalls during heavy rendering, so a monitor curl can time out while the engine is healthy and mid-job. Always verify with a fresh `/health` + `/jobs` before any restart decision; never restart on one unreachable reading.
- **`engine_unreachable` + curl exit 7 (connection refused) right after a fresh boot = host reboot, not a stalled engine.** Check `systeminfo | grep 'Boot Time'`. Nothing auto-starts the engine/ollama/dashboard/daemon (no Startup entries) — restore them per `references/engine-driver.md`, don't re-run an already-verified demo. After restore, check `GET /queue`: `paused:true` is a deliberate user action (often set alongside job cancels) — leave it paused and report; cleanly-queued jobs (`interrupted=0`) survive in state.db and resume when the queue is unpaused.
- **Engine queue caps at 5 videos: `POST /jobs` returns HTTP 409 "queue is full" when 5 jobs are active.** summerhouse raises on 409; the dispatch crash-path must re-queue the task — `chief_of_staff.dispatch` now auto-requeues any rc≠0 task still `processing`. Retries succeed once a slot frees; don't treat 409 as a dead job or fail the task permanently.
- **`take_task` must round-robin: `ORDER BY updated_at ASC, id ASC`.** With id-ordering, a poll_job that re-queues itself monopolized every cycle and starved all newer tasks for hours (hundreds of junk dispatch rows for one job). Fixed 2026-11-19. Also check for DUPLICATE daemon processes — two chief_of_staff pythons (one from a stray venv) were found racing one queue; keep exactly one, launched with the standard interpreter and CWD=clips-company.
- **Junctioned downloads + move-based stash = data loss.** The engine's `data/downloads` is an NTFS junction to the vault `Clips/full vods` (2026-11-20), so engine downloads land directly in the vault. Any code that "moves" a VOD from downloads to full vods MUST check `os.path.samefile(src, dst)` first — the classic `dst.unlink(); src.rename(dst)` sequence DELETES the VOD when both paths are the same file. `eddy.stash_vod` carries this guard; keep it.
- **After a crash/reboot, the interrupted session may resume itself and keep working.** Before editing shared project files, check for OTHER live sessions on the same project: Hermes `state.db` `session_turn_leases` is the authoritative live-turn signal (a held lease = turn in flight even when `sessions.last_activity_at` looks stale), corroborated by the newest messages of the suspect session. Two agents interleaving edits in one bot file produces hybrid code and data-loss bugs. One owner per file; the second session verifies/fixes interactions, not re-implements. If the other session is actively doing the SAME task, ask the user who owns it; after they stop it, wait (bounded foreground loop) for the lease to release before taking ownership, then re-verify service health — a stopped turn can leave a crashed restart or half-finished edit behind.
- **Enqueue with ABSOLUTE DB paths from outside the project CWD.** `company.db` is relative in config.yaml; a StateStore opened from the execute_code kernel (CWD=home) silently creates a stray empty queue — a fresh task id of 1 on a queue that should hold thousands is the tell. Pass the absolute path, verify count/MAX(id) after insert, and close lingering kernel connections before deleting a stray DB (Windows holds the file lock until every connection is closed).
- **Engine restart wipes the videos/clips DB tables, but rendered mp4s survive on disk.** Artifact JSONs can be reconstructed from `clip_<start>-<end>.mp4` filenames + sizes/mtimes — label them reconstructed and never invent lost scores/hooks. Also verify the vault Clips folder still holds the artifact before reporting a past demo as complete: it was found emptied hours after a successful run (folder mtime tells you when).
- **A chat brief is auto-routed the moment it arrives — check for a duplicate workstream before you start.** The intent watchdog queues the latest user message, and the dashboard chat path can queue a second copy, so a specialist worker may already be writing into the requested folder. Grep `tasks.payload` for a distinctive phrase from the brief and list the target directory before creating anything; adopt the live workstream, or take ownership only once its tasks are terminal. WHY: two agents writing one folder produces hybrid output, and you will overwrite work you did not know existed.
- **A failed or crashed stage can still hold real deliverables.** Inventory the target folder before re-running a stage — a worker that died after writing its artifact left a usable deliverable. Reuse it and record the stage failure honestly; never silently regenerate it, and never claim a stage never ran.
