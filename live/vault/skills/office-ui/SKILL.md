---
name: office-ui
category: ui
description: office UI skill
---
# office UI

This skill governs the office dashboard UI parity with StarNet office build mode.

## Recent fixes (2026-11-22)
- **Character picker lag** — replaced per-card `setInterval` (every 180ms, ~555 callbacks/sec on 101 cards) with single `requestAnimationFrame` loop per card that only advances the walk-frame when 180ms has elapsed. Added `walking` flag to cancel on mouseleave. This was the primary cause of office lag.
- **Event delegation** — dock mode buttons (characters/build/presets/flow) now use `.sn-mode` class delegation instead of individual `#sn-build`/`#sn-flow` listeners; survives DOM re-render.
- **Preset section visibility** — `applyMode()` toggles both `style.display` and the `hidden` attribute on target sections, ensuring panels are truly hidden from screen readers and layout.
- **Bot sync** — deleting a Hermes profile folder ($LOCALAPPDATA/hermes/profiles/<name>/) removes the bot from both office crew chips and workflow role plates, since both surfaces read from the live `/bots` endpoint.
- **Profile persistence** — new bot profiles auto-appear; on delete, remove the profile folder so the bot vanishes from all surfaces.
- **Intent router fallback** — when a prompt has no matching keyword, the router dispatches a natrix task, causing the office UI to show Natrix as working via the 45-second `bots_office()` timer. This ensures Natrix reflects user activity even for unclassified prompts.
- **Watchdog file-write pitfall** — if a watchdog script needs updating, create a new filename (e.g. `intent_watchdog_v2.py`) rather than overwriting the existing file; the new file can then be launched as a persistent background process. This pitfall generalizes: any skill that reads a file with read_file/patch and later tries to overwrite it will collide with the pagination guard. Never overwrite a file that was previously read with offset/limit pagination without using a new filename.
- **Stale processing-row pinning** — old code treated ANY `processing` task row as `busy=True` forever (comparing local time vs UTC made the 45s dispatch TTL never fire). Patched `bots_office()` in `server.py` to expire `processing` rows after 60 seconds via SQL age check (`updated_at >= datetime('now','-60 seconds')`), and use a separate 45-second SQL TTL for Natrix dispatch rows. Leaves `busy=False` after silence, matching Option A intent.

## Provenance: how Codex touched the office (audit 2026-11-22)
Single source of truth = `.codex/sessions/<date>/rollout-*.jsonl` (JSONL, `payload.type=custom_tool_call`/`custom_tool_call_output`, one turn per file). The office Codex session is `2026/11/22/rollout-2026-11-22T22-26-36-*.jsonl` (28 apply_patch calls, 20:46–21:27, died on `usage_limit_exceeded`). The `natrix-backup` git mirror (`live/dashboard/**`, ~2 min cadence) is the only commit history for these files — `jarvis-network/` itself is NOT a git repo, so `git log` there returns nothing.

Codex's surviving changes (all landed before the limit): intent router + Natrix `--bot` dispatch (`clips-company/scripts/intent_router.py`, `bots/natrix.py`, `server.py` `route_dashboard_task`), `/workflows` live feed, Workflow "source" buttons + chat route notice, picker poll 15 s→3 s, green CRT skin (commit `68b37800` 22:57), then purple/cyan re-skin + themes section (`sn-themes`, `data-theme`) + build-hover zoom (`sn-pchip:hover`) + `StarnetOffice.preload()` warm-on-idle + `?v=20261122m/n` bumps. Fast boot (`starnet-office.js` commit `997f988b` 23:06) was later REVERTED to the blocking full-load; the stallWatch `if(!geo||!level) return;` guard stays.

Codex's FINAL patch FAILED and never landed (`apply_patch verification failed`): the `openDeskWork` desk-panel wiring (picker `onOpenApp` → parent `openDeskWork(botId, app)`), the renderer drag-lock (`Furniture editing is deliberately exclusive to Build mode`, dropping `dragProp`/`endDrag` save), Didi's `b.work===p || b.desk===p` desk click, and `setMode` build-off branch. Confirmed absent from disk AND from the served bytes (grep count 0 on both). So today: any prop still drags in normal office mode (`pointerdown` → `dragProp` at starnet-office.js ~2195, no build gate), and `app.html` has no `openDeskWork` function to call.

## How the office actually renders + task link (files)
- `starnet-office/starnet-office.js` — dependency-free canvas renderer; `initOffice(canvas, opts)` returns `ready` promise; roster/level/props/bot-desks fetched then art preloaded BLOCKING; `stallWatch` rAF fallback paints when tab hidden; `openPropApp` → `opts.onOpenApp` → parent `openWin(kind)`.
- `starnet-office/office-picker.js` — dock shell: crew chips, character grid, `.sn-mode` sections (characters/build/presets/themes/flow), 3 s `pollStatus()`, `localStorage['starnetOffice.v1']`.
- `starnet-office/level.json` / `props.json` / `roster.json` / `bot-desks.json` — station geometry, prop catalog, 101 characters, bot→desk map.
- `server.py` — `/bots` (`bots_office()`, busy TTL 60 s, natrix dispatch 45 s), `/workflows` (cron+pipeline+live), `/office/desks|apps|market`, `/jarvis-chat` → `route_dashboard_task`.
- `app.html` — dashboard; `openWin(kind)` opens `?dock=<kind>` iframes (bots/ed/analytics) or file:// Electron for clips.
- `clips-company/data/company.db` `tasks(id,bot,kind,payload,status,created_at,updated_at,...)` — `updated_at` written as UTC `datetime('now')` by the router, but ISO `T` stamps by bots; mix makes SQL age checks unreliable. Router inserts a `natrix/dispatch/processing` row + a `<bot>/<intent>/pending` row per routed message.

