# Local HTTP API driver

Pattern for talking to a local service that exposes a JSON API. The clips-studio Clips Kitty engine is the running example, but the pattern applies to any bot that drives a local app this way.

## Endpoints that matter (engine v2.1.0 — verified 2026-11-19)

- `POST /jobs` - hand the runner a task: `{"url": "<video link>"}`. THREE response shapes: `{"job_id": N}` (new); `{"already_queued": true, "queued_job_id": N}` (identical job pending/running); `{"already_processed": true, "video_id": X, "job_id": null}` (video finished before — reuse its old job record from `GET /jobs`, do NOT raise).
- `GET /jobs` - list jobs; each job has `id`, `status` (running/queued/failed/done), `video_id`, `error`. `GET /jobs/{id}` reads one.
- `GET /videos` - LIST of video records with `video_id`, `status`, `clip_count`, `outcome`. **`GET /videos/{id}` is 405 Method Not Allowed in v2.1.0 — that route is DELETE-only.** Find the record in the list instead (summerhouse has `get_video_record()` for this).
- `GET /videos/{id}/clips` - the artifact payload plus clips (works).
- `GET /openapi.json` - full route table; consult it when a call 405s instead of guessing.

## Status semantics

- `queued` - waiting for the worker. **Not done.**
- `running` - worker burning time; long jobs (11.6-hr streams) stay `running` for many hours.
- `failed` - abort and log `error`; do not retry the same job silently.
- `done` - finished. Only this (or `clip_count > 0`) means the work is complete.

## Driver loop

1. `POST /jobs` with the target URL.
2. `GET /jobs` until the job is `done` or `failed`.
3. `GET /videos/{id}` until `status=done` or `clip_count > 0`.
4. `GET /videos/{id}/clips` to fetch artifacts.
5. Save artifacts to disk; record the path in the task `result`; mark done.

## Dedup rule

A 2nd `POST /jobs` for the same video returns `already_queued` + `queued_job_id`. Reuse the ID; raising here duplicates work on the engine. Keep a small "know-your-job-id" cache keyed by URL.

## Non-blocking dispatch (submit vs finalize)

The engine worker is FIFO and single-process, so a dispatch that waits synchronously for clip generation blocks for hours behind a long job and times out. Split the executor:

- `--dispatch` (fast): `POST /jobs`, record `engine_job_id`, mark the task submitted/done, return immediately. Never wait for clips here.
- `finalize` (separate poll task): `GET /videos/{id}`; if `status=done` or `clip_count>0`, fetch + save artifacts and complete; otherwise set the task back to `pending` so the next cycle retries.

The orchestrator's dispatch must catch `subprocess.TimeoutExpired` (and generic exceptions), record the result, and keep looping - a raised timeout otherwise kills the whole daemon. Pass the claimed task id through (`--task-id`) so the executor completes the SAME queue row the orchestrator claimed instead of inserting a duplicate.

## Starting the engine standalone (packaged install)

The winget/Programs install is an Electron app; there is NO main.py. The engine CLI is the PyInstaller bundle `.../Programs/Clips Kitty/resources/backend/api.exe` (same subcommands: `serve --port 8765`).

- The desktop app normally starts the bundled Ollama itself on a PRIVATE port (11435) and wires the api to it. Standalone `api.exe serve` does NOT start Ollama; it reads `llm.ollama_host` from `%LOCALAPPDATA%/Clips Studio/settings.yaml` (default `http://localhost:11434`). Without Ollama there, every job fails instantly with connection-refused on 11434.
- Start it yourself (persistent background): `_internal/ollama/ollama.exe serve` with `OLLAMA_HOST=http://127.0.0.1:11434`, `OLLAMA_MODELS=<...>/Clips Studio/data/models` (gemma:7b lives there), plus app-parity env `OLLAMA_CONTEXT_LENGTH=65536 OLLAMA_NUM_PARALLEL=1 OLLAMA_KEEP_ALIVE=5m0s OLLAMA_FLASH_ATTENTION=false OLLAMA_VULKAN=true OLLAMA_NOPRUNE=true`. Verify `curl :11434/api/tags` lists the model before submitting.
- Engine state persists in `%LOCALAPPDATA%/Clips Studio/data/state.db` (jobs/videos/clips tables). A crashed engine leaves its job `status='running', interrupted=1`; a fresh serve RESUMES it. For a clean queue: back up state.db first, then `UPDATE jobs SET status='failed', interrupted=0, error='<honest note>'` for the running/queued rows, then start serve and verify `GET /jobs` shows nothing running/queued. Never delete the videos/clips rows — rendered artifacts stay referenced there.
- A short (≤3 min) video takes ~15-20 min end-to-end on an RTX 3060 (download + faster-whisper + gemma scoring + render). Run `summerhouse --full` as a background job with notify, or expect to outlive a 600 s foreground timeout; the engine job keeps running server-side even if the poller is killed.

## Wait-then-act on a long job (cron monitor)

To "wait until the engine frees up, then run a follow-up", schedule a cron job with a `monitor` script instead of polling in chat:
- The monitor prints a deterministic status string (e.g. the target job's `status`), no timestamps. Unchanged output = silent tick; changed output wakes the agent with a diff.
- Monitor/script files MUST live in `~/AppData/Local/hermes/scripts/` and be referenced by bare filename (absolute paths are rejected).
- The prompt must be self-contained with two cases: still-running -> respond a fixed no-op token; done/failed -> run the follow-up action. The first tick always runs as a baseline, so the no-op token is delivered once even while still running; later unchanged ticks stay silent. Tell the user that one baseline message is expected, not a malfunction.