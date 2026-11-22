---
name: gideon-os-dashboard
description: Use when editing GideoNatrix dashboard / Clips embed.
version: 1.0.0
author: Natrix
license: MIT
metadata:
  hermes:
    tags: [dashboard, clips-kitty, jarvis-network, electron]
    related_skills: [clips-company-workflow, reverse-engineer-and-port]
---

# GideoNatrix OS dashboard & Clips Kitty embedding

## When to Use
Touching `jarvis-network/app.html`, the hub `server.py`, the embedded Clips Kitty studio (`jarvis-network/studio/`), the `/dashboard` sidebar plugin, or engine CORS for it.

## Layout (all verified)
- Dashboard: `C:\Users\GideoNatrix\jarvis-network\app.html`, served by hub `server.py` on :8768 (static files under HERE).
- Real Clips Kitty studio build is copied to `C:\Users\GideoNatrix\jarvis-network\studio\` from `clips-studio-src/ui/out/renderer`. RE-COPY after any `npm run build` in ui/.
- Dashboard Clips tab (`showView('clips')`) opens full-window `#ck-overlay` iframe -> `/studio/index.html`; `↗ desktop app` button calls hub `GET /launch?app=clips` (allowlist; spawns electron.exe detached from ui/node_modules).
- Topbar (`#title` in app.html) carries a `#refreshbtn` pill (↻ REFRESH) left of the VOICE button; it calls `refreshPage()` (spin animation + `location.reload()`). `showView()` only rewrites the topbar's FIRST text node, so buttons after it survive view switches — keep new topbar controls as siblings after that text node.
- Sidebar plugin `~/AppData/Local/hermes/desktop-plugins/jarvis-os/plugin.js` registers a single route `/dashboard`; `clips-dashboard-button` plugin was deleted 2026-11-21 per user.
- Engine :8765 CORS allowlist lives in `clips-studio-src/server/api.py` `create_app()`; hubs :8768/:8766 were added so the studio can call the API cross-origin. `vary: Origin` without ACAO = origin not allowlisted.

## Restart rules
- server.py edits: :8768 can hold SEVERAL live `server.py` instances at once
  (a watchdog-spawned copy plus manual relaunches all bind the same port), so
  requests round-robin between OLD and NEW code and a probe reads as "my edit
  never deployed". Kill EVERY listener, then start exactly one:
  `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8768 -State
  Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"`, then
  relaunch `"C:\Users\GideoNatrix\AppData\Local\Python\pythoncore-3.12-64\pythonw.exe"
  C:/Users/GideoNatrix/jarvis-network/server.py`. Confirm with the NEW endpoint's
  body, not process death. Watchdog revives server.py.
- Engine (api.py) edits: kill :8765 listener pid; watchdog_clipskitty.py revives main.py.
- desktop-plugins/* changes load ONLY at Hermes restart.

## Gotchas (each hit for real)
- app.html is NOT under git. Before ANY design/styling edit, copy it to a dated `app.html.bak-<YYYYMMDD-HHMMSS>` and DIFF against that baseline before claiming a revert worked. A global find/replace (e.g. `re.sub(r'rgba\(240,98,146,[.\d]*\)','var(--pink2)')`) destroys per-occurrence alpha values; reversing it with a blanket replace flattens every value to one alpha and looks "done" while silently changing the whole design. Restore per-occurrence from the baseline by aligning token order.
- Write app.html with `newline=''` on read AND write — text-mode read converts CRLF to LF and a whole-file diff appears (1 erroneous hunk, ~1000 phantom line changes).
- Context compaction erases your own earlier edits: after a long session, do NOT assert "I never changed that / that was the original" from memory. Verify against a baseline file or the session DB (`%LOCALAPPDATA%\hermes\state.db`, table `messages`, `tool_calls` column) first.
- After ANY app.html edit, `node --check` the extracted inline `<script>` blocks; a stray literal `\n` once killed all dashboard JS (every tab dead, dock routes identical).
- Duplicate function definitions: the LAST one silently wins — grep count before believing an edit took effect.
- Dashboard browser JS cannot spawn Electron (`require`/`window.open` blocked in Hermes) — go through the hub `/launch` endpoint.
- Studio index.html CSP permits connect/media/img to `http://127.0.0.1:8765`; iframe is same-origin (:8768), only API calls are cross-origin.
- Verify the SERVED page (`?v=cachebust` + curl), not the disk file; caches lie.
- Vision-analyze (image reading) can be 429-limited for long stretches; fall back to programmatic layout measurement (scrollWidth vs clientWidth, element rects) instead of guessing visuals.
