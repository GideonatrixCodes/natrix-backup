# GideoNatrix OS (jarvis-network) dashboard map

## Single source of markup
`jarvis-network/app.html` contains ALL dashboard regions. `server.py` (pid 8768) serves it with `GET /` (also `/app.html`, `/index.html`) and re-reads the file per request — the served bytes, not the last saved byte, are what the window shows.

## Zones (left to right)
| Zone | HTML | Notes |
|---|---|---|
| Left sidebar | `<aside class="side">` (width 280px) | Emptyable; keep `<div id="side-slot">` as the reserved future-content slot until the user fills it. |
| Main canvas | `.talkgrid > .talk-main` | `.meta` (NATRIX · LIVE + `#tstate-label`), then the top controls bar, `.brain-wrap > #tbrain` canvas. |
| Right column | `.talk-side` | Orb (`#jarvis-orb`), holo clock/weather (`.holo-box`), system perf (`.perf-box`), currency card (`.cur-box`). |
| Bottom dock | `#appdock` (`.appbtn` row) | App launchers (`openWin(kind)`: Hands/Brain/Stats/Office) + view links (`showView(v)`: Home/Workflow/Revenue/Connect). Icons are user images — see "Dock icons" below. |

## Dock icons
Dock buttons carry an icon above the label:
`<button class="appbtn" ...><img class="dicon" src="dock/<name>.png" alt="<Label>"/><span><Label></span></button>`
- User-supplied images arrive as native-input PNGs named `dashboard_<ts>_<hash>_<DockName>_<hash>.png`. Copy the needed ones to `jarvis-network/dock/<name>.png` (lowercase dock name), then swap the emoji entity inside the matching `.appbtn` for the `<img class="dicon">`. Keep `data-v`/`onclick`/`title` intact.
- Subdirectories ARE served (server.py serves any existing file under the app root, e.g. `fonts/`): verify delivery with `curl -s http://127.0.0.1:8768/dock/<name>.png | wc -c` and expect the source byte count. `curl -o <file> -w` exits 23 on this host — pipe to `wc -c`.
- Icon sizing/hover CSS lives in references/holo-styling.md.