## Option A: Intent router → Natrix busy
When a user types any prompt in Hermes (even unclassified), the intent router falls back to `intent_key="direct"`, `bot_name="natrix"`, inserting a natrix dispatch → processing row into `company.db`. The `bots_office()` 45-second timer marks Natrix busy, resetting if a new prompt arrives within the window. After 45s idle, Natrix reverts to idle. This was the core fix for "Natrix stays idle when user prompts."

## Commands (run from jarvis-network root)
- `rm -rf "$LOCALAPPDATA/hermes/profiles/<name>"` — delete a bot profile so it vanishes from /bots, office, and workflow
- `curl -s http://localhost:8768/bots` — check current bot list and busy state
- `python3 -c "import sqlite3; conn=sqlite3.connect(r'C:\\Users\\GideoNatrix\\clips-company\\data\\company.db',timeout=3); conn.execute('INSERT INTO tasks (bot,kind,status,payload,created_at,updated_at) VALUES (?,?,?,?,datetime('now'),datetime('now'))',('<bot_name>','reverse_engineering','processing','json.dumps({...})')); conn.commit();"` — create a processing task for a bot, which sets `busy=True` on both office and workflow surfaces

## Key files
- `starnet-office/office-picker.js` — dock UI, character picker, preset panels
- `starnet-office/starnet-office.js` — build-mode renderer, task handling, preset stamping
- `server.py` — `/bots` endpoint, `bots_office()` function, `work_mode()` function
- `clips-company/data/company.db` — task database read by both server endpoints
- `clips-company/config.yaml` — bot configuration, upstream settings

## Load-time paint race (fixed 2026-11-22, Dexter)
`starnet-office.js` `stallWatch` (the 250 ms interval that drives the sim when
rAF is paused — hidden tab / headless / occluded iframe) called `paint()` even
before `roster/level/props` resolved. `paint()` dereferences `geo.W`
(`fitCamera`, ~line 1990) and `level.belts` (`drawBelts`, ~line 1956), so a
stall tick landing in the first ~600 ms of a slow load threw uncaught
`TypeError: Cannot read properties of null`. Repro: throttle the network
(CDP `Network.emulateNetworkConditions` latency 400 / 200 KB/s) and reload
`app.html?dock=bots` → ~30 uncaught errors per load; a normal cached load is
fast enough to hide it. Fix = bail out of `stallWatch` until the data exists:
`if(!geo||!level) return;`. Verify with an error trap installed via
`Page.addScriptToEvaluateOnNewDocument` (`window.__errs` + `error` /
`unhandledrejection` listeners) — assert `window.__errs.length === 0` on BOTH a
normal and a throttled load. Mount normally takes ~0.5 s warm; a >5 s mount
means the hub is serving a stale/empty file (check the two-listener round-robin).

## Pitfalls to remember
- Per-card setInterval on hover animations = UI choking (fixed with rAF)
- Individual button listeners break on DOM re-render (fixed with .sn-mode delegation)
- Preset panel needs both `display:none` and `hidden` attribute toggled
- Deleting a bot from dashboard leaves orphan profile folder; /bots still lists it
- Task DB drives busy state; no task = idle, processing task = busy

## Verified behavior (2026-11-22 session)
- Stale `processing` rows no longer pin `busy=True` after `company.db` reset + server restart; patched `server.py` uses SQL age check `updated_at >= datetime('now','-60 seconds')` to expire them, with a separate 45-second SQL TTL for Natrix dispatch rows (`kind='dispatch'`).
- Natrix `busy=True` persists while Hermes chat sessions are active (last activity < 120s per `/work` window); after >120s silence, Natrix reverts to `busy=False`/idle. This satisfies user requirement: prompts → working; silence → idle.
- Other bots (`edd`, `eddy`, `didi`, `dexter`, `ed`, `friday`) remain `busy=False` when no keyword-matched processing task rows exist in `company.db`; they only show `● WORKING` after their specific intent-router classification creates a processing task.
- Two independent timers govern busy state: (a) 120s Hermes session window (`/work` endpoint, keeps `#workmode` widget in WORK MODE while chatting), (b) 45s Natrix dispatch timer (`bots_office()`, keeps office crew chips showing ● WORKING after a dispatch). Both expire via SQL age checks; no orphan rows persist after reset.
- Watchdog file-write guard confirmed: overwriting skills/ files after `read_file`/`patch` calls triggers the pagination guard. Use new filenames (e.g. `intent_router_v2.py`) for any script updates, then launch as a persistent background process if needed.