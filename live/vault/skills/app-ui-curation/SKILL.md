---
name: app-ui-curation
description: Curate the user's desktop-app UI (GideoNatrix OS).
version: 1.1.0
author: GideoNatrix
license: MIT
hermes:
  tags: [dashboard, ui, curation, personal-os]
  related_skills: [hermes-agent]
---

# app-ui-curation

## When to Use
- A dashboard region marked on a screenshot must be removed, moved, or replaced.
- A widget must be styled to match the holographic theme (colors, font, hover, scan-lines).
- A layout port needs moving a widget between zones.
- A future slot must be left for content not yet decided.
- A dashboard network node shows INACTIVE and must be brought back.
- Dock button icons must be swapped for user-supplied images (native-input PNGs named after the dock item).
- Agents Office behaviour is wrong: bots sit/float on furniture or bare floor, don't go to their desk when working, don't stay there, desks don't open anything when clicked.

## Trigger
- Remove a labelled region (sidebar, pills, panel); move a widget between zones; replace a control set.
- "Make X holographic" / "give X the clock-and-weather colors, hover, and cyberpunk font".
- "Replace the <name> icons with these images" / "also replace the <name> one" — image files are named after the dock item.
- Add a reserved future-content slot where nothing is decided yet.
- Hub /state reports a node INACTIVE while the others are active.
- Any edit to jarvis-network/app.html CSS or JS touching layout or DOM hooks.
- The orb / status chip reads IDLE while bots or Hermes sessions are actually working.

