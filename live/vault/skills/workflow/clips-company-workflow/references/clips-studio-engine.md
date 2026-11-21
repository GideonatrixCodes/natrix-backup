# Clips Studio engine (clips-studio-src) — run + troubleshoot

Eddy's cutter. API on 127.0.0.1:8765; source checkout at `C:/Users/Gideonatrix/clips-studio-src`.

## Run it
```
env CLIPS_STUDIO_DATA_DIR='C:/Users/Gideonatrix/AppData/Local/Clips Studio/data' \
  C:/Users/Gideonatrix/AppData/Local/Python/pythoncore-3.12-64/python main.py serve --port 8765 --host 127.0.0.1
```
- **Native path only.** `CLIPS_STUDIO_DATA_DIR` is read by native Python, which does NOT translate MSYS `/c/...`; it resolves a bogus `C:\c\Users\...` tree and the engine silently uses a fresh empty DB. Always pass `C:/Users/...`.
- `serve` starts FastAPI plus the single Worker thread that drains the queue — there is no separate daemon to start for HTTP-submitted jobs.
- **It is supervised**: `clips-company/watchdog_clipskitty.py` + `Startup/ClipsKitty.vbs` (recipe below). Before diagnosing a crash, check for a listener (`netstat -ano | grep LISTENING | grep :8765`) and read `clips-company/logs/clipskitty.log` — a silent death is usually the watchdog's backoff, not a code fault.
- `GET /health`, `GET /jobs`, `GET /videos` (list). `GET /jobs/{id}` returns one job record including its `error` string — the fastest failure triage. `GET /videos/{id}` is DELETE-only -> 405; read a record from the list instead.
- **There is NO web UI.** `/`, `/index.html`, `/app.html`, `/ui`, `/dashboard` all -> 404; the server is a headless FastAPI engine. Do not iframe `:8765/` into a dashboard window (it renders a 404 page) — build the panel from `/jobs` (id/status/video_id/title/created_at/log_path) and `/videos/{video_id}/clips`, served through the dashboard's same-origin proxy `GET /ck?path=<engine path>`. That proxy is loopback-only and GET-only, and its path check is a CHARACTER FILTER (`^[A-Za-z0-9_\-/\.]+$`), not an allowlist — `..` passes it, so never describe it as one. The dashboard's `clips` window is exactly this panel; treat it as a honest status surface (it reads 0 clips while the pipeline renders nothing), not a clip browser.
- Queue cap 5: a 6th `POST /jobs` returns 409 "the queue is full". Drain or delete one first.

## Supervise it (watchdog)
`clips-company/watchdog_clipskitty.py`, launched hidden at logon by `Startup/ClipsKitty.vbs` (same shape as `JarvisNetwork.vbs`). Health-polls `GET /health`, relaunches the engine when it is down, appends to `clips-company/logs/clipskitty.log`.

- **Pin the data dir twice.** Launch with `--config clips-company/config/clipskitty-serve.yaml` AND set `CLIPS_STUDIO_DATA_DIR` to the native library. The config copy is stable — never point `--config` at a profile scratch path, those get pruned. Do not fall back to the checkout's `config/settings.yaml`: it says `gemma:7b` while the box actually runs `qwen:latest`, so the default config silently changes the model.
- **REFUSE to start without the real library.** Abort if `<data_dir>/state.db` is missing. Without that guard a launch against the empty checkout store comes up green — `/health` 200, every route answering, 0 videos — indistinguishable from healthy except by content.
- **Lock a dedicated port, not the serving port.** Hold a loopback lock (8793) for the process lifetime and exit if it is taken. On Windows `SO_REUSEADDR` lets two instances bind the same serving port, so "the port is in use" is NOT a duplicate guard — and duplicate instances are invisible until you count processes.
- **Back off on a young death.** If a start dies inside ~90 s, wait minutes before retrying: the engine resumes interrupted jobs on start and can die on the same dead-LLM path, so a plain restart loop just hot-spins.
- **Log BEFORE you spawn.** The child inherits the log handle you pass as its stdout, and a line written after `Popen` can be overwritten by the child's first flush — a supervisor silently loses its own `start:` line (reproduced twice; a retry loop does NOT fix it). Write the decision line first, then spawn, so the log reads `watchdog up` → `start: engine launching (data_dir=…)` → child output. Applies to ANY watchdog that shares its log file with the child.
- **Verify by content, not status.** After a restart require `/health` 200 AND `GET /videos` returning the real count (7, not 0), plus the ordered log lines, plus exactly ONE watchdog alive after launching the `.vbs` by hand (the second must exit on the lock).