## Views
`<section class="view on" id="view-TALK|BOOTS|ANALYTICS|REVENUE|NETWORK|WORKFLOWS|FILES|CLIPS|SOON|OBSIDIAN">`. #view-clips wraps #ck-host, which loadClips() fills with an <iframe src="/app.html?dock=clips"> (the full review UI, same-origin). Each view owns its panels/CSS; do not move panels between views in one edit — leave the boundary where it is.
- `.main` paints NO background and `body` is light grey (#e9e9e9): a view that does not paint its own canvas renders washed-out on light grey. Any restyled view needs a dark base (e.g. `#07070d` plus radial pink/cyan glows).

## Extra dashboards served by the same server
- `/starnet-office/roster.json` — bot roster page (the harness browser tab often lands here; do not quote its DOM as the dashboard).
- `/jarvis-network/app.html` — static copy of the same file (identical content).

## DOM hooks that other files depend on
- Top bar: `#tstate-label`, `#tq`, `#tcat`, `#ttype` (brain filter), `#tbrain` canvas, `#ograph` canvas (oBrain).
- Status chip: `#workmode` (`.wm`, classes `work`/`idle`) — text `⚡ WORK MODE` or `STANDBY`; hover tooltip carries the reasons.
- Panel reads: `#orb-state`, `#livesession` (guarded: remove the outer element and add `if(!el)return` to the fetch loop instead of deleting the handler), `#histlist`, `#chatlog`.
- State: `setJarvisState(s, manual)` + `manualUntil` (auto-return to idle after 30s of manual use).

## Status / work mode
`GET /work` (server.py `work_mode()`) is the single computed signal: clips bot tasks (running/queued), Clips Studio engine jobs (queued/running), and live Hermes/dashboard sessions (`_active_sessions()`, `last_active` within `WORK_WINDOW_S`, hidden/cron/internal excluded). app.html polls it every 8s and sets the orb (`setJarvisState('working'|'idle')`) plus the `#workmode` chip. Change the signal in `work_mode()`, not in the client; the client is a renderer.

## Floating windows and dock modes
`openWin(kind)` builds a draggable `.fwin`; for kinds `analytics`/`bots` its body is an iframe to `/app.html?dock=<kind>`, and `bootDockMode()` renders that mode fullscreen INSIDE the iframe. Branches: `ed` -> `#ed-dock`; `analytics` -> `#view-analytics`; `bots` -> StarNet office scene only; `brain`/`barehands` -> a `#dockholder` (vault list / HOLO board).
- A dock view link (`showView(v)`, inline) and a dock app launcher (`openWin(kind)`, window) can show DIFFERENT content for the same underlying view — e.g. Workflow = inline `#view-bots` (bot cards + panels), Office = `dock=bots` (StarNet scene). Splitting them means editing the inline renderer (loadBots), the openWin branch (title + iframe URL), and the matching bootDockMode branch — three places, one feature.
- Workflow bot cards carry a shared `dock/agent.png` avatar on EVERY agent (a placeholder until per-agent art is supplied); swap each card's `src` when replacements arrive.
- Each Workflow bot card carries its OWN `⟲` reset (`button.botreset` -> `clearBot('<bot>',this)` -> `POST /bots-clear` with `{"bot":name}`; server.py `clear_bot_tasks(bot)`), deleting that bot's rows from the clips DB `C:/Users/GideoNatrix/clips-company/data/company.db` (`tasks` table; per-`bot` counts drive queued/active/done/failed plus last/active/error). A single global "clear all" bar was removed at the user's request — keep resets PER BOT, confirm-gated, verified with a throwaway bot row, never the real history. Accidental-wipe recovery: clips-company-workflow `references/sqlite-undelete.md` + `scripts/carve_tasks.py`.
- A window that must fill the screen: call `winMax(kind)` right after creating it in openWin (the maximize button toggles back).
- The StarNet office's own chrome — header title/logo, `.sn-*` CSS, crew chips, character grid — lives in `starnet-office/office-picker.js` (injected styles + `sn-head` markup), NOT in app.html. Renaming or re-logo'ing the office is an office-picker.js edit; app.html only mounts it.

## StarNet office renderer files (`jarvis-network/starnet-office/`)
| File | Role |
|---|---|
| `starnet-office.js` | the canvas renderer: bodies, pose state machine, prop baking, camera, y-sorted paint. Exposes `initOffice(canvas, opts)` -> `{setAgents, setAssignments, setAccent, debug, destroy, ...}`. |
| `props.json` | prop catalogue: footprint `w`/`h`, `blocks`, `flat`, `seat`, `sit` anchor, `work`. |
| `level.json` | the station: `rooms`/`order`/`rects` + placed props (`t`,`x`,`y`,`w`,`h`,`room`). |
| `office-picker.js` | mounts the renderer, owns crew chips + character grid, polls `/bots` and `/active-tasks`. |
| `bot-desks.json` | bot -> `{seat, work, app}` refs written as `type@x,y`. |
| `roster.json` | character set (101) with per-character tracks/frames and `scale`. |

- **Seat and workstation are different concepts.** A chair/stool/bench is a `seat`; a desk/console/rig is a `work` target. A bot's chair sits one tile SOUTH of its workstation so it faces it. Every workstation needs a chair — one without leaves its bot sitting on air in front of the desk.
- The renderer resolves its data with a `Promise.all` over `roster.json`, `level.json`, `props.json` (and `bot-desks.json`); give every entry a `.catch` -> `{}` so one missing file degrades instead of killing the scene.
- The office scene is an iframe (`/app.html?dock=bots`), so anything it needs from the parent dashboard must go through `parent.<fn>` / `postMessage`, not a direct call.
