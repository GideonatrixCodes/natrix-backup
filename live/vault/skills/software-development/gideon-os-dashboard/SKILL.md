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
- Agents Office module: `jarvis-network/starnet-office/` (canvas renderer
  `starnet-office.js`, mount `office-picker.js`, data `level.json`/`props.json`/
  `roster.json`/`bot-desks.json`). The hub also owns `/bots`, `/office/apps`,
  `/office/desks`, `/office/market` and MUTATES those office data files itself
  (`ensure_desks` writes `bot-desks.json`, and appends desks to `level.json`
  when the office is full) — so never leave two hub instances round-robinning
  :8768 while that self-heal runs, or both will place a desk. Full integration
  map: `reverse-engineer-and-port` -> `references/starnet-office-port.md`.
- Palette variables, the full-screen pink/holographic overlay rules, and how to
  neutralize them: `references/styling-and-overlays.md`.

## Restart rules
- server.py edits: :8768 can hold SEVERAL live `server.py` instances at once
  (a watchdog-spawned copy plus manual relaunches all bind the same port), so
  requests round-robin between OLD and NEW code and a probe reads as "my edit
  never deployed". Identify every listener by CommandLine BEFORE killing, then
  reduce to exactly one:
  `powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object
  { $_.CommandLine -like '*jarvis-network*server.py*' } | Select-Object
  ProcessId,ParentProcessId,Name,CommandLine | Format-List"`
  `powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 8768 -State
  Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"`
  Confirm with the NEW endpoint's body, not process death.
- Ownership: `jarvis-network/watchdog.py` (interpreter `D:\OmniVoice\.venv\Scripts\pythonw.exe`)
  holds a TCP LOCK on **8769** and respawns `server.py` whenever `/health` stops
  answering. If 8769 is open a watchdog already owns the hub — a hand-launched
  `python server.py` only becomes a SECOND listener (round-robin + background-shell
  exit 127), it does not take over. Check 8769 and the listener list before starting
  anything; never run a raw duplicate alongside the watchdog.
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
- Vision-analyze (image reading) can be 429-limited for long stretches, and it also
  MISSES faint effects it is not prompted for — it answered "no pink overlay" while
  full-screen pink rules were live. Never settle a "did it change visually" question
  on vision alone: MEASURE. Recipe — screenshot before and after, then per PNG take the
  mean RGB over dark pixels (`luminance < 45`) and report `R-B`; ~1/255 is imperceptible,
  +5..+11 is a visible cast. Diff the numbers and state the delta. Use programmatic
  layout measurement (scrollWidth vs clientWidth, element rects) when vision is
  unavailable.
- Hermes SNAPSHOTS served pages into its own scratch cache. After any app.html edit,
  delete `%LOCALAPPDATA%\hermes\cache\scratch\dash8768.html` and load with a
  `?cb=`/`?v=` cache-buster, or the iframe keeps rendering pre-edit markup while your
  disk and curl checks all pass — the user then reports "you didn't remove anything"
  and it is the cache, not the edit.