## Job control
- Submit: `POST /jobs {"url":...,"force":true}` -> `{job_id}` (`force` re-runs a video already marked done).
- Retry: `POST /jobs/{id}/retry` — failed/cancelled only. A "done" job with 0 clips is NOT retryable; force a fresh job instead.
- Cancel in-flight: `POST /cancel {"video_id":...}` (cooperative — stops at the next stage boundary).
- Pause/resume the whole queue: `POST /queue/pause` -> `{"paused":true}`. The Worker stops claiming new jobs, but an in-flight job keeps running until you also `POST /cancel` it. Resume with the same call (or the matching unpause route) once the box has headroom.
- Delete a queued job: `DELETE /jobs/{id}`. Reorder: `POST /jobs/{id}/move {"to":"top"|"bottom"}`.
- Dedup: a repeat URL returns `already_queued`/`already_processed` carrying the existing id — reuse it, never raise a duplicate.

## Load relief (user reports a pegged CPU)
When the user says the box is at 100% and asks you to back off a job, do all three, in order:
1. `POST /queue/pause` -> `{"paused":true}`.
2. `POST /cancel {"video_id":<the in-flight VOD>}` — pause alone leaves the current job grinding.
3. Re-read `GET /jobs` to confirm the job is no longer `running`.
Then report honestly which process is actually on top. **`Get-Process CPU` is CUMULATIVE** (CPU-seconds since start), so its top-10 names long-lived services, not the current eater. Sample live usage instead:
```
powershell.exe -NoProfile -Command "$a=Get-CimInstance Win32_PerfFormattedData_PerfProc_Process; Start-Sleep 6; Get-CimInstance Win32_PerfFormattedData_PerfProc_Process | Where-Object {$_.PercentProcessorTime -gt 3} | Sort-Object PercentProcessorTime -Descending | Select-Object -First 10 Name,IDProcess,PercentProcessorTime | Format-Table -AutoSize"
```
The clips engine is often NOT the top consumer — on this box the load is usually Hermes Agent, `jarvis-network/server.py`, OmniVoice TTS, or a local LLM runner (`qwen36.exe`). Say so rather than implying our job was the cause; offer to trim a specific service instead of killing things unilaterally. Note a restart also marks every interrupted video `failed` (`recover_stuck_videos()`), so the queue comes back empty — expected, not a new fault.

## Where clips land
- Registry: `clips` table in `<data_dir>/state.db`, read via `GET /videos/{id}/clips`.
- Files: `<data_dir>/clips/<Channel>/<Title> [video_id]>/` — the `.mp4` clips plus their `.ass` captions.
- `<data_dir>/downloads` is a junction to the vault `Clips/full vods`.

## API surface (map it, don't guess it)
- `GET /openapi.json` is the authoritative route map: ~193 KB, 221 paths, `securitySchemes: {}` — **no auth**; the loopback bind is the only gate, so anything that can reach :8765 drives the whole engine.
- Routes the bots use: `POST /jobs` (`{url, force, longform, ...options}`) -> `{job_id}` | `{already_queued, queued_job_id}` | `{already_processed}`; `GET /jobs` (position/video_id/title/interrupted/attempts/started_at/finished_at/log_path), `GET /jobs/{id}`, `GET /queue` -> `{processing, queued, completed}`.
- `core/queue.py`: `MAX_ACTIVE = 5`, `capacity()`, `duplicate_of(db, video_id)`, `is_paused()`. `server/jobs.py`: one claim loop; on start it runs `recover_interrupted_jobs()` (running -> queued) and `recover_stuck_videos()` (downloaded/transcribed/analyzed -> failed).
- Two mechanisms, one queue: the API Worker drains the `jobs` table for HTTP-submitted work; `core/scheduler.py` is a separate daemon (RSS poll -> insert queued, `_process_queue()`, `_schedule_clips()` by score up to `upload.daily_limit`).

