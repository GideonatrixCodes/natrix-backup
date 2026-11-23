# Local browser verification recipes

Proving a rendered local site actually works when eyeballing isn't available.
Companion to the `web-3d-showcase` skill; also useful for any headless web check.

## Serve + bundle

- Run `python -m http.server <port> --bind 127.0.0.1` with `background=true`;
  health-check with `curl -sI` on index, JS, vendor and asset paths first.
  `file://` breaks fetches/modules — always serve.
- If a page shows `Failed to fetch dynamically imported module` for a URL that plain
  `fetch()` retrieves fine (same origin!), stop debugging the server: bundle the app —
  `npx esbuild app.js --bundle --minify --format=iife --target=es2020 --outfile=vendor/bundle.js`
  — and load it with `<script src="vendor/bundle.js" defer></script>`. Classic
  scripts bypass the module-instantiation failure entirely.

## Screenshots that come back blank

- Occluded/background tabs pause `requestAnimationFrame`: the first capture can be an
  unpainted canvas. Pump `capture_screenshot()` 2–3 times with short sleeps before
  judging a render failure.
- `capture_screenshot()` reuses ONE temp path per harness session — copy/rename
  after each capture or later shots silently overwrite earlier ones.
- Never schedule post-load mutations (scene swap, UI update) inside
  `requestAnimationFrame` callbacks for headless checks; call them directly from the
  load callback. rAF is for the render loop only.
- Poll app state instead of sleeping fixed amounts: wait until the expected UI/state
  appears (throttled profiles can take tens of seconds per asset load).

## When vision tools return no transcript

Verify renders numerically with PIL (`pip install pillow`):

- unique color count (>1k ⇒ something rendered, not a black frame)
- subject-region hue fractions (red/green/blue/cream masks) prove a specific car/paint
- blown-pixel fraction in the subject region:
  `lum = (299*r + 587*g + 114*b)//1000`; flag `lum >= 245`; target <= ~1% for PBR scenes
- frame-to-frame diff % via `ImageChops.difference` histogram proves motion/turntable
- ASCII maps for composition you can actually read: downsample to ~110x45, map
  luminance to `" .:-=+*#%@"`, plus a separate red-paint mask layer

## Interaction assertions

- Expose state on `window` (e.g. `__showroom.current`, `.paints`) and click via
  `js('document.querySelector(sel).click()')`, then assert the state changed.
- Prefer asserting material/state values over pixel hue thresholds — hue tests are
  sensitive to camera angle and lighting; state tests are exact.
