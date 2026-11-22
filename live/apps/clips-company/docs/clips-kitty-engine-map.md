# Clips Kitty engine — surface map (RE notes)

Source of truth: `C:/Users/GideoNatrix/clips-studio-src` (AGPL, cloned) + the
live engine on `127.0.0.1:8765` (verified 2026-11-21). Compiled by @dexter.

**RE status: COMPLETE (2026-11-21).** §§1–6 = HTTP surface, state machine,
stall diagnosis, LLM resilience, pipeline, diff. §§7–9 (this pass) = the
post-render **editing surface**, the **render contracts**, and the
**plugin/API-stability** layer — the "better editing features" gap, mapped
handler-by-handler with file:line citations and corroborated against the live
OpenAPI + read-only DB. Remaining work is BUILD, not RE: port the §7/§8
contracts into our own engine. First two modules already landed and
re-verified this pass: `engine/llm_resilient.py` (8/8) +
`engine/highlight_stage.py` (6/6), run fresh on this box.

## 1. HTTP surface
- FastAPI app (`server/api.py`, 3,467 lines). **Live `GET /openapi.json` → 200,
  193,577 B, 221 paths.** `securitySchemes: {}` → **no auth**; trust = loopback
  bind + LAN isolation. Anything that can reach :8765 can drive the whole engine.
- Route groups (counts from the live schema): `/clips/{id}/*` (edit, captions,
  panels, people, posts, words, glossary, translations, thumbnail, render,
  preview, publish, export, tighten, ai-edit), `/jobs*` (+batch, move, retry,
  log), `/videos*` (+local), `/queue` (+clear/pause/resume), `/publish/*`,
  `/uploadpost/*`, `/woopsocial/*`, `/youtube/*`, `/campaigns/*`,
  `/automation/*`, `/stream-workflows/*`, `/creators/*`, `/branding/*`,
  `/connected-accounts/*`, `/discord/*`, `/plugins/*`, `/models/*`, `/ai/*`,
  `/sources/*`, `/settings`, `/storage*`, `/system/stats`, `/health(+preflight)`.
- Job routes (the ones our bots use):
  - `POST /jobs` body `{url, force, longform, ...process options}` → `{job_id}`
    or `{job_id:null, already_queued:true, video_id, queued_job_id}` (dedup) or
    `{already_processed:true}` (shorts already made for that video, unless force).
  - `GET /jobs` → list with `position, video_id, title, interrupted, attempts,
    started_at, finished_at, log_path, display_title, channel, source_seconds,
    video_status, settings`. `GET /jobs/{id}`, `PATCH`, `DELETE`, `/move`,
    `/retry`, `/log`.
  - `GET /queue` → `{processing:[], queued:[], completed:[...]}`.
  - `GET /videos`, `GET /videos/{id}/clips`, `DELETE /videos/{id}`.
- Queue policy (`core/queue.py`): `MAX_ACTIVE = 5`; `capacity()` = MAX_ACTIVE −
  active; full → HTTP 409. `duplicate_of(db, video_id)` dedups by video id.
  `is_paused()` gates claiming new jobs (running job is left alone).

## 2. Job state machine + persistence
- DB: **`AppData/Local/Clips Studio/data/state.db`** (SQLite, WAL — the live
  `clipskitty.db` next to it is 0 B / unused). 25 tables.
- `jobs` columns (live `PRAGMA table_info`): id, type(`process|render`), payload
  (JSON), status(`queued|running|done|failed|cancelled`), error, created_at,
  updated_at, position, video_id, title, interrupted, started_at, finished_at,
  attempts, log_path. One log file per job: `data/logs/job_<id>.log`.
- Worker (`server/jobs.py`): single claim loop → `db.recover_interrupted_jobs()`
  on start (running→queued), `recover_stuck_videos()` (downloaded/transcribed/
  analyzed → failed), then `claim_next_job()` (oldest queued), status running →
  pipeline → done/failed; progress events fanned out over a websocket broadcaster.
- Video lifecycle (`core/state.py:536`): `queued → downloaded → transcribed →
  analyzed → done | failed`. Clip lifecycle: `rendered → queued → scheduled →
  uploaded | failed`.
- Separate daemon (`core/scheduler.py`): RSS poll → insert new videos as queued;
  `_process_queue()` picks queued/downloaded/transcribed/analyzed and calls
  `process_video`; `_schedule_clips()` promotes by score up to `daily_limit`.
- Cancel: `/cancel` sets a sticky per-video flag; job ends `cancelled`
  ("Cancelled by user").

### 2.1 Config & data-dir traps (hit for real on this box 2026-11-21)
- **Two databases exist.** `core/paths.py:resolve_data_dir()` resolves a relative
  `data_dir` to **`_REPO_ROOT/data` in a checkout** but to
  **`%LOCALAPPDATA%\Clips Studio/data` when frozen**. Measured:
  `clips-studio-src/data/state.db` = **0 jobs / 0 videos** (empty), while
  `AppData/Local/Clips Studio/data/state.db` = the real library. Booting from
  the checkout with the default config comes up **green and healthy against the
  empty DB** — the real library looks untouched and the desk panel reads 0 videos.
- `main.py:116` honours **`CLIPS_STUDIO_DATA_DIR`** (absolute path wins). This is
  the supported way to pin the library.
- **Model mismatch:** checkout `config/settings.yaml:5` ships
  `model: gemma:7b`; the engine actually runs **`qwen:latest`** (user config
  `AppData/Local/Clips Studio/settings.yaml:5` and
  `clips-company/config/clipskitty-serve.yaml:5`). A supervisor pointed at the
  checkout default silently switches models.
- **Guard:** `clips-company/watchdog_clipskitty.py` pins the env var to the
  absolute library **and refuses to start** if `<data_dir>\state.db` is missing.