## Read the engine's own DB (richer than /jobs)
- Live DB is `<data_dir>/state.db` (SQLite, WAL). `<data_dir>/clipskitty.db` is a 0-byte leftover — not the engine's DB.
- `jobs` columns: id, type (`process|render`), payload (JSON), status (`queued|running|done|failed|cancelled`), error, created_at, updated_at, position, video_id, title, interrupted, started_at, finished_at, attempts, log_path. `videos` carries the lifecycle status; `clips` is the registry.
- Read-only probe (WAL: connect normally, never copy just the .db file):
  `python -c "import sqlite3;c=sqlite3.connect(r'<data_dir>/state.db');print(c.execute('select status,count(*) from videos group by status').fetchall(), c.execute('select count(*) from clips').fetchone())"`

## Pitfalls
- **Queue drained != pipeline healthy.** `/queue` can read `{processing:[],queued:[]}` while videos sit at `transcribed` and the `clips` table has 0 rows — jobs report done/failed but nothing ever renders, so the crew has zero clips. Before blaming the queue, read `videos` status counts + `clips` count from `state.db`. Read them BEFORE a restart: the Worker's `recover_stuck_videos()` flips downloaded/transcribed/analyzed videos to `failed` on startup, so a restart "cleans" the stuck state by failing it.
- **A bare `main.py serve` from the checkout silently uses the REPO's own `data/state.db`, not the native library.** `/health` still returns 200 and every route answers, but `videos`/`jobs` are empty — a healthy-looking engine on the wrong database. `core/paths.py:resolve_data_dir()` resolves a relative `data_dir` to `_REPO_ROOT/data` in a checkout and to `%LOCALAPPDATA%\Clips Studio\data` only when the build is frozen, so the data dir depends on HOW it was launched, not on where the code lives. Always set `CLIPS_STUDIO_DATA_DIR` (or pass `--config` whose `data_dir` is absolute) AND corroborate with `select count(*) from videos` on the live DB before believing a start succeeded — the status code cannot tell the two stores apart.
- **Job `done` with 0 clips means the render never ran — not a fetch bug.** Check the engine log / `<data_dir>/logs/job_N.log` for `Render failed for ...`. Signature: clip folders hold only `.ass`, the `clips` table has 0 rows, `/videos/{id}/clips` returns `[]`.
- **ffmpeg 9.0.2 removed `-vsync`.** The engine's cutter passed `-vsync cfr`, so every cut died with `Unrecognized option 'vsync'` / `Error splitting the argument list: Option not found` and no `.mp4` was ever written. Use `-fps_mode cfr` (cutter) and `-fps_mode passthrough` (frame sampling). Grep the repo for `-vsync` after any engine/ffmpeg upgrade.
- **Ollama must be listening on 11434 AND actually hold the model.** Two distinct failures with the same "job failed" symptom:
  - *Server down*: `curl 127.0.0.1:11434/api/tags` is empty/refused; jobs die with `Connection aborted` / `RemoteDisconnected` / `WinError 10061`. Fix: `ollama.exe serve` (headless) or start the Clips Kitty app, then retry the jobs.
  - *Server up, models gone*: `/api/tags` returns `{"models":[]}` while the serve log says `failed to describe model ... blob ... cannot find the file specified`. The store's `models/blobs/` is empty and only `manifests/` survives. Fix: `ollama.exe pull <model>` (engine model is `qwen:latest` per the user settings) — a full re-download, then retry.
  - *Server up, wrong model installed*: `/api/tags` is NON-empty but lacks the model in the engine's active config (e.g. only `qwen:latest` present while a source checkout runs on repo `gemma:7b`). Jobs fail with `500 Server Error: Internal Server Error for url: http://localhost:11434/api/generate`. Triage: read the exact error from `GET /jobs/{id}` on 8765, compare the configured model against `/api/tags`, then either `ollama pull` the configured model or relaunch with `--config` pointing at settings whose model IS installed. Missing-blob warnings in `logs/ollama_serve.log` name which models lost their blobs.
  - *Server up, model installed, but llama-server keeps dying (GPU VRAM exhausted)*: `/api/tags` is 200 and the model IS present, yet `POST /api/generate` returns `{"error":"llama-server process has terminated: exit status 1"}` and jobs fail in ~45 s with the same 500. Check `nvidia-smi` memory FIRST: `memory.free` in the low hundreds of MiB on a shared GPU means the model cannot stay resident, and the same pressure shows up downstream as ffmpeg "GPU encoder refused this clip - retrying on the CPU". Per-process GPU memory reads N/A on WDDM, so enumerate the holders from the `nvidia-smi` process list plus `Get-CimInstance Win32_Process` command lines (other `ollama.exe serve` instances, local LLM servers, DUPLICATE TTS servers, browsers). Fix = free VRAM or point `ollama_host` at a secondary; never kill the user's services unilaterally.
