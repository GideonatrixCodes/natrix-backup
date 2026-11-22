---
name: dashboard-ui-fixes
description: Dashboard UI fixes.
version: 1.0.0
author: Natrix
license: MIT
platforms: [windows]
---

# Dashboard UI Fixes

## When to Use
Embedded iframes in dashboard need dark mode support and width guards.

## Dark Mode for Embedded Iframes

### Problem
Clips Kitty iframe rendered with `color: rgb(0, 0, 0)` (black) on `backgroundColor: rgba(0, 0, 0, 0)` (transparent), making text hard to read in dark-themed dashboard.

### Real fix (this session)
The embedded studio looked black because the hub 404'd `.css` (STATIC_TYPES gap in `server.py`). The `.css` asset was blocked from the allowlist, so the embedded app had zero author CSS — browser UA defaults over the dark backdrop. **Fix**: add `".css": "text/css; charset=utf-8"` to `STATIC_TYPES` in `jarvis-network/server.py`, then restart the hub listener. After this, the stylesheet serves 200/text/css and the iframe immediately picks up the author rules.

### Previous band‑aid (preserved for reference)
Injecting a `MutationObserver` script that watches iframe load and sets `--tw-text-body: 255 255 255` / `--tw-bg-subtle: 15 22 35` still works as a fallback when the .css asset cannot be served, but it is no longer the primary approach.

### Verified results (from this session, after .css fix)
- `color: rgb(255,255,255)` (white)
- `backgroundColor: rgb(10,22,40)` (navy, matches `--canvas`)
- 0px horizontal overflow
- 10 clip cards rendering correctly

### App.html changes (only if .css cannot be served)
- Add `data-theme` attribute to `<html>` tag
- Inject script before `</body>` (or after `ck-host` div) that creates the MutationObserver fallback
- Set `color-scheme: dark` on the iframe's `documentElement` via its `onload` attr for UA checkboxes/scrollbars

## Narrow-Width Guard

### Problem
Studio videos table overflowed container below 640px, causing 90px horizontal spill and broken layout.

### Fix
Inject CSS rule into served studio copy:
```css
@media (max-width: 640px) {
  table.w-full { display: block; overflow-x: auto; white-space: nowrap; }
}
```

### Verified results
- 0px overflow at 401px viewport width
- Cards still laid out in single row with horizontal scroll available

## Vision Rate-Limit Handling

### Problem
Vision analysis service returns HTTP 429 after ~30 calls per session; switching models doesn't override shared rate limit.

### Fix
Always use programmatic DOM measurements instead of vision for layout verification:
- Use `Runtime.evaluate` + `getComputedStyle` to measure elements
- Capture screenshots with `capture_screenshot()` if visual confirmation needed
- Retry vision after off-peak hours if absolutely required

### Verified alternatives
- Programmatic overflow measurement via `Runtime.evaluate`
- `capture_screenshot()` for visual docs (when vision available)
- `cdp('Emulation.setDeviceMetricsOverride')` for width-controlled snapshots