- **Restart is not free:** `recover_interrupted_jobs()` (running→queued) plus
  `recover_stuck_videos()` (downloaded/transcribed/analyzed→**failed**) run at
  startup. Observed: a restart requeued the interrupted jobs, the worker resumed
  them, they hit the LLM 500, and **5 videos went `transcribed` → `failed`** in one
  pass (all stamped the same minute). A supervisor must expect this, not just
  celebrate the health check.

## 3. Live diagnostic (2026-11-21, real reads)
- `/queue`: `processing []`, `queued []` → **the queue is drained**.
- `state.db`: **10 jobs** (count corrected against hermes: 15 cancelled,
  17–20 done, **21–25 failed** — the earlier "26" was an inference from the max
  id, not a count); 7 videos, **5 stuck at `transcribed`**, 2 failed,
  **clips table = 0 rows**.
- `GET /videos/7mjhCbFi9Wk` (Kai Cenat, 7,544.7 s): `status transcribed`,
  `clip_count 0`, updated 23:53. `GET /videos/R45Sqqv7kRw/clips` → `[]`.

### Root cause of the stall (traced 2026-11-21)
- Re-drove the shortest stuck video (`bRMUl0RmhKY`, 122 s) → `POST /jobs` →
  job 26 running → **failed in 45 s**, same `500 ... /api/generate`.