## Procedure (in order)
1. Read, do not guess: paginate read_file until you have exact markup around the region.
2. Locate the labelled region with vision_analyze (outline colour + zone -> elements).
3. Back up first: cp app.html app.html.bak-<timestamp>.
4. Edit: patch() exact old_string incl. the next line as context; single-line deletes without context fuzzy-match wrong spans. app.html is one ~115KB file and read_file returns a head+tail window with the MIDDLE OMITTED, so a python scan that reports a line missing usually means it sits in that omitted middle — re-read with offset/limit around the region, or do byte-exact replacement in a small script run by the native interpreter (open with newline="" to keep CRLF, assert the match count is 1, then write). If patch() rejects with escape-drift on JS \u{...} sequences, anchor old_string on the escape-free text beside them. For holographic styling use the tokens + recipe in references/holo-styling.md.
5. **Full-window overlay: if the Clips region must breathe full width, append the overlay HTML/JS to app.html (inject `#ck-overlay` fixed-position div with close/desktop-app buttons, and update `loadClips()` to toggle it). Verify served markup with `curl -s http://127.0.0.1:8768/ | grep -c '<overlay pattern>'` and `node --check` both inline script blocks. Reload the harness (Ctrl+R) to apply.
6. Verify served markup: curl -s http://127.0.0.1:8768/ | grep -c '<pattern>' (patterns in references/verify-markup.md).
7. Visual proof: load the app in the harness (new_tab http://127.0.0.1:8768/), read getComputedStyle for color/font/border/transform (ground truth), force :hover via CDP, screenshot. After any JS edit confirm typeof window.tBrain / setJarvisState are defined. Recipe in references/verify-markup.md; user screenshots corroborate.
8. Report: region removed, what moved, slot left, evidence, reload (Ctrl+R) to apply.

## Always-on rules
- Delivery: high energy — humour, creativity, positivity, inspiration.
- Honesty charter: no fabricated results; every UI claim backed by real read-back.
- No create/post/pay until real keys in config/.env.
- Secrets only in .env.
- Content must fit INSIDE its card/panel border — the user rejects text clipped at or spilling over an edge. Wrap status/error/skill lines (`overflow-wrap:anywhere`), never `white-space:nowrap` + ellipsis; give cards `min-width:0;word-break:break-word` and let stat rows `flex-wrap`. Verify with the overflow probe in references/verify-markup.md.
- **Narrow-width guard**: inject `@media (max-width: 640px) { table.w-full { display: block; overflow-x: auto; white-space: nowrap; } }` into the served studio copy so the videos table scrolls horizontally below 640px instead of breaking the page. Always verify the guard with `cdp('DOM.getBoxModel', backendNodeId=n)` on the table element at the user's real width, not only the harness viewport.
- State-mutating dashboard features (reset / clear / delete): expose as a POST endpoint, never GET; gate the UI behind `confirm()`; and prove the write path with a throwaway row (insert a fake-bot task -> POST -> row gone -> counts restored) — never test a destructive endpoint against real history.
- Prefer a PER-ITEM destructive control over one global "clear all". The user rejected a single global wipe button ("every bot to have its own button. not one button clearing all"), and a global wipe left loaded in a live window is one accidental click from total loss. If a global action is ever required, it must be a deliberate, separately-confirmed choice.
- Surfaces that show WORK must show its LIVE internals by default — the user's standing requirement is "see everything that happens": per-item progress (bar + stage label + percent), click-through to raw logs, and explicit controls for the state gate (e.g. queue start/pause). A panel that only reports final status (done/failed) reads as broken to them even when healthy.
- Never bury a gate the user must operate. If the system pauses work by design (queues, shifts), the surface must say so and carry the control next to the list — "nothing happening" complaints are usually a hidden gate, not a fault. Make the control's real state visible from server truth (read the flag/state), never from a remembered label.

## OmniVoice power toggle (topbar VOICE chip)
- Topbar `#voicetoggle` button → POST /voice-toggle; GET /voice-state reports {on, up, paused}. OFF writes `D:/OmniVoice/VOICE_OFF` and kills EVERY process whose cmdline matches omnivoice_server (binders AND still-loading ones); ON only clears the flag.
- SINGLE-SPAWNER rule: only omnivoice_watchdog.py may Popen the voice server. If the toggle also spawns, it races the watchdog: a pre-spawned still-loading zombie binds 8767 AFTER an OFF kill and looks like a failed toggle/respawn. Watchdog re-checks the pause flag immediately before start() and sleeps 90s after starting (model load ~30-60s).
- After patching the watchdog FILE, kill the running watchdog process and relaunch it — running Python keeps old code in memory.
- PowerShell process-kill patterns must not self-match: use 'omnivoice_serve[r]' style bracket tricks, else Get-CimInstance matches the invoking shell's own cmdline and kills it mid-command.
- showView() must update only #title's first TEXT NODE, never textContent — textContent wipes the workmode + voice chips on every view switch.

## In-app surfaces: Hermes desktop plugins (replaces browser URLs)
The user wants the dashboards INSIDE the Hermes desktop app, not opened as browser tabs. Desktop plugins live in `%LOCALAPPDATA%/hermes/desktop-plugins/<id>/plugin.js` (plain ESM, jsx()/jsxs() calls, imports only from `@hermes/plugin-sdk`, `react`, `react/jsx-runtime`), hot-reload within seconds of saving — no restart. Recipe + SDK surface actually used: `references/desktop-plugin-surfaces.md`.
- Register full-page surfaces with `ROUTES_AREA` (`data:{path}`) + a `SIDEBAR_NAV_AREA` row (`{path,label,codicon}`) + optionally `PALETTE_AREA`; navigate with `host.navigate(path)` from buttons/chips. Do NOT reach for `ctx.os.openExternal(url)` for first-party dashboards — that is the browser-URL behaviour the user replaced. Sidebar consolidation is a PAGES-array edit in desktop-plugins/jarvis-os/plugin.js (one entry -> ROUTES + SIDEBAR_NAV + PALETTE registrations); the current shape is a single `/dashboard` route with Clips living as a dashboard tab, not its own route — do not re-add per-app sidebar routes without asking. Status-bar `statusBar.right` chips are REMOVED by user preference ("we dont need them"): the Jarvis Shortcuts plugin (clips-dashboard-button) was deleted outright after its chips came out — keep Hermes chrome minimal and put surfaces INSIDE the dashboard instead of stacking sidebar rows/chips for every app.
- The Clips tab does NOT embed the review dock anymore: it calls `GET /launch?app=clips`, a server-side ALLOWLISTED launcher endpoint that spawns the real Clips Kitty Electron binary detached. A browser page cannot spawn a desktop process (`window.open(file://)` is popup-blocked in the Hermes webview and `require('child_process')` is unavailable), so the hub must do it. Recipe: `references/native-app-launcher.md`.
- Embed a local dashboard page in a route with a plain `<iframe src>`; keep a small bar with an "open in browser" fallback via `ctx.os.openExternal`.
- The user's "Clips Kitty" desk-click target is the REVIEW dock `app.html?dock=clips`: manual intake (`+ link` → `POST /jobs`, `+ file` → `POST /videos/local` full Windows path), live ACTIVITY panel (`GET /jobs` ~8 s) with click-through to per-job log tails and `POST /jobs/{id}/retry`, ▶ watch in a modal player before anything goes out, ⬆ upload = `POST /clips/{id}/publish`, per-clip auto-upload checkbox + a 25 s interval. Writes go through `/ckx` (POST proxy), reads stay on `/ck`. Verify empty-state honesty: when the engine has no rendered clips the dock must SAY so, never show stale/placeholder rows. Endpoint-by-endpoint recipe: `clips-company-workflow` skill → `references/clips-pipeline-console.md`.
- Verify without vision when the backend is throttled: `computer_use mode='ax'` shows registered sidebar buttons/labels; clicks deliver "unverified" in background mode, so confirm state via DOM/AX reads instead of repeating the click.

## Hermes desktop theming (make Hermes LOOK like the dashboard)
Skins are YAML under `%LOCALAPPDATA%/hermes/skins/<id>.yaml` (colors map: background, ui_accent/banner_accent/ui_tool, ui_primary/ui_text/ui_label, ui_thinking, ui_ok/warn/error, status_bar_*, syntax_*, completion_menu_*; plus branding + tool_prefix). Author a new file rather than editing the active one, then set `display.skin: <id>` in config.yaml (backup first); the desktop applies it on reload/restart — the CLI `hermes config set display.skin <id> --force` works too. Lift the palette from the target screenshot (dark blue-black canvas + light-blue primary + gold highlights is the current GideoNatrix OS home look). Layout itself (dock/rail arrangement) is NOT skin-restylable — tokens only.

## Common pitfalls
- After ANY inline-JS edit (patch() or a scripted byte-replacement), extract every `<script>` block and `node --check` each before calling it done. An unclosed brace, or a literal `\n`/`\t` leaking from an escaped Python replacement string, syntax-errors the WHOLE block — every global it defines becomes undefined and the page dies silently while the HTML looks fine. Recipe + exact commands: `references/verify-markup.md`. Scan for control-char pollution with `grep -F '\n' app.html`: legitimate hits are `'\n'` INSIDE JS string literals; a `\n` right after a `;` outside a string is the artifact.
- Editing an `if/else if/else` chain can hoist a `const` out of its `else{}` scope — still VALID syntax, but every call throws ReferenceError at runtime and all tabs die with no syntax error, so `node --check` will NOT catch it and neither will `typeof window.tBrain`. Exercise each target after branch edits: `showView('<v>')` for every view id, assert `.classList.contains('on')`, and check the console for thrown errors. When deleting a line, check whether it carries a `}`/`)`/`;` belonging to an outer scope and re-add it on the preceding line.
- Replacing a named JS function can leave a SECOND definition of it later in the file: function declarations hoist and the LAST one wins, so the page keeps executing the OLD body while the edited file looks correct. After inserting/replacing a named function, `grep -c 'function <name>' app.html` must be 1, and confirm the LIVE version on the served page (`js("<name>.toString().slice(0,120)")`) instead of trusting the edit.
- The Dashboard network node is a real service on port 8766 (clips-company/scripts/dashboard.py — note the scripts/ subdir), separate from the main app on 8768. If hub /state shows dashboard INACTIVE while others are active, that service died; relaunch `C:/Users/GideoNatrix/AppData/Local/Python/pythoncore-3.12-64/python.exe C:/Users/GideoNatrix/clips-company/scripts/dashboard.py 8766` and re-check /state until active==total.
- Guard removed-node JS reads with `if(!el)return` BEFORE the fetch instead of deleting the handler — the polling loop keeps running and must no-op when its element is gone.
- Dock mode `?dock=bots`: the panel is two-column (scene left, rail right) and the canvas fills its column, so the picker is no longer stacked below a `calc(100vh - 330px)` canvas. Still measure/screenshot the FULL page before claiming the view renders — a viewport-only capture reads as "no picker" when the grid is further down or the window is narrow.
- browser_exec wrapper code: ONE line, ';'-separated; multi-line bodies and nested js() quotes throw SyntaxError.
- Read structured values out of the page as `js("JSON.stringify((() => { ... })())")` and `json.loads` the result. js() returns a PYTHON-repr string, and `ast.literal_eval` rejects it on some payloads (a dict of floats is the usual failure), so a probe that parses silently throws instead of returning data.
- Write scratch files to the Hermes scratch dir, never a bare /tmp on this host (native programs cannot read it).
- The harness tab can land on the bot roster page; explicitly new_tab to http://127.0.0.1:8768/ and confirm document.title before quoting its DOM as the dashboard.
- "My dashboard" is ambiguous — confirm the surface before editing. 8768 is jarvis-network (main OS dashboard: server.py + app.html); 8766 is the clips-company dashboard (clips-company/scripts/dashboard.py + dashboard.html) with its own `/state` `work` key. Editing the wrong one leaves the user staring at an unchanged screen.
- The orb's auto state is driven by a polling loop in app.html, not by the server, so its busy source must cover EVERY real activity stream — clips bot tasks, engine jobs, AND live Hermes/dashboard sessions (`/api/sessions` `last_active` inside a window, excluding hidden/cron/internal). A subset (e.g. bots only) reads IDLE while the user is actively chatting. The computed signal is server.py `work_mode()` behind `GET /work`; keep the client polling that, not a hand-rolled subset.
- The Hands dock button opens an iframe to HOLO, a separate stdlib server on port 4890 (C:/Users/GideoNatrix/holo/server.py, page holo.html, notes folder in holo.json = the Obsidian vault). If Hands "doesn't work": (1) HOLO is probably not running — start it with the pythoncore-3.12-64 interpreter; (2) if /api/notes returns [], its loader only scanned the vault root non-recursively — patched 2026-11-20 to os.walk recursively (skipping skills/plugins/desktop-plugins/assets/vendor/state) with a sample-notes fallback.
- Renaming dock labels: keep the underlying data-v/view ids unchanged (Talk->Home kept data-v=talk; Office->Workflow kept data-v=bots) so showView() and the active-state toggle keep working, and update the TITLES map + topbar #title to match. A sibling subagent may be editing app.html concurrently — re-read before each patch and preserve its additions (e.g. the #workmode span).
- Dock icons are files under jarvis-network/dock/*.png referenced relatively; the server serves subdirectories, so verify delivery with `curl -s http://127.0.0.1:8768/dock/<name>.png | wc -c` (expect the source byte count) — do not assume a parent-dir restriction, and do not use `curl -o <file> -w` (exits 23 on this host).
- Editing the single-file app at ~115KB: read_file truncates the middle, so never conclude a hook/line is absent from a whole-file python scan — re-read with offset/limit or grep the served bytes. patch() also refuses escape-drift when old_string carries JS \u{...} escapes; anchor on neighbouring escape-free text and keep CRLF by writing with newline="".
- server.py is kept alive by watchdog.py (lock port 8769): after ANY server.py edit (new endpoint, handler), kill the PID listening on 8768 — not the watchdog — with `taskkill /PID <pid> /F` (git-bash `kill` does not terminate `pythonw.exe`), and it respawns with the new code within ~15s; confirm /health then exercise the route. Killing the watchdog instead leaves the hub dead until the next logon. A port-listener kill can report success while a STALE pre-edit instance keeps serving (SO_REUSEADDR); never trust the kill — probe the endpoint you ADDED (e.g. curl the new route) and only then claim the new code is live. Resolve the pid with `Get-NetTCPConnection -LocalPort 8768 -State Listen | Select OwningProcess` and kill THAT exact id.
- A loopback service with no CORS headers is unreachable from the dashboard even though curl works. The browser blocks a cross-origin `fetch` from `:8768` to another loopback port unless the target sends `Access-Control-Allow-Origin`; a `vary: Origin` header alone is NOT consent. Diagnose with `curl -D - -o /dev/null -H "Origin: http://127.0.0.1:8768" <target>` and look for the header, not the status code. Fix by proxying same-origin: add a `GET /<x>?path=...` route in server.py that `urllib.request.urlopen`s the target, and point the client at `'/<x?path='+encodeURIComponent(p)`. Keep the READ proxy GET-only and reject traversal EXPLICITLY — dot-dot segments after percent-decoding, backslashes, empty segments. Mutations get their OWN sibling route (`POST /ckx?path=...` in server.py): forward the request method + JSON body via `urllib.request.Request(..., data=body)`, pass the engine's status code AND body through on `HTTPError`, same path guard. Never widen the GET proxy into a general relay. A character-class regex such as
`^[A-Za-z0-9_\-/\.]+$` is a FILTER, not an allowlist: it admits `.` and `/`, so a
dot-dot segment sequence passes it unchanged. Impact stays bounded while the
target host is pinned to loopback and the method is GET, but describe it
accurately and add a real traversal check rather than calling the regex an
allowlist.
- A status poll can resolve before the view it feeds exists. When a component mounts asynchronously and a status endpoint is polled immediately, the first response lands while the component handle is still undefined, so `if(handle) handle.setX(...)` silently no-ops and the view mounts with empty/stale state. Re-apply the state inside the component's own ready callback; do not rely on the next poll interval to repair it.
- Re-applying a live entity list must not carry position across a STATE change. Preserving `px/py` between refreshes is right for continuity (a walking sprite must not snap back), but when an entity's state changed, the preserved position belongs to the old state and the entity renders in the new state at a stale floor position — visibly "sitting on air". Gate the carry-over on `old.state === new.state`.
- A canvas scene driven by requestAnimationFrame FREEZES in a hidden/background harness tab (`document.visibilityState==='hidden'` — Chromium pauses rAF), so "nothing moves" there is a harness artifact, not a bug. Expose a deterministic fixed-step advance on the scene API (`step(ms)` that also paints) and drive that before diagnosing motion.
- When vision_analyze / computer_use vision is rate-limited (429), do NOT stall or report UI claims from an unverified click. Verify through non-vision channels first: accessibility tree (`computer_use mode='ax'`), numeric DOM/state dumps, overflow probes (`scrollHeight === clientHeight` + no descendant exceeds card right/bottom by >1px), and `getComputedStyle` reads. Only retry vision after the stated cooldown. Claim only what a channel actually confirmed.

### Full-window overlay approach (2026-11-21)
- Clicking Clips opens a fixed-position overlay (`#ck-overlay`) using every pixel of Hermes, replacing the narrow-pane embed. Verified: 0px overflow, 10 clip cards laying out at correct aspect ratio, `✕ close` and `↗ desktop app` controls.
- Procedure: (1) inject the overlay HTML + CSS into app.html (see app.html changes mid-session). (2) `loadClips()` creates/updates the overlay and displays it over the current view. (3) `closeClips()` hides it and restores the prior view via `showView('talk')`. (4) The iframe `src` still points at the same Electron build — the overlay just gives it real estate.
- Guard: after any app.html edit, `node --check /tmp/blk0.js && node --check /tmp/blk1.js` on both inline `<script>` blocks before claiming done.
- This approach is ideal when the dashboard pane is constrained (< 640px) and the studio needs full width to render clip cards without horizontal overflow.
- Status-poll rebuilds need MORE than state-gated continuity: a poll that re-runs spawn placement resets every entity to spawn and re-walks. Carry position/path/goal/sit/"at post" forward unconditionally and recompute paths from the carried position; gate only genuinely new state transitions.

## Units handed to future sessions
- Backup file app.html.bak-<timestamp> next to jarvis-network/app.html.
- id="side-slot" inside aside.side is the reserved future-content slot.
# view-clips > #ck-host now hosts the LAUNCH status ("Clips Kitty launched" + relaunch button) driven by GET /launch?app=clips; the earlier <iframe src=/app.html?dock=clips> embedding was replaced at the user's request.
- When vision_analyze is rate-limited (429), fall back to programmatic DOM measurements (overflow width probes via `scrollHeight/clientWidth`, `getComputedStyle` reads for color/font/border) as documented in the common pitfalls — this verification path is now explicit for future sessions.

## References
- references/dashboard-map.md — zones, views, DOM hooks.
- references/verify-markup.md — served-markup + computed-style + CDP hover verification.
- references/holo-styling.md — holographic design tokens + widget recipe.
- references/starnet-office-behavior.md — Agents Office rules: seats vs approach tiles, work persistence, skin-truthful poses, RUN clocks, desk-click routing, step()-based verification.
- references/desktop-plugin-surfaces.md — building Hermes desktop plugins that mount local dashboards as in-app pages (areas, iframe routes, host.navigate, ax-tree verification).
