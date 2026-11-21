# In-app dashboard surfaces (Hermes desktop plugins)

Goal: the user's loopback dashboards appear as first-class pages inside the
Hermes desktop app — sidebar rows, palette commands, statusbar chips — with
no `openExternal` browser tab for first-party surfaces.

## Layout
- Plugins: `%LOCALAPPDATA%/hermes/desktop-plugins/<id>/plugin.js` (+ optional
  `.hermes-package.json`). `<id>` must equal the folder name.
- Plain ESM loaded uncompiled: use `jsx()` / `jsxs()` from `react/jsx-runtime`,
  never JSX syntax; import UI primitives and areas from `@hermes/plugin-sdk`
  only. React hooks are available (`useState` etc.).
- Saving the file hot-reloads the plugin within seconds — iterate by editing,
  then capture; no app restart, no build step.

## Minimal working shape (verified pattern)
Current shape is ONE `/dashboard` entry pointing at the full dashboard; Clips lives as a
dashboard tab, not its own route. Status-bar chips were removed at the user's request — keep
Hermes chrome minimal.
```js
import { PALETTE_AREA, ROUTES_AREA, SIDEBAR_NAV_AREA, host, haptic }
  from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

const PAGES = [
  { path: '/dashboard', label: 'Dashboard', codicon: 'dashboard',
    title: 'GideoNatrix OS', url: 'http://127.0.0.1:8768/app.html',
    hint: 'GideoNatrix OS — your dashboard.' },
]

function Frame({ page, onExternal }) {
  return jsxs('div', { className: 'flex h-full flex-col gap-2 p-2', children: [
    jsxs('div', { className: 'flex items-center gap-2 text-xs', children: [
      jsx('span', { children: page.hint }),
      jsx('span', { style: { flex: 1 } }),
      jsx('button', { type: 'button', onClick: () => onExternal(page.url),
        children: '↗ open in browser' }),
    ] }),
    jsx('iframe', { key: page.path, src: page.url, title: page.title,
      style: { flex: 1, border: 'none', borderRadius: '8px' } }),
  ] })
}

export default { id: 'jarvis-os', name: 'Jarvis OS', register(ctx) {
  const openExternal = (url) => { try { ctx.os.openExternal(url) } catch (e) {} }
  PAGES.forEach((page, i) => {
    ctx.register({ id: 'x-route-' + page.path, area: ROUTES_AREA, order: 100 + i,
      data: { path: page.path }, render: () => jsx(Frame, { page, onExternal: openExternal }) })
    ctx.register({ id: 'x-nav-' + page.path, area: SIDEBAR_NAV_AREA, order: 100 + i,
      data: { path: page.path, label: page.label, codicon: page.codicon } })
    ctx.register({ id: 'x-cmd-' + page.path, area: PALETTE_AREA, order: 100 + i,
      data: { title: 'Jarvis OS: ' + page.label,
               run: () => { haptic('tap'); host.navigate(page.path) } } })
  })
} }
```

## Rules learned the hard way
- Route pages mount in the workspace pane; `host.navigate(path)` is the way
  buttons/chips open them. `ctx.os.openExternal` is for genuinely external
  links only — the standing user preference is one integrated app.
- Chips go to `statusBar.right` with an `order`; keep ids unique per plugin.
- The iframe needs no special SDK component; a plain element works. If a page
  sets COOP/COEP or X-Frame-Options, fall back to the external button.
- Existing shortcut plugins that still call `openExternal` can stay as a
  fallback; add the in-app route rather than deleting the old path.

## Verification (vision often rate-limited)
1. Save plugin -> wait ~5 s -> `computer_use` capture `app='Hermes Agent.exe'`
   `mode='ax'`: the new sidebar BUTTON labels prove registration.
2. Click the nav element (element index from the same capture; window targets
   go stale if the app restarts — re-capture before clicking). Background
   delivery reports "effect not verified": treat it as delivered-but-unproven.
3. Confirm the page mounted by AX/DOM reads (workspace tab/iframe presence),
   not by re-clicking. Use `vision_analyze` on the capture only after the 429
   cooldown clears; numeric/DOM probes come first.
