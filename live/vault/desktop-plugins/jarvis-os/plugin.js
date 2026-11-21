/**
 * Jarvis OS — the GideoNatrix dashboards INSIDE the Hermes desktop app.
 *
 * Replaces "open a browser URL" with first-class app pages: an Office page
 * (the Agents Office + Clips Kitty windows, hub :8768) and a Clips page (the
 * clips-company dashboard, :8766), mounted as sidebar-nav routes in the
 * workspace pane. Plain ESM, jsx() calls only, @hermes/plugin-sdk surface.
 */
import {
  PALETTE_AREA,
  ROUTES_AREA,
  SIDEBAR_NAV_AREA,
  host,
  haptic
} from '@hermes/plugin-sdk'
import { jsx, jsxs } from 'react/jsx-runtime'

const ID = 'jarvis-os'

const PAGES = [
  {
    path: '/dashboard',
    label: 'Dashboard',
    codicon: 'dashboard',
    title: 'GideoNatrix OS',
    url: 'http://127.0.0.1:8768/app.html',
    hint: 'GideoNatrix OS — your dashboard. Its Clips tab opens the Clips Kitty review UI.'
  }
]

function DashboardFrame({ page, onExternal }) {
  return jsxs('div', {
    className: 'flex h-full flex-col gap-2 p-2',
    children: [
      jsxs('div', {
        className: 'flex items-center gap-2 text-xs',
        style: { color: 'var(--ui-text-secondary)' },
        children: [
          jsx('span', { children: page.hint }),
          jsx('span', { style: { flex: 1 } }),
          jsx('button', {
            type: 'button',
            onClick: () => { haptic('tap'); onExternal(page.url) },
            className: 'rounded border px-2 py-0.5',
            style: {
              borderColor: 'var(--ui-stroke-secondary)',
              color: 'var(--ui-accent)',
              background: 'transparent',
              cursor: 'pointer'
            },
            children: '↗ open in browser'
          })
        ]
      }),
      jsx('iframe', {
        key: page.path,
        src: page.url,
        title: page.title,
        style: { flex: 1, border: 'none', borderRadius: '8px', background: 'transparent' }
      })
    ]
  })
}

export default {
  id: ID,
  name: 'Jarvis OS',
  register(ctx) {
    const openExternal = (url) => { try { ctx.os.openExternal(url) } catch (e) {} }

    PAGES.forEach((page, i) => {
      ctx.register({
        id: 'jarvis-os-route-' + page.path,
        area: ROUTES_AREA,
        order: 100 + i,
        data: { path: page.path },
        render: () => jsx(DashboardFrame, { page, onExternal: openExternal })
      })
      ctx.register({
        id: 'jarvis-os-nav-' + page.path,
        area: SIDEBAR_NAV_AREA,
        order: 100 + i,
        data: { path: page.path, label: page.label, codicon: page.codicon }
      })
      ctx.register({
        id: 'jarvis-os-cmd-' + page.path,
        area: PALETTE_AREA,
        order: 100 + i,
        data: {
          title: 'Jarvis OS: ' + page.label,
          run: () => { haptic('tap'); host.navigate(page.path) }
        }
      })
    })

  }
}
