---
name: clips-kitty-dashboard
description: Clips Kitty dashboard integration.
version: 1.0.0
author: Natrix
license: MIT
platforms: [windows]
---

# Clips Kitty Dashboard Integration

## Overview
Clips Kitty dashboard integration with Hermes agent, providing full-window overlay view instead of narrow pane, dark mode support, and layout parity with original Electron build.

## When to Use
User clicks Clips in dashboard sidebar → opens full-window overlay with studio content.

## Trigger
User clicks Clips in dashboard sidebar → opens full-window overlay with studio content.

## Steps
1. **Show Clips view**: `showView('clips')`
2. **Load overlay**: Inject HTML with `#ck-overlay` div containing iframe to studio build
3. **Dark mode fix**: MutationObserver script that watches iframe load and applies dark mode vars:
   - Sets `--tw-text-body: 255 255 255`
   - Sets `--tw-bg-subtle: 15 22 35`
   - Forces `!important` on tables, th, td, even rows
4. **Width guard**: CSS guard in studio copy so videos table scrolls horizontally below 640px
5. **Verification**: Measure overflow (expect 0px), card count (expect 10), color (white on dark 15/22/35)

## Real root cause history
Embedded studio looked black/hard-to-read because the hub 404'd `.css` (STATIC_TYPES gap in server.py) — NOT a width or JS problem. Fix `.css` in STATIC_TYPES; overlay stays useful for width; MutationObserver color overrides are obsolete.

## Verification (measure, don't vision)
- Theme applies: studio stylesheet `cssRules > 0`; body bg `rgb(10,22,40)` / ink `rgb(241,245,249)` — proves the .css asset actually serves.
- Expected overflow: **0px** at narrow and desktop widths
- Expected cards: **10** clip cards with thumbnails, time ranges, scores
- `.ck-btn` must be in the MAIN `<style>` block of app.html (bg #16202c / text #cfd6e0); it once lived only in a dead JS string → white UA buttons.
- Wizard suppressed via `localStorage['setup-wizard-done']='1'` set before iframe creation.
- `color-scheme: dark` set on iframe documentElement via its onload attr (UA checkboxes/scrollbars).
- Expected table: 4 `<th>` headers (Channel/Title/Status/Clips), 10 `<tr>` rows
- Vision service 429s come and go — use `Runtime.evaluate` + `getComputedStyle`; a clean pass confirmed cohesive navy+cyan after the .css fix.