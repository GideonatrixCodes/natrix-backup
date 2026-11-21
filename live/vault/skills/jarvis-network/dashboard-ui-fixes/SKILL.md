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

### Fix
Inject a `MutationObserver` script into `app.html` that watches for the Clips overlay iframe to load, then inside the iframe's document:
1. Set Tailwind CSS variables: `--tw-text-body: 255 255 255` and `--tw-bg-subtle: 15 22 35`
2. Create a `<style>` block with `!important` rules for tables, th, td, and even rows
3. Disconnect observer after first run

### Verified results (from recent fix)
- `color: rgb(255,255,255)` (white)
- `backgroundColor: rgb(15,22,35)` (dark blue-gray, matches original Electron)
- 0px horizontal overflow
- 10 clip cards rendering correctly

### App.html changes
- Add `data-theme` attribute to `<html>` tag
- Inject script before `</body>` (or after `ck-host` div) that creates the observer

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