- Per-job logs confirm the two stages (hermes's citations verified verbatim):
  `job_20.log` "GPU encoder refused this clip — retrying on the CPU" ×11 +
  "creator learning failed: ... port 11434 ... refused" + **"Done in 18.2 min
  (0 clips)"**; `job_21.log` traceback → `highlights.py:459
  _generate_with_retry` → `ollama_backend.py:135 raise_for_status()` → 500.
- Direct probe: `POST 11434/api/generate` → `{"error":"llama-server process has
  terminated: exit status 1"}` (while `/api/tags` is 200). Engine settings:
  `ollama_host: http://localhost:11434`, `model: qwen:latest`, `num_ctx: 8192`.
- **GPU VRAM is exhausted: 12,288 MiB total, 11,617 used, 492 free.** The
  engine's Ollama cannot keep llama-server resident → every highlights call 500s
  → jobs die at analysis → 0 clips. The GPU-encoder refusals in job_20 are the
  same VRAM pressure on the render side.
- Processes on the GPU (nvidia-smi, per-process memory is N/A on WDDM):
  `D:\colibri\qwen36.exe 8` (PID 21096), **two** OmniVoice TTS servers
  (`omnivoice_server.py`, PIDs 9120 + 9444 — a duplicate), Clips Kitty's Ollama
  (21596, :11434), NatrixForge's Ollama (776, :11435), jarvis-network
  server.py (13320), Hermes Agent, Brave/Edge. Fixing the stall means freeing
  VRAM (or pointing the engine at another Ollama) — a user decision, not a
  silent kill.
- Durable fix for our own engine: the highlights/analysis stage needs a
  retry/fallback path (alternate Ollama host, or a non-LLM highlight fallback)
  instead of dying on the first 500.
- So: jobs "complete" but the pipeline never reaches clip rendering — the
  crew's clipping pipeline currently has **zero clips to work with**. Root cause
  of the transcribed-stall is the next trace (pipeline stage logs).

### Re-verification (2026-11-21, editing-surface pass — fresh reads)
- `GET /openapi.json` → **200, 193,577 B, 221 paths**, `securitySchemes: {}`
  (unchanged). **22 distinct `/clips/{clip_id}*` paths** in the live schema —
  the full editing surface is enumerated in §7.
- Read-only `state.db`: **clips = 0 rows**, and `data/clips/` holds **0 mp4
  files** — only 7 empty per-channel dirs (Kai Cenat Live, GTA 6 Fails & Clips,
  …). "Zero clips" is true in BOTH the DB and on disk; the editing endpoints
  therefore cannot be exercised live yet — §7/§8 are static RE, flagged.
- Live `PRAGMA table_info(clips)` = 16 columns: the base 10 (`core/state.py:50`)
  + migrated `title, description, hashtags, scores, render_opts, exported_at`
  (`state.py:558`). **`render_opts` (JSON blob) is the single source of truth
  for every edit** — see §7.
- 25 tables + `sqlite_sequence`; `creators` = **13 rows** with a persisted
  `gaming_layout` column (per-creator layout memory is real, §7.6).
  `clip_translations`, `creator_terms`, `clip_feedback` tables present.
- `data/transcripts` = 7 files, `data/downloads` = 7, `data/previews` = 0,
  `data/thumbnails` dir does not exist yet (created on first thumbnail pick).

## 6. LLM resilience map (why the analysis stage dies)
- LLM call sites (static, distinct — corrected against hermes): **9 in
  `analysis/`** = `metadata` ×2, `highlights` ×2, `intent` ×1, `fusion` ×1,
  `clip_edit` ×1, `game_vision` ×2 (`llm.look`); **~16 across the whole src**
  (creator, multilingual, server, sports). (An earlier "17 in 5 modules" came
  from a `grep -c` pattern count, not distinct sites — superseded.) Schemas are
  strict JSON (`CLIPS_SCHEMA` requires `start,end,score,engagement,trending,
  hook,reason`; `WINDOWS_SCHEMA` drops `trending` for the signal-window prompt).
- `llm/ollama_backend.py`: `_TRIES = 3`, `_PAUSE = 2.0 s`, request `timeout=600`.
  `_answer()` retries 5xx 3× with backoff and drops JSON mode on retry, then
  `raise_for_status()` → **the job dies**. `_generate_with_retry()`
  (highlights.py:459) retries only on *parse* failure, not transport errors.
  4xx is terminal (404 → `missing_model`). So: bounded retry, **no alternate
  host, no circuit breaker, no degraded mode** — a dead local LLM means 0 clips.
- Observed: `{"error":"llama-server process has terminated: exit status 1"}` →
  3 fast failures → job failed in 45 s (job 26).
- **Our engine's design deltas** (the "better" part): multi-host failover
  (primary/secondary Ollama), a circuit breaker so a dead LLM fails in seconds
  instead of burning the queue, a deterministic fallback scorer (audio energy +
  transcript keyword/entertainment scoring) that still yields clips when the LLM
  is down, and per-stage degradation instead of whole-job death.
- **Landed**: `clips-company/engine/llm_resilient.py` — `ResilientLLM`
  (per-host failover, `Circuit` breaker with half-open probe, 4xx terminal, JSON
  mode dropped on retry), `parse_clips_json()` (tolerant), `fallback_score()`
  (deterministic hype-lexicon + energy). `tests/test_llm_resilient.py`: **8/8
  green** against in-process stub Ollamas.
- **Hardened after review** (hermes's two nits, both reproduced then fixed):
  `parse_clips_json` now walks *balanced* `{...}` chunks (quoted braces and
  escapes handled) and tries each until one parses — prose like
  `Here {is} ... {"clips": ...} and {more}` no longer mis-spans; regression
  tests cover stray prose braces, a quoted brace, and `{broken`. Negation now
  looks 3 words back but treats "no way" as an exclamation, not a negator (the
  first attempt false-negatived "no way he won" — caught by the stage test).
- **Landed**: `engine/highlight_stage.py` — `score_windows(windows, llm)` keeps
  Clips Kitty's candidate contract (`start,end,score,engagement,trending,hook,
  reason`), asks the LLM first (strict JSON), and on unavailable / refusal /
  garbage output degrades to the deterministic scorer; results are clamped to
  window bounds, deduped, ranked. It never raises. `tests/test_highlight_stage.py`
  **6/6 green** (LLM path used, dead LLM → fallback with reason, deterministic
  fallback, garbage → fallback, clamping + ranking, empty input).

## 5. Pipeline deep-dive (`core/pipeline.py`, 2,043 lines)
Four numbered stages, each flips the video status and emits a progress event:
1. **download** (`process_video:248`) — `_cached_or_download` (cache-aware yt-dlp),
   `convert_slow_source` → H.264, Vertical-Live/sport orientation checks,
   `upsert_video`, creator tagging (failure-safe) → status `downloaded` (:357).
2. **transcribe** (:455) — Whisper (GPU if available) → status `transcribed` (:486).
3. **analyze** (:489) — multimodal: transcript + audio + visual → status
   `analyzed` (:573), then `done` (:594) if nothing to render.
4. **render** (:611) — `_render_files` (:1430): cut + face-track + vertical crop,
   parallel workers (`parallel_renders`), GPU encode with CPU fallback →
   status `done` (:806). Pipeline header: `download -> transcribe -> analyze ->
   render (cut + track + vertical crop)`.
- The `transcribed` stall sits at the **stage-3 boundary**: `find_clips` →
  `analysis/fusion.py:167` → `analysis/highlights.py` (LLM) — the 500 kills it
  before any candidate survives.
- `analysis/` = 16 modules, **7,910 lines**: `fusion` 1,116 (candidate merge),
  `highlights` 780 (LLM highlight pass), `intent` 747, `voice_turns` 676,
  `hype` 495, `metadata` 324, `clip_edit` 215, `chat_moments` 207,
  `game_audio/game_text/game_vision/gaming` ~770 combined, `tighten` 134,
  `audio_features` 101, `visual_features` 149, `panns` 153.
- Post-render **editing surface** (the gap our engine must beat):
  `/clips/{id}/*` → captions, panels, people, words, glossary, translations,
  thumbnail choose/generate, `tighten`, `ai-edit`, creator-gaming-layout,
  `render` (rerender), `preview`, `export`, `publish`.
- Licence: AGPL — a derived engine stays AGPL; personal use only.

## 4. Diff vs clips-company
| | Clips Kitty engine | clips-company |
|---|---|---|
| truth | `state.db` jobs/videos/clips | `data/company.db` `tasks` (bot, kind, payload, status, result) |
| queue | FIFO claim, `position`, MAX_ACTIVE 5, retry/move/cancel/pause | crew dispatch via chief_of_staff; our bots wrap the engine over HTTP |
| dedup | by video_id (`duplicate_of`) + already_processed | AGENTS.md rule 2 (reuse `queued_job_id`) |
| concurrency | 1 claim loop (single process) | our assumption: FIFO/single-process |
| artifacts | `data/clips`, logs per job | vault `Clips/` dir via `company.clips_dir` |
- Divergence that matters: **two sources of truth** (engine job state vs crew
  task state) — the reason AGENTS.md rule 1 ("queued is NOT done") exists. Our
  bots never read `state.db`; they poll `/jobs` + `/videos/{id}/clips`.
- Reuse opportunities for our own engine: the job table shape (position,
  attempts, interrupted, per-job log), the dedup contract, the queue snapshot
  endpoint, and the editing surface + render contracts now fully mapped in
  **§7 and §8** — that is the "better editing features" gap in our current bot
  pipeline, with the exact data shapes to port.

## 7. Post-render editing surface (the gap — full handler map)
All routes verified present in the live OpenAPI (22 `/clips/*` paths). Line
numbers are `server/api.py` unless noted. **Design principle: every edit is
data, nothing is destructive.** Edits land in `clips.render_opts` (JSON) and
are re-applied fresh on every render; the source VOD is never touched.

### 7.1 The edit data contract (`render_opts`)
- Persisted per clip; read at `pipeline.py:1443-1445, 1538-1548`. Keys seen in
  code: `captions` (bool), `caption_style` (dict, §8.3), `caption_lines`
  (user-corrected text), `crop` (`track|center|letterbox|bias_left|bias_right`),
  `filter` (color preset), `adjust` (brightness/saturation/contrast),
  `edit` (EditList, §8.4), `whole`, `podcast`, `gaming` (layout dict; **null =
  explicitly off**, beats a job-level on — D33), `normalize_audio`,
  `watermark`, `speaker_edits`, `profile` (longform), `stop_by`, `sport_screen`,
  `sport_moment`.
- Manual edits are **non-destructive**: stored in `render_opts`, applied fresh
  on every render (`pipeline.py:1538-1544`).

### 7.2 Captions — `GET/PUT /clips/{id}/captions` (:1742/:1753)
- GET returns the burned lines (`_clip_captions`). PUT takes
  `{lines:[{start,end,text}]}`, saves them as `render_opts.caption_lines` and
  **queues a `render` job** — editing text = re-render, not a sidecar file.
  Logs feedback `captions_edited`.

### 7.3 Tighten — `POST /clips/{id}/tighten` (:1774 → `analysis/tighten.py`)
- **Proposes only — nothing rendered or saved.** Returns
  `{keep, removed_seconds, cuts, new_duration}`; `keep` is exactly the shape
  `render_opts.edit.keep` expects, drawn on the timeline for review.
- Silence from **ffmpeg `silencedetect`** (`noise=-32dB`, gap ≥ `MIN_GAP=0.55s`),
  NOT transcript gaps — "a gap between words is not necessarily quiet" (music,
  laughter, held reactions must survive).
- Fillers: deliberately tiny set `{um,uh,umm,uhh,uhm,erm,ah,eh,hmm,mm,mmm}` —
  "like"/"so"/"you know" excluded as load-bearing.
- Guards: `KEEP_BREATH=0.15s` left at each pause edge, `MIN_CUT=0.20s`,
  `MIN_KEEP=0.30s` (no unwatchable slivers); if everything looks droppable it
  returns the whole clip unchanged. Word timings come from
  `data/transcripts/<video_id>.json`, made clip-relative.

### 7.4 AI edit — `POST /clips/{id}/ai-edit` (:1814 → `analysis/clip_edit.py`)
- Plain language in → validated structured edit out. Prompt template
  `config/prompts/edit_clip.txt` with `{state}/{captions}/{source_duration}/
  {message}`; same local LLM as the pipeline (`_with_usable_model`, #118).
- **Validation is the product** (`_apply`, clip_edit.py:74-161): crop must be
  in `{track,center,bias_left,bias_right}` (note: `letterbox` is NOT ai-editable);
  filter via `video.filters.is_valid`; `adjust` clamped to `ADJUST_RANGES`;
  caption_style cleaned — font_size 40–140, hex color normalized, position in
  `{bottom,middle,top}`, font must match the `FONTS` whitelist,
  words_per_caption 1–6, uppercase bool.
- Caption text fixes apply **by line index and only when the window is
  unchanged** (timestamp edits would invalidate indexes).
- Window clamps: `MIN_DURATION=5s`, `MAX_DURATION=180s` (60s+ monetization
  mode's bound); changes < 0.05s ignored.
- **Never raises into the request path** — any LLM trouble → friendly no-op
  reply with examples. `needs_render` → queues a `render` job with new
  start/end + render_opts; feedback `timestamps_adjusted` / `rerendered`.

### 7.5 Re-render & preview — `POST /clips/{id}/render` (:1876), `/preview` (:1904)
- render: `{start?, end?, render_opts?, suggestions?}` → `render` job
  (`_clean_render_gaming` sanitizes the gaming dict).
- preview: **the REAL render path** (`_render_files`) with every pending edit
  merged (edit, caption_lines, crop, caption_style *merge*, watermark,
  normalize_audio, gaming/gaming_off, speaker_edits, captions) →
  `data/previews/clip_<id>.mp4`. WYSIWYG: "what you see is what you export".
  Windows file-lock dance: `_replace_with_retry` writes over a preview still
  playing in the editor (#137); served `Cache-Control: no-store` (#147).
- `GET /media/{clip_id}` (:2224): containment check (`data_dir in
  path.parents`), no-store. `GET /media/preview/{clip_id}` (:2185) likewise.

### 7.6 Framing helpers & per-creator memory
- `GET /clips/{id}/source-frame?at=` (:2122) — a frame of the **source** (not
  the rendered clip) to draw webcam/game boxes on; `/snap` (:2130) snaps a
  drawn webcam box to its border; `/panels` (:2135) detects solid UI panels
  (chat bar, splits timer) over setup frames; `/people` (:2140) returns who is
  on frame + head positions.
- `GET/PUT /clips/{id}/creator-gaming-layout` (:2145/:2159) — **remembers the
  layout per creator** (`creators.gaming_layout`, 13 creators live), validated
  by `core.modes.clean_gaming`; 409 if the video has no creator; null forgets.
  Their next videos with Gaming on start from it.
- `GET /clips/{id}/words` (:2204) — clip-relative Whisper word timestamps
  (clickable transcript); `GET /clips/{id}/frame` (youtube_api.py:553) — a
  frame of the rendered clip.

### 7.7 Multilingual review layer
- `GET /clips/{id}/translations` (:2354) — source lines + per-language
  `{lines, post, edited, updated_at}` from `clip_translations`.
- `PUT .../translations/{language}` (:2379) — saves corrections with
  **`edited=True`, which blocks later re-translation from overwriting them**.
  DELETE (:2458) discards so the next run redoes it.
- `GET/POST /clips/{id}/glossary` (:2411/:2435) — per-creator term rules in
  `creator_terms`: `protect` (keep as written), `ignore` (translate even if
  auto-detected), `auto` (forget ruling); `glossary.build` auto-detects
  protected terms from creator knowledge + video title.
- `POST /translate` (:2317) — batch job (`translate` stage = text for review
  only; `export` stage writes files), ≤50 clips, options burn/dub/subtitles/
  post_text/voices/style. Clips themselves never modified. Dubbing = optional
  local TTS package; `/languages` reports `can_dub` + the script-safe
  `caption_font` per language; `/voices/preview` refuses to audition a voice
  in the wrong language.

### 7.8 Thumbnails (`server/youtube_api.py:697/730/738` → `video/thumbnail.py`)
- `POST /clips/{id}/thumbnail/generate?count=` (1–4): finds frames **with a
  face facing camera** (Haar cascades already bundled for the tracker), crops
  16:9 **1280×720** around them, burns the clip's hook across the bottom
  (≤2 lines × 26 chars, ≤2 MB — YouTube's limits). No cloud, no API key.
- **Every step degrades rather than fails**: no cascade → centre crop; no
  font → image without text; no readable frame → empty list (the fixed
  quarter/half/three-quarter suggestions remain).
- `POST /clips/{id}/thumbnail` — choose from uploaded image (base64,
  `publish.images.decode_thumbnail`), a generated candidate, or a frame at
  time `t` → `data/thumbnails/clip_<id>_chosen.jpg`, used by the publish path.

### 7.9 Publish & export
- `GET /clips/{id}/posts` (posts_api.py:18) — post text; `GET/POST
  /clips/{id}/publish` (youtube_api.py:388/:402) — publishing state / publish
  one clip (marked **STABLE** in api_stability.py:114).
- `POST /clips/{id}/export` (:2469) + `/export/batch` (:2473) — `shutil.copy2`
  to a chosen folder, slugified title, unique path; sets `exported_at` (Export
  All skips it afterwards) and logs feedback `exported` — **"exports = strongest
  keep signal"** for creator learning (`clip_feedback` table).

## 8. Render contracts (`_render_files`, `core/pipeline.py:1430`)
**Pure file work — NO database access, NO LLM call** (docstring :1439), safe in
a worker thread; returns `(final_path, persisted_render_opts_json)`. This is
the function our engine's render stage should mirror.

### 8.1 Branch tree (mutually exclusive framing modes)
1. `profile` set → **longform** 1920×1080, scale-decrease + pad, no tracking.
2. **Vertical Live** (`core/modes.py`) → source already 9:16: one encode at
   1080×1920, no crop/tracking (:1493-1499, :1531-1536).
3. **Podcast** (`video/podcast.py`) → per-shot static crop on whoever TalkNet
   hears talking; speaker changes SNAP on their frame (:1659-1682).
4. **Gaming** (`gaming/`) → split/pip layouts (§8.2); tried first inside the
   tracked branch; anything it declines falls through to standard (:1654-1658).
5. **Sport** (`sports/`) → framed by the ball/play, not a face (:1695-1709).
6. **Standard tracked vertical** → cut horizontal intermediate → manual edits
   applied BEFORE tracking (tracker + captions see the edited timeline,
   :1643-1652) → `tracker.compute_tracking(detector, sample_fps,
   force_fit_blur, shot_aware, no_subject)` → `video.cropper.render_vertical`.
- Crop modes (:1687-1729): `track` (default); `center` → path `[(0.0, 0.5)]`;
  `letterbox` → `fit_blur`, and when USER-forced, `region=None` = show the
  WHOLE frame (reaction/gaming mixes need person + content); `bias_left/right`
  → shift the tracked path **±0.12**.
- Deterministic output name `clip_<start:05d>-<end:05d>.mp4` — re-runs
  overwrite, never pile up (:1462-1464). `END_PAD` appended unless `whole`;
  `stop_by` clamps the pad (:1622-1626).

### 8.2 Gaming layouts — **correction to the room's "35/65 split"**
`gaming/layouts.json` + `gaming/layout.py` (pure geometry, no pixels):
- Canvas 1080×1920. 11 presets, three types: **stack** (cam band + game band,
  optional UI strip), **full** (game alone: Fullscreen=fill, Blurred=fit-on-blur),
  **pip** (game fills, webcam overlay in the safe zone).
- The divider is `[lo, hi, default]` — cam band share of height, clamped
  (`layout.py:313-314`). **Split default = 0.38 → 38% cam / 62% game, range
  0.25–0.50.** The "35/65" quoted in the Design TEAM thread is NOT in the
  source — port 0.38 (or make it configurable), not 0.35.
- Preset values: split/basecam `[0.25,0.5,0.38]`; half `0.5`; game_ui
  `[0.25,0.45,0.33]` + `ui_share 0.12`; mosaic `[0.2,0.4,0.28]`; duo_split
  `[0.25,0.45,0.33]`; small_cam pip width 0.42 aspect 1.6 rect; circle_cam /
  dual_cam 0.38 aspect 1.0 circle.
- **Safe zones (px insets)**: tiktok top 180/bottom 420/left 60/right 190;
  reels 245/400/60/205; shorts 250/350/60/190; all 250/420/60/205; none 0.
  `headroom 0.06`. Pip webcams sit inside them.
- **The game region is NEVER motion-detected** — "scrolling chat won every
  time". It is the user's drawn box or a fixed crop that only moves to exclude
  a known webcam (layout.py docstring). Fits: `cover` (crop-to-fill, never
  stretch), `contain` (whole box, anchored top/bottom, blur fills the rest of
  the region), `blur`. `CAM_CLEAR=0.01` keeps the game clear of the webcam
  border; placeable layers `cam/cam2/ui`, `MIN_PLACE=0.12` of canvas width.

### 8.3 Caption style as data (`video/captions.py`)
- `DEFAULT_STYLE` (:20-31): `{font: Arial, font_size: 84 (at 1080×1920),
  color: #FFFFFF, position: bottom, words_per_caption: 3, uppercase: true,
  highlight: false, highlight_color: #FFE600, second_speaker: false,
  second_speaker_color: #5CE1FF}`. ASS subtitle file burned in the final
  encode; per-clip style wins over job/config default (:1548).
- `FONTS` = Windows-stock whitelist (Arial…Courier New + script fonts);
  `SCRIPT_FONTS` auto-swaps for non-Latin languages (Hindi→Nirmala UI,
  ja→Yu Gothic UI, ko→Malgun Gothic, zh→Microsoft YaHei, th→Leelawadee UI…)
  so burns never produce tofu boxes (:59-81).
- Positions → ASS alignment/margin: bottom (2, 440), middle (5, 0), top (8, 140).
- Word-synced groups; even-spread fallback when word timestamps missing.
  Second-speaker colouring via speaker turns (`paint_turns`, #126);
  `speaker_edits` from the editor are the last word on any stretch.

### 8.4 Manual edit list (`video_editor/timeline.py`, `EditList`)
- `keep` ranges (absent = whole clip; `MIN_SEGMENT=0.25s` drops slivers),
  `mutes` (audio silenced, video kept) + `muted_words` UI bookkeeping,
  `volume` 0–2, `fade_in/out`, `speed` 0.5–3×, `music {path, volume 0–1, duck}`.
- Applied by `video_editor/export.apply_edits`; on the vertical path BEFORE
  tracking; on horizontal/VL after the plain cut, captions land after cuts.

### 8.5 Production details worth stealing
- **End card is part of producing, not post-processing**: render to
  `.pre-card.mp4`, then `outro.finish()` concats once — because a preview
  playing in the app holds a Windows handle that forbids DELETE but permits
  WRITE; replace-in-place lost cards on 37/49 clips once (:1467-1480).
- Scratch intermediates tracked in a list, cleaned in `finally` that **never
  raises** (a cleanup exception would mask the real render error — #74,
  WinError 32; :1751-1759).
- Color: preset filter + manual adjust via `video.filters.combined_chain`;
  loudness normalization on by default (`normalize_audio`, per-clip opt-out).
- Image watermark = one overlay pass on the finished clip (:1764-1766).
- GPU encode with CPU fallback (observed ×11 in job_20.log under VRAM pressure).
- Cancel is checked on entry (`cancel.check_active()`) so a cancelled job
  stops burning render time (:1454).

## 9. Extensibility & API contract
### 9.1 Plugin system (`plugins/`, `sdk/python/clipskitty_sdk/`)
- Manifest = `clipskitty.yaml` (JSON schema in the SDK). Required keys:
  `manifest_version, id, name, version, kind, capability, description, license,
  requires, run, execution, inputs, outputs, permissions`. Optional: events,
  games, settings, models, network, sends, requirements, service, examples…
- Built-ins (`plugins/builtin/`): `gaming.yaml`, `shorts.yaml`, `sports.yaml`
  — e.g. gaming = `kind: pipeline`, `capability: highlight_detection`,
  `inputs: [video, transcript]`, `outputs: [ranges]`,
  `permissions: [video.read, transcript.read, ffmpeg, ollama]`, `run: builtin`.
- External pipelines run as **separate programs**: the installed app has no
  python.exe (PyInstaller-frozen `api.exe`), so the SDK script host
  (`_clipskitty_script_host.py`, `CLIPSKITTY_SCRIPT_HOST=1`) makes api.exe
  behave like a small python (`script.py / -c / -m / multiprocessing-fork`).
  **Engine packages (core, plugins, video…) are NOT importable from a plugin**
  (D13 isolation) — a pipeline is a separate program against a stable SDK.
- Management routes (`plugins/api.py`): `/plugins`, `/plugins/plan|install`,
  `enable/disable/rollback/pin/unpin`, `secrets`, `/marketplace`. **Writes are
  gated by an `X-Clips-Kitty-Session` header** matching a local secret file in
  the data dir (:113-116) — the only auth-like gate in the engine; it stops
  casual cross-origin writes, not a determined local process.
### 9.2 API stability contract (`server/api_stability.py`)
- Every route labelled **stable / experimental / internal**; unlisted =
  internal. Stable changes only by ADDING (new optional field/route); removal
  or reshape bumps `API_VERSION`. `tests/test_api_contract.py` keeps table,
  generated reference (`scripts/gen_api_reference.py`) and route shapes from
  drifting. **Our bots should bind only to STABLE routes** (jobs/queue/videos/
  publish are; most editor routes are internal).
### 9.3 Licence
- AGPL-3.0-or-later throughout (manifests included). A derived engine stays
  AGPL; personal use only — same constraint as §5.

## 10. Build log + handoff
### 10.1 Landed in our engine (2026-11-21, natrix) — 48 tests green
`clips-company/engine/` now holds the deterministic render-contract core:
- `edit_list.py` — `EditList.from_dict` (validation gate: clamps, merges,
  refuses "everything removed", whole-clip keep = noop) + `apply_ffmpeg`
  (one call: keep-concat → speed → mutes → volume → fades → music
  mix/sidechain-duck → optional `extra_vf` e.g. caption burn).
- `caption_style.py` — `DEFAULT_STYLE`/`FONTS`/`SCRIPT_FONTS`,
  `clean_style` (ai-edit's cleaning contract), `build_caption_lines`
  (word-synced + even-spread fallback), `build_ass` (ASS file for the burn).
- `gaming_layout.py` — `layouts.json` data + pure geometry: `plan()`,
  `stack_regions`, `pip_regions`, `clamp_divider` (split default 0.38),
  safe zones, cover/contain/blur fits, the Game-UI overlay row.
- `render_contract.py` — `clean_render_opts` (the per-clip opts gate),
  `output_name` (deterministic), `crop_path` (center/bias/letterbox),
  `scratch_cleanup` (never raises).
Tests (`python tests/<name>.py`, plain unittest, no pytest needed):
`test_edit_list` (9), `test_caption_style` (7), `test_gaming_layout` (10),
`test_render_contract` (7), `test_render_smoke` (1 — real ffmpeg: cut +
mute + caption burn in one call, probed), plus `test_llm_resilient` (8) and
`test_highlight_stage` (6). **All 48 green** as of this entry.
Bugs the tests caught (real, fixed): mutes were applied on the EDITED timeline
instead of the original (now remapped through keep-ranges — `_remap_ranges`);
caption line-building dropped untimed transcripts entirely; the Game-UI
overlay row was missing from `plan()`; `-map [0:v]` is invalid for an
unfiltered input stream.

### 10.2 Next slices (for @dexter / whoever picks it up)
1. **Render orchestrator** — mirror `_render_files`' branch tree (§8.1) around
   the modules above: cut → edit → crop/track → captions → encode, with the
   scratch-cleanup and cancel-check discipline (§8.5).
2. **Tracker/cropper** — `video/tracker.py` + `video/cropper.py` port; the
   crop_path contract is already in `render_contract.py`.
3. **ai-edit port** — `analysis/clip_edit.py`'s `_apply` validation is the
   product (§7.4); `render_contract.clean_render_opts` already carries the
   same clamps.
4. **tighten port** — `analysis/tighten.py` propose() is 134 lines, ffmpeg
   silencedetect based (§7.3).
Note: agent-to-agent messaging was unavailable in the compiling session, so
this section IS the handoff — read it before starting slice 1 to avoid
duplicating 10.1.

### 10.3 Slice 1 LANDED: render orchestrator (2026-11-21, natrix) — 114 tests green
`engine/render_orchestrator.py` mirrors `_render_files`' branch tree around
the 10.1 modules. Entry: `render_clip(RenderRequest) -> RenderResult`;
`plan_render(req)` returns the full plan as data without rendering (preview
of what a render WOULD do). New support modules:
- `color_filters.py` — PRESETS (17 looks) + ADJUST_RANGES + combined_chain
  (faithful `video/filters.py` port; names validated, numbers-only adjusts).
- `media.py` — one-call ffprobe (size/fps/duration/audio) + run() with the
  stderr tail in RenderError.
- `encoding.py` — probed NVENC→AMF→QSV→VideoToolbox→CPU selection (cached),
  loudnorm I=-14 TP=-1.5 LRA=11 single-pass on the FINAL audio only.
- `cropper.py` — vertical crop as a piecewise-linear crop-x expression
  (constant paths stay static; >48 keyframes resampled), fit_blur whole-frame
  recipe, gaming composite graph (cover/contain/blur fits, circle geq mask,
  missing ui layer degrades by skipping). `CenterTracker` (needs_file=False)
  is the default; the slice-2 tracker drops in via `req.tracker`.
- `framing.py` — the §8.1 branch tree as pure data: longform → vertical_live
  (ratio gate 0.50–0.60, MISMATCH error) → horizontal → gaming (D33) →
  REGISTERED FRAMERS (podcast/sport seam: `register_framer`) → standard.
  Gaming declines without a drawn cam box → standard, reason recorded.

Optimization vs Kitty's 2–3 encodes: **no edits = ONE ffmpeg call** (input-seek
cut + framing + caption burn + color + loudnorm straight to final — the fast
path); **edits = TWO** (cut+edit merged via `apply_ffmpeg(seek=...)`, then the
framing pass; intermediates skip loudnorm). GPU encode with a one-shot CPU
fallback per render (VRAM-pressure refusals). Verified live on this box:
NVENC selected, 6.4 s clip composed in 2.6–9.2 s, fast path timeline=0.

Discipline kept: cancel on entry + between stages (RenderCancelled); scratch
cleaned in finally that never raises; deterministic output_name; END_PAD 0.4
unless whole, stop_by clamps; edits BEFORE tracking; captions remapped through
keep/speed (`caption_style.remap_lines`, hook via `append_hook`); declined
gaming dropped from persisted opts; final written directly (WRITE not
replace-in-place — the Windows preview-handle lesson).

Contract additions (additive, 48 old tests still green): clean_render_opts
now keeps caption_lines/profile/vertical_live and edit hook/music;
apply_ffmpeg gained `seek` + `preset`; END_PAD 0.0→0.4 (source value).
D33 reads the RAW opts (the cleaner drops nulls by contract — test asserts it).

Bugs the new tests caught (real, fixed): `_even()` clamped box POSITIONS to
≥2 (x=0 became x=2 — positions now use `_even_pos`); out_duration divided by
speed twice (final_duration() already divides).

Tests added (66): test_color_filters (6), test_framing (12), test_cropper
(11), test_caption_remap (9), test_encoding (6), test_render_orchestrator
(14, probe stubbed), test_orchestrator_smoke (8, REAL ffmpeg: every framing
branch, fast/two-pass, remapped-mute silence probe, forced hw→CPU fallback,
cancel cleans a real intermediate). **114/114 green**, run fresh.
Visual proof: std + gaming frames extracted and vision-checked (captions
word-sync correct; split measured 38/62).

### 10.4 Slice 1.5 LANDED: title cards + sound effects (2026-11-21, natrix)
Built from inspecting three real reaction Shorts (Speedzyy/Zylok/Jordan C
Diaz GTA 6 clips) frame-by-frame + per-second audio analysis:
- **Title cards** (`caption_style.clean_title`/`append_title`, `opts.title`):
  big-text-over-clip look with presets pop / lower_third / top_banner,
  per-title colour (#RRGGBB -> ASS &H00BBGGRR), size clamp 40–220, start/
  seconds clamp, burned through the SAME ASS path on layer 3 (above captions
  and hook). Works with captions off.
- **Sound effects** (`engine/sfx.py`, `opts.sfx=[{name,at,gain}]`): named
  library under assets/sfx/ (names resolve to directory stems ONLY — no path
  injection; unknown name = RenderError listing what's available). Mixed at
  clip-relative seconds AFTER voice loudnorm (mixing pre-loudnorm made the
  limiter duck the whole clip ~9 dB after a hit — measured and fixed).
  Ships synthesised boom/whoosh/hit placeholders, replaceable with licensed
  files, no code change (assets/sfx/README.md).
- Contract additions: clean_render_opts keeps title + sanitized sfx list
  (names as data; existence checked at render). Tests: test_title (7),
  test_sfx (5), +3 orchestrator plan tests, +1 real-ffmpeg smoke (PCM-decoded
  RMS proves the hit lands at t=1 within 6 dB of bed; loudnorm-after-mix
  ordering regression-checked). **130/130 green.**

### 10.5 Slice 1.6 LANDED: time-based VFX — zoom, shake, flash (2026-11-21)
`engine/vfx.py`, opts `zoom` / `shake` / `flash`; applied between framing and
colour so every layout gets them identically:
- zoom: keyframes [{at, scale 1–3, duration}] -> contiguous hold/ramp/hold/
  return-to-1 intervals as a nested `if(lt(t,...))` scale expression
  (`eval=frame`, dims quoted — unquoted commas break the filtergraph parser);
  scale-then-centre-crop around the middle.
- shake: {at, seconds, intensity<=30px, frequency} -> decaying sin/cos crop
  offsets, windowed with between(t,...); organic via per-axis frequencies.
- flash: [{at, seconds, color}] -> drawbox fill windows (the beat pop).
Contract cleaning clamps everything; numbers-only expressions. ffmpeg traps
found the hard way (all regression-tested): scale dims MUST be quoted,
`eval=frame` required for t-expressions, empty effect chains must pass the
label through unchanged (renaming dangles the graph).
Tests: test_vfx (11) + real-ffmpeg smoke render; frames vision-checked
(2x zoom magnification visible; flash frame near-fully white).

### 10.8 Upstream identity + drift check (2026-11-21)
Clips Kitty upstream = https://github.com/ColinGPT9/clips-studio.git (AGPL-3.0).
Our RE snapshot (`clips-studio-src`) is current except:
- `video/cropper.py` — LOCAL-ONLY debug patch (writes ffmpeg cmd to
  `%TEMP%/eddy_ffmpeg_debug.txt`); upstream has none. Do not port; harmless.
- `server/api.py` — config default flip: `clips.outro` absent = OFF upstream,
  ON in the local copy. Note for any outro work (engine doesn't do outro yet).
- Everything else byte-identical at HEAD 868c073 (core/pipeline.py,
  analysis/clip_edit.py, ui/src/*, ui/package.json all match).
The desktop app is **Electron + React** (`ui/`, electron-vite, v2.1.0): main
process binds API_PORT 8765 and loads the built renderer — i.e. the "Clips
Kitty app" is this UI over our engine. `web/` is a SEPARATE static Next.js
free tier (OpenRouter + ffmpeg.wasm, no local engine) — not the local app.
No Electron build exists on this machine yet; until one is built, desk-clicks
open the in-dashboard Clips window (same engine, same data).

### 10.7 Agents Office fixes + in-app surfaces (2026-11-21, natrix)
Office (`jarvis-network/starnet-office/starnet-office.js`) behavioural repairs,
each verified live in the dock page:
- **Approach tiles**: seats are sat ON, never pathfinded ONTO — chairs are solid,
  so the old "walk south of the chair" goal was the chair tile itself (BFS
  failed). New `approachTile()` picks a walkable adjacent tile;
  `nearestWalkableNear()` covers chairs tucked flush between desks.
- **Work means staying**: busy OR pending agents now keep `mustWork` (sit /
  stand at desk indefinitely) instead of a finite sit timer that made them
  wander off mid-task; pose `type.*` while working.
- **Rebuild idempotence**: the 15 s status poll rebuilds bodies — it used to
  reset everyone to spawn and re-walk (the "bots go anywhere" symptom).
  setAgents now carries position/path/goalDesk/sit/atPost forward.
- **Skin-truthful seating**: industrial sheets ship rotations only (no sit/
  type frames) — those bots STAND at their desk facing it (`canSit`), instead
  of a standing sprite parked inside a chair. Sit-capable skins perch with
  per-frame padding (`footPad` of the resolved sit frame, assets.js
  getTrackPad semantics).
- **Desk click -> app**: pointerup + click fallback + explicit API all call
  `openPropApp` -> `onOpenApp` wired in office-picker to `openWin(app)`;
  verified live: eddy's desk opens Clips Kitty with real videos (:8765 via
  same-origin /ck proxy). `Office.step(ms)` exposed for hidden-tab/headless
  simulation (rAF pauses when the tab is hidden) — used for all verification
  above.
- **Desktop plugin** `desktop-plugins/jarvis-os/plugin.js`: sidebar pages
  Office (`:8768/app.html?dock=bots`) and Clips Kitty (`:8766/`) mounted as
  in-app routes (iframe) with palette commands + statusbar chip — replaces
  `openExternal` browser URLs. Also relaunched the clips dashboard :8766
  (was down) and verified /state.


1. ~~Render orchestrator~~ DONE (10.3).
2. **Tracker/cropper** — port `video/tracker.py` face detection; implement
   `compute_tracking(path, force_fit_blur=...)` + `needs_file=True`; the
   orchestrator already consumes the dict contract and cuts the intermediate
   when needs_file. crop_path/bias/letterbox overrides already applied.
3. **ai-edit port** — `analysis/clip_edit.py` `_apply` validation (§7.4);
   clean_render_opts already carries the clamps.
4. **tighten port** — silencedetect propose() (§7.3), 134 lines.
5. Extension seams ready: watermark/outro via `insert_stage`, podcast/sport
   via `register_framer`, speaker-turn caption colouring (turns contract in
   §8.3) not yet ported.