- **LLM retry contract** (`llm/ollama_backend.py`): `_TRIES = 3`, `_PAUSE = 2.0 s`, request `timeout=600`. `_answer()` retries 5xx 3x with backoff and drops JSON mode on the retry, then `raise_for_status()` kills the job; 4xx is terminal (404 -> `missing_model`). Single host, no circuit breaker, no degraded mode - so a dead local LLM means 0 clips, and `_generate_with_retry()` (highlights) retries only on PARSE failure, not transport errors. Distinct LLM call sites: **9 in `analysis/`** (metadata x2, highlights x2, intent x1, fusion x1, clip_edit x1, game_vision x2 via `llm.look`), ~16 across the whole src. Count DISTINCT call sites, never `grep -c` pattern matches - the pattern form over-counts helpers, schemas and definitions and has already put a wrong tally into a report once.
- Full surface map + pipeline deep-dive (4 stages with their status flips, analysis package LOC, editing surface): `clips-company/docs/clips-kitty-engine-map.md`.
  - The installed Clips Kitty app keeps its OWN store at `<data_dir>/models` (e.g. `qwen2.5:14b-8k`), separate from `~/.ollama`; never assume the two hold the same models.
- **Editing engine code requires an engine restart.** The Worker thread imports the pipeline modules once at startup, so a patch to `video/cutter.py` / `video/encoding.py` has no effect on the running process — the in-flight job keeps the old code. Restart `main.py serve` before concluding a fix didn't work.
- **Enumerating/killing stray background python:** `ps -ef` output is unreliable here (grep reports "Binary file (standard input) matches" and hides rows). Use PowerShell: `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*<script>*' } | Select ProcessId,Name`. Kill with `taskkill /F /T /PID <pid>` — single slashes; `//F` is passed through verbatim and rejected as an invalid option.
- **Run exactly ONE finalizer.** `bots/eddy.py --dispatch '{"job_id":...}'` finalizes a done job (fetch clips -> artifact JSON in vault Clips -> stash VOD -> add didi `post_job`). Two concurrent finalizers each pass `has_post_job` and write duplicate `post_job` rows. Persist finalized job ids to a file so a restart never re-finalizes.
- Artifact JSON name: `{platform}_{title[:18]}.json` under `company.clips_dir`.
- VOD gate: the `--dispatch` submit path refuses a new download while `max_active_vods` (default 2) VODs still await Didi's posts.

## Model selection (source checkout)
- `main.py` reads `CONFIG_PATH`, which for a NON-frozen checkout is the REPO `config/settings.yaml` (default `model: gemma:7b`). The per-user `Clips Studio/settings.yaml` the app writes (e.g. `model: qwen:latest`) is only consulted by an INSTALLED build. So a source engine can be configured for a model that isn't installed, and the job stalls at `[3/4] Multimodal analysis` with no LLM calls and no error.
- Diagnose before blaming Ollama: compare `load_config(CONFIG_PATH)["llm"]["backend"]` with `load_config(<user settings>)["llm"]["backend"]`, then `GET /api/tags`.
- Fix without editing the repo: `python main.py --config 'C:/Users/Gideonatrix/AppData/Local/Clips Studio/settings.yaml' serve --port 8765 --host 127.0.0.1` — `--config` is a TOP-LEVEL flag, so it goes BEFORE the `serve` subcommand. Confirm on the live process command line.

## Auto-finalize watcher
- `logs/finalize_watch.py` polls `GET /jobs` and, for each `done` job, runs `bots/eddy.py --dispatch` with `{job_id, video_id, title, platform, url, research, campaign}`. It marks a job done only when the child prints `finalized`, and persists ids to `logs/finalized.txt` so a restart never double-finalizes.
- Per-reel title/research/campaign comes from `logs/finalize_map.json` (static), which doubles as the URL de-dup seed when `company.db:tasks` is empty. Keep its `campaign` in Edd's dict shape `{streamer,name,url,model,tags}`; multi-creator compilations are `null`.
- `has_post_job` is a `LIKE` against `company.db:tasks`; with that table at 0 rows it always returns false, so duplicate `post_job`s are guaranteed. `finalized.txt` is the durable guard — the task table is not.
