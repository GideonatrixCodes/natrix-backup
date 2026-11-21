# Live visual dashboard

The user wants to WATCH the bots work, not read logs. Ship a small live dashboard alongside the pipeline.

## Shape
- `scripts/dashboard.py`: stdlib `http.server.ThreadingHTTPServer` on a local port (e.g. 8766).
  - `GET /state` -> JSON snapshot: per-bot counts (pending/processing/done/failed) + latest task, recent queue rows, recent reports, engine `/jobs` + `/videos`, and `clips_dir`. Read SQLite read-only (`file:...?mode=ro`); fetch engine endpoints with a short timeout and tolerate unreachable.
  - `GET /` -> the HTML page.
  - Send `Access-Control-Allow-Origin: *` and `Cache-Control: no-store` so the page can poll from any origin.
- `scripts/dashboard.html`: bot cards (icon, role, WORKING/IDLE badge from `processing>0`, counts, latest task), engine job list, task-queue table, recent activity. `fetch(base+"/state")` every ~3s; `base` is "" when served over http, else `http://127.0.0.1:<port>` so the same file works embedded.

## Work mode (company-wide busy signal)
The user wants one glanceable answer to "are the bots working right now?", not an inference from the cards. Compute it server-side and render a banner.
- `/state` gains a `work` object: `active` (bool), `label` (`WORK MODE` / `STANDBY`), `reasons` (list of human-readable strings), plus the raw inputs (`bots` = names with `processing>0`, `queued_tasks`, `engine_jobs` = jobs whose status is `queued`/`running`).
- Active = a bot has a `processing` task OR the engine has a queued/running job OR tasks are pending. Keep the three inputs separate so the banner can state WHY it is on.
- UI: one banner under the title (`⚡ WORK MODE` amber/pulsing, `💤 STANDBY` muted) showing `reasons.join(" · ")`; tint the header dot from the same value. Re-render it in the same poll as the cards, not on a separate timer.
- Test BOTH branches: open the real page, then inject a synthetic idle state through the page's own render function (e.g. `render({ts:"t",bots:{},queue:[],reports:[],engine:{jobs:[]},clips_dir:"",work:{active:false,label:"STANDBY",reasons:[]}})`) and read back the banner's className/text, then re-tick. A screenshot of only the live branch proves nothing about the idle styling.

## Verify it renders
Open `http://127.0.0.1:<port>` in the browser tool, wait a few seconds for the first fetch, `capture_screenshot()`, then `vision_analyze` to confirm bot cards + live counts appear (not an offline/error message). Show the user the screenshot + the URL + an embedded `::preview{file="...dashboard.html"}`.

## Pitfalls
- A static HTML snapshot is not "live" - the page must poll a running `/state` endpoint; start the server as a background daemon.
- The embedded preview frame may sandbox `fetch`; always also give the direct browser URL as the guaranteed-live view.
- Long pages: bot cards render above the fold; engine/queue/reports need scrolling - say so rather than claiming they are missing.
- HTML is read per request, Python is not: editing `dashboard.html` needs only a reload; editing `dashboard.py` needs a server restart before `/state` reflects it.
- Resolve relative config paths (e.g. `company.db`) against the project root, not the process CWD - a server started elsewhere imports fine then fails every request with `sqlite3.OperationalError: unable to open database file`.
- Restart the server by PID, identified from `Get-CimInstance Win32_Process` CommandLine. `taskkill //F //PID` is mangled by MSYS flag conversion - use `powershell -NoProfile -Command "Stop-Process -Id <pid> -Force"`. Confirm exactly one server process remains, and that the port still answers `/` with 200 and `/state` with JSON.

## Persistent desktop shortcut (plugin button)

The user may want a click-to-open button in the app itself (e.g. under Sessions / scheduled jobs), not just a chat widget. Ship a desktop plugin (SDK details: hermes-agent `references/desktop-plugins.md`):
- Register a small pane docked under the Sessions pane: `area:'panes'`, `data:{ placement:'left', dock:{ pane:'sessions', pos:'bottom' }, height:'56px' }`, rendering a button. Add a `statusBar.right` chip as an always-visible fallback.
- The button calls `ctx.os.openExternal('http://127.0.0.1:<port>/')`. Capture `ctx` in `register(ctx)` and pass an `onOpen` closure into the component (handlers read it imperatively, not from a render closure).
- Write to `$HERMES_HOME/desktop-plugins/<id>/plugin.js` (folder name == id); the app hot-reloads within seconds. Fallback: Ctrl/Cmd+K -> "Reload desktop plugins".
- Verify syntax before it loads: copy plugin.js to a `.mjs` and `node --check` it. Use plain `jsx()` calls (no JSX syntax); import only `@hermes/plugin-sdk`, `react`, `react/jsx-runtime`; style with theme vars, never hardcoded colors.
- You cannot see the app's rendered UI from the agent side: verify file + syntax + server HTTP 200, then ask the user to confirm the button appears (and to reload if not). Do not claim it rendered without their confirmation.
