# Reverse-engineering a service / engine

For a competing or legacy HTTP service (API + its own state store) rather than
a visual asset layer. Same discipline as the rest of this skill: corroborate
before you agree, and read the authoritative store, not the summary.

## Recipe
1. **Pull the API contract.** `GET /openapi.json` (FastAPI) or `/docs`. Record
   the byte size, the path count, `components.securitySchemes` (empty = no auth;
   a loopback bind is then the only gate), and the route groups.
2. **Read the engine's own state store read-only.** For SQLite:
   `sqlite3.connect("file:<path>?mode=ro", uri=True)`; WAL is fine read-only.
   Group counts by status (`SELECT status,COUNT(*) ... GROUP BY status`) and
   list the raw rows. The DB is authoritative - the API summary is a view.
3. **Note the id range vs the row count.** A high max(id) with few rows means
   history was pruned, not that the work never ran; do not report the id range
   as the row count.
4. **Read the per-job / per-entity logs** (the table usually carries a
   `log_path`). The log holds the real error; the DB `error` column is a
   truncated summary. Tail the log for one stuck and one failed entity.
5. **Trace one entity end-to-end** through its state machine (queued ->
   running -> done|failed) and record where it persists and where it calls out
   (LLM, encoder, third-party API).
6. **Diff against the local contract** (our task table / bot polling surface)
   to find shared vs divergent concepts before proposing anything.

## Editing-surface pass (after the job/pipeline map)
When the goal is to rebuild a competitor's editor "but better", the job map is
only half the RE. Finish with the post-render editing surface:
1. Enumerate the entity's child routes from the LIVE OpenAPI (e.g. 22
   `/clips/{id}*` paths), then read each handler to its logic module.
2. Find the single edit-state blob (Clips Kitty: `clips.render_opts` JSON,
   added by migration — check live `PRAGMA table_info`, not just CREATE TABLE).
   Non-destructive editing = edits stored as data, re-applied on every render.
3. Classify endpoints: propose-only (tighten returns keep-ranges, saves
   nothing) vs queue-a-render (captions PUT, ai-edit) vs read helpers
   (words/panels/people/source-frame). Port the contracts, not the pixels.
4. Verify every numeric constant quoted in team chat against the DATA file.
   The room's "35/65 split" was actually `divider [0.25, 0.5, 0.38]` in
   `gaming/layouts.json` — 38/62 default. Room memory is a hypothesis.
5. If the entity table is empty (0 clips), editing endpoints cannot be
   exercised live — say the RE is static-only for that layer, and corroborate
   "zero output" on disk too (0 mp4s), not just in the DB.
6. Check the API-stability table (stable/experimental/internal) before
   deciding which routes your own bots may bind to.
Completed example: `C:/Users/GideoNatrix/clips-company/docs/clips-kitty-engine-map.md`
(§§7–9: editing surface, render contracts, plugin/API-stability layer).

## Pitfalls
- A "done" job can still produce zero output: a stage failed silently after the
  job was marked done. Check the entity's own child-table count, not the job
  status.
- A dependency 500/refused in an old log may be transient. Re-probe before
  calling it dead, and record whether it is down NOW or was down at job time.
  But "endpoint up" is not "able to serve": a local model runtime can answer
  `/health` and `/api/tags` with 200 while every generate call 500s because the
  model server died (usually VRAM). Check the loaded-model state (`/api/ps`)
  and read the actual error string (e.g. "llama-server process has terminated")
  before declaring the dependency healthy.
- Two sources of truth (engine DB vs our task table) drift. State which one you
  read; never merge them silently.
- A green `/health` does not prove you are reading the INTENDED state store. A
  service can boot cleanly against an empty or second database (a checkout
  resolving a relative data dir into the repo, a stale config, a fresh volume)
  and answer every liveness probe while serving no real rows. Corroborate with
  row counts / a known entity read back from the store, not the status code.
- Read-only only. Never write to a running engine's state store, and do not
  restart or modify its dedicated dependencies.
- When failures cluster at one stage with a dependency error, check the MACHINE,
  not just the service: GPU memory
  (`nvidia-smi --query-gpu=memory.total,memory.used,memory.free`) and which model
  runtimes are loaded. On Windows WDDM per-process GPU memory is `N/A`, so
  attribute via each service's loaded-model state plus the aggregate. An
  aggregate that is full while every runtime reports no loaded models points at
  the OTHER GPU clients (browsers / HW acceleration, other runtimes), not the
  service under study - so repointing the config at another host frees nothing.

## Render-contract extraction (reproducing another engine's OUTPUT FORMAT)
When the goal is to reproduce a competitor's rendered output (crop, captions,
layout) rather than its API, extract the constants as DATA and port the
contracts, not the pixels:
1. Locate the PURE render module - no DB, no LLM, no network (e.g.
   `video/cropper.py`, `video/captions.py`). Read the layout math and the
   style/colour/position tables.
2. Record exact constants and quote them verbatim into the port: canvas size,
   band heights, the ASS header + style line, the font/size/position tables,
   and the FFmpeg filter chains. Do not round or "tidy" - the contract IS the
   numbers.
3. Check the sign/origin convention of every offset (see the SKILL.md pitfall
   on anchor signs): a layout offset that reads as "inside the box" may be
   measured from the box's far edge.
4. Verify by RENDERING, not by reading. Burn one real frame per style variant
   through the production filter and inspect the result.
   - ffmpeg needs the `ass`/`subtitles` filter (libass); check it exists with
     `ffmpeg -filters | grep -i ass` before designing around it.
   - The filter argument is a FILENAME, not a path: run ffmpeg with
     `cwd=<dir>` and pass a bare relative name. An absolute path raises
     `Invalid argument` because the drive colon is parsed as an option
     separator.
5. Hand the extracted block to the implementer as data (a style dict + a
   position table), so per-item options stay options instead of hard-coded
   branches.

Compact caption contract shape (Clips Kitty `video/captions.py`, verified):
canvas 1080x1920; `PlayResX/Y` = canvas; one style line
`Style: Default,{font},{size},{primary},{primary},&H00000000,&H7F000000,-1,0,0,0,100,100,0,0,1,7,2,{align},60,60,{marginV},1`
with `size = max(24, round(size * H/1920))`, colours as `&H00BBGGRR`, outline 7,
shadow 2, bold; `POSITIONS` maps bottom/middle/top -> (align, marginV); a
`SCRIPT_FONTS` table swaps the family per language. Burn with
`-vf ass=<file.ass>` and read the frame back.
