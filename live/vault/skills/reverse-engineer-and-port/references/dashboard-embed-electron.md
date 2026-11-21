# Embedding a real Electron app's UI into the GideoNatrix dashboard

Goal: the dashboard section shows the DESKTOP app's own UI (same React shell,
same design), not a hand-mimicked panel - with an optional button that still
opens the standalone window.

## Why the naive iframe fails
The Electron renderer hardcodes `API_BASE = 'http://127.0.0.1:8765'` and the
engine sends no `Access-Control-Allow-Origin` for foreign origins (you only see
`vary: Origin`). An iframe on the hub origin therefore gets every API call
CORS-blocked and renders an empty shell. Fix the allowlist, not the iframe.

## Recipe (Clips Kitty / clips-studio as the worked example)
1. **Engine CORS.** In the engine's `create_app()` the existing
   `CORSMiddleware(allow_origins=[...])` list is an ALLOWLIST (Vite dev ports
   only by default). Append the hub origins, e.g.
   `http://127.0.0.1:8768`, `http://localhost:8768`, `http://127.0.0.1:8766`.
   Restart the engine through its watchdog, then prove it:
   `curl -i -H 'Origin: http://127.0.0.1:8768' http://127.0.0.1:8765/videos`
   must return `access-control-allow-origin: http://127.0.0.1:8768`.
2. **Build once.** In the app's `ui/` dir: `npm install` (use
   `--legacy-peer-deps` if the audit/peer resolution stalls), then
   `npm run build` -> `ui/out/renderer/` (`index.html` + hashed `assets/`).
3. **Serve the build from the hub.** Copy `out/renderer/` ->
   `<hub>/studio/`. The hub's static handler serves subdirectories; do NOT
   strip or rewrite the built `index.html` CSP - it already lists
   `connect-src`/`media-src`/`img-src http://127.0.0.1:8765`, which is what
   makes cross-origin API/media legal from the hub origin.
4. **Embed.** Point the section's frame at `<hub>/studio/index.html` and give
   the host container real height (`#host{flex:1;min-height:0}` plus
   `overflow:hidden` on the wrapping view). Verify by counting rendered
   nodes INSIDE `iframe.contentDocument` (same-origin), e.g. clip cards.
5. **Optional desktop-app path.** Browsers cannot spawn processes; add an
   allowlisted endpoint on the hub:
   `GET /launch?app=clips` -> `subprocess.Popen([electron_exe, "."], cwd=<ui dir>,
   creationflags=CREATE_NEW_PROCESS_GROUP|DETACHED_PROCESS, stdio=DEVNULL)`.
   The UI button fetches it; keep the button next to the embedded UI.
6. **Give it width before blaming CSS.** Desktop-class apps are built for
   ~1000px+; a dashboard rail (~280px) can leave the iframe under 500px and
   the layout reads as "broken" when it is merely starved. Measure
   `iframe.contentDocument.documentElement.scrollWidth - clientWidth` at
   2-3 viewport widths (`Emulation.setDeviceMetricsOverride`); nonzero
   overflow at small widths with clean rendering at large widths = width
   starvation, not a bug. Fix by reclaiming room: a focus mode toggled FROM
   the view-switch function that hides the host rail while the section is
   open (`document.body.classList.toggle('focus-<x>', v==='<x>')` +
   `body.focus-<x> .side{display:none}`) - toggling it there guarantees it
   resets when the user switches views.
7. **Narrow-pane guard.** For panes that stay narrow, inject a small
   `<style>` into the SERVED COPY of the app's `index.html` (not just a
   wrapper): `@media (max-width:640px){ table.w-full{display:block;
   overflow-x:auto; white-space:nowrap} }` - wide tables scroll internally
   instead of pushing the document wide. Re-inject after every re-copy.

## Pitfalls
- `vary: Origin` WITHOUT `access-control-allow-origin` means "origin not in the
  allowlist" - do not read it as CORS being enabled.
- After rebuilding the Electron app, re-copy `out/renderer/` into the hub's
  `studio/` dir or the dashboard keeps showing the previous build.
- Electron's own packaged mode loads `out/renderer/index.html` via
  `win.loadFile`; that is irrelevant to the browser embed - only steps 1-4
  matter there.
- Restarting either server: confirm the killed PID owned the port AND check
  its CreationDate/CommandLine; watchdogs revive `server.py` / the engine, but
  a stale listener keeps serving old code if the kill missed.
- "The design is broken" on an embedded app is a MEASUREMENT claim first:
  compute horizontal overflow at the real pane widths before editing any
  component CSS - an app squeezed by a fixed host rail overflows exactly
  like a broken stylesheet, and the cure is room + one scroll guard, not a
  redesign.
