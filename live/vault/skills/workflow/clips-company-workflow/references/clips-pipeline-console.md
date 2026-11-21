# Clips pipeline console — intake, live monitoring, review & upload

Surfaces (all on :8768): the **native Hermes Clips tab** (`showView('clips')` → `loadClips()` into `#ck-host`) embeds the REAL studio build served by the hub at `/studio/index.html` — a copy of the Electron app's `ui/out/renderer/`; re-copy after every studio rebuild and re-inject the narrow-pane `@media` scroll guard into that copy's `index.html`. `app.html?dock=clips` is the same-origin review/upload dock proxied to the engine. The Hermes sidebar plugin (`desktop-plugins/jarvis-os/plugin.js`) registers ONE route `/dashboard` embedding full `app.html`; the old `/office` and `/clips` sidebar routes, all status-bar chips, and the whole `clips-dashboard-button` plugin were removed per user request.

## Embedded studio layout (dashboard tab)
The studio is a desktop-width Tailwind app; in a pane it needs room. Clicking the tab engages focus mode (hides the dashboard's left rail: `body.focus-clips .side{display:none}`, toggled from `showView` so it resets on switch), and the `@media (max-width:640px)` guard in the served `studio/index.html` lets the videos table scroll horizontally instead of overflowing. Diagnose with measurements, not vibes: `iframe.contentDocument.documentElement.scrollWidth - clientWidth` at >=2 viewport widths (`Emulation.setDeviceMetricsOverride`); 0 at both ends = sound. Detail: `reverse-engineer-and-port` `references/dashboard-embed-electron.md`.

## Manual intake (where the user loads videos)
- **Link**: `POST /jobs` `{"url": ...}` → downloads + processes.
- **Local file**: `POST /videos/local` `{"path": "C:/…/file.mp4", "title": ""}` —
  a full Windows path, because the engine reads the file locally; there is
  deliberately no upload widget (nothing leaves the PC).
- Both MUST go through the dashboard's same-origin POST proxy
  `POST /ckx?path=<engine path>` with a JSON body (forwards method + body,
  passes the engine's status/body through). Reads stay on `GET /ck?path=...`
  (GET-only by design). Direct browser fetch to :8765 from the :8768 origin
  also works (the engine's CORS allowlist includes the hubs), but keep the
  console on the same-origin proxies.
- Engine validation comes back verbatim (e.g. 400 "not a video file this app
  can open") — surface it, don't swallow it.

## Watching everything happen (user requirement: see it all live)
- **ACTIVITY panel**: `GET /jobs` every ~8 s — status badge (queued/processing/
  done/failed), id, video id/url, error snippet, updated_at; "N active · M total".
- **Per-job log**: click a row → `GET /jobs/{id}/log`, show the TAIL (~60 lines,
  scroll to bottom). This is where download steps (`[1/4] Downloading…`),
  transcription, analysis and render actually appear.
- **Retry**: `POST /jobs/{id}/retry` next to the log for failed rows.
- Refresh the clips list on the same tick; keep auto-upload on its own slower
  interval (25 s) driven by the persisted per-clip flags.

## Live progress bars (the user wants to SEE download/edit happen)
- The engine broadcasts RAW stage events over `ws://127.0.0.1:8765/ws`
  (`{"type":"progress","job_id",stage,current,total|clip,fraction?}`).
  WebSockets don't need CORS, so the page may connect directly to :8765.
- The socket payload is NOT folded — the server folds for its own snapshot,
  the client must fold too. Mirror `server/jobs.py` `_STAGES` weights exactly
  (download 0/0.15, transcribe .15/.25, signals .40/.05, analyze .45/.20,
  ranking .65/.05, reactions .70/.08, render .78/.22): fraction =
  base + weight * within, where within = `(current-1)/total` (or
  `(clip-1)/total` for render, whose label becomes `Rendering clip k/n`);
  default 0.5 when the event carries no counts. CLAMP the stored fraction
  against the previous value per job — never move backwards.
- Bar visuals: thin track per job row, colour by status (cyan running, green
  done, red failed), plus the stage label + percent under the row.

## Queue semantics (why nothing moves)
- The engine queue is PAUSED BY DEFAULT — staged videos wait for a human
  Start; nothing auto-runs. Ground truth is the `app_state` row
  `queue_paused` in `<data dir>/state.db` (`'1'` = paused); don't infer it
  from a remembered button label. Expose TWO EXPLICIT controls
  (`POST /queue/resume` wakes the worker immediately, `POST /queue/pause`),
  never a stateful start/pause toggle: a toggle's inferred state desyncs
  from the engine's real flag the moment a job fails mid-run.
- `queued` jobs are claimed in POSITION order once resumed; a queued job is
  NOT retriable (`POST /jobs/{id}/retry` only accepts failed/cancelled) —
  resume the queue instead. To RE-RUN an already-`done` video, enqueue its
  URL again with `"force": true` (the plain dedup guard blocks it otherwise).
- Engine code/config changes need a restart: kill the :8765 PID; the watchdog
  revives it in ~15–30 s (health reads empty until then — wait, don't relaunch
  manually, the lock port prevents duplicates).

## Review & upload loop
- Watch BEFORE upload: modal `<video controls autoplay>` on
  `GET /ck?path=media/{clip_id}`. `/media/preview/{id}` is the WRONG path (404);
  confirm a player src with a byte-range probe (`curl -r 0-99 …/media/{id}` → 206)
  before blaming the player.
- Upload: `POST /clips/{clip_id}/publish` `{"title": ...}`; per-clip `auto`
  checkbox persisted in `localStorage['ckauto.v1']`; the slow interval uploads
  flagged clips once each (in-memory uploaded set).
- Empty-state honesty: with zero rendered clips the dock SAYS so; never show
  placeholder rows.
- Clip titles/hooks are often generic duplicates ("High-energy moment" for every
  candidate), so cards need their identity from the RENDERED FILE NAME
  (`clip_<start>-<end>.mp4` → mm:ss range) plus score + source video; title alone
  makes distinct clips look identical and reads as broken.

## Diagnosis order when nothing renders
1. Is the queue merely PAUSED? Read `queue_paused` in `state.db`, or just try
   `POST /queue/resume` — "nothing happening" is usually this, not a fault.
2. `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:11434/` — a dead
   Clips-Kitty Ollama makes EVERY job fail with `500 … /api/generate`.
   Recovery: `OLLAMA_HOST=127.0.0.1:11434 "<LOCALAPPDATA>/Programs/Ollama/ollama.exe" serve`
   (background), then confirm `/api/tags` lists `qwen:latest`. If the server
   answers but every generate dies with `llama-server process has terminated`,
   the install lost its BACKENDS (`no backends are loaded`) — repair with a
   silent reinstall of the official OllamaSetup.exe; models in `~/.ollama`
   survive. It has no supervisor — offer to add one; do NOT merge it with
   NatrixForge (11435).
3. Job finished but 0 clips? Read the job log tail FIRST: "No clips: N
   candidate(s) considered, best scored X against a threshold of Y" means the
   quality gate `clips.min_score` in `config/clipskitty-serve.yaml` filtered
   everything — lower it (backup the yaml) and re-run with `force:true`.
   Only if the log shows `Render failed for` is it a render fault.
4. Engine `GET /health` and `/jobs` — statuses and `error` fields are ground
   truth; never narrate queue state from memory or from a prior screenshot.
5. Open the failing job's log tail — the `requests` traceback names the exact
   dead dependency.

## Pitfalls
- Jobs are FIFO/single-process; a `queued` job sitting for hours is normal
  while the queue is PAUSED — resume it rather than diagnosing a stall. Only
  `done` or `clip_count>0` means finished.
- `POST /jobs` dedups identical URLs (`already_queued` + `queued_job_id`) —
  reuse the id instead of treating it as an error.
- The 8 s status tick must not clobber an open log pane or re-render inputs
  mid-typing; refresh lists, not focused form fields.
- Verifying these pages headlessly: drive the DOM directly
  (`ckrJobs()`, `ckrLog(id)` from the console) and assert on returned text;
  the hidden harness tab pauses rAF, which does not affect fetch-driven UIs.
