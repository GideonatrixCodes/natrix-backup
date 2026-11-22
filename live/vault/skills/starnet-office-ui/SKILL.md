---
name: starnet-office-ui
category: ui
description: Build-mode UI parity with StarNet office.
---
# starnet-office-ui

Skill covers build-mode UI parity with StarNet office.

## Dock mode toggles
- Three top-level sections: **characters**, **build**, **presets**, **flow** (toggle from dock header)
- `setMode(m)` / `applyMode()` / `renderPresets()` exposed via `window.StarnetOffice`
- Mode persistence in `S.mode`; `S.buildOn` / `S.flowOn` drive canvas callbacks

## Five library tabs
- **Props** — search box over tier/category shelves (⚙ SYSTEMS / ✦ DECOR → WORKSTATIONS, WORKFLOW, CAPABILITY…)
- **Rooms** — ROOM ▸ TYPE chips (HAB/BRIDGE/LAB/FOUNDRY/QUARTERS/STORAGE) + HALLWAY ▸ WIDTH (1/2/3 tiles), note that SURFACE re-lays any room later
- **Surfaces** — target tiers ▧ DECK / ▤ WALLS / ▥ SHELL, then hue swatches and material chips
- **Conveyors** — 1–8 hotbar: BAY INBOX OUTBOX SPLITTER MERGER JOINER FILTER LOOP
- **Edit** — presets + tool verbs (TURN FLIP DUPLICATE COPY DELETE POSITION X/Y WHO SITS HERE)

## Character organisation
- Shelves per source with counts (FULL ANIMATION SETS · 5, APPROVED · SPRITES · 96)
- A→Z within shelf; static skins dashed/dimmed; animated skins full-anim
- Searchable: `Search N props · name or category`
- Walk-cycle: rAF-driven per-card scheduler (see *Walk-cycle scheduler* below), no per-card setInterval

## Preset layout kits
- Four kits defined in `PRESETS` (starnet-office.js:1215–1219): OFFICE ROW, LOUNGE KIT, LAB KIT, STORAGE KIT
- `renderPresets()` in office-picker.js reads `S.office.presets` and displays cards with USE buttons
- USE arms the kit; click deck to stamp via `S.office.setPresetStamp(name)`
- Original six kits also present (desk, desk pair, console row, workshop, studio, flow line)

## Walk-cycle scheduler
- **Pitfall** — per-card `setInterval(function(){img.src=...}, 180)` on 101 cards = ~555 timer callbacks/sec + 101 image reflows, choking the UI
- **Fix** — replace with single `requestAnimationFrame(tickWalk)` loop per card that only advances when `now - walkStart >= 180`; `walking` flag stops rAF on mouseleave
- **Verified**: Fix tested in browser with 101-character grid; hover animates frame advance, mouseleave returns to preview; eliminates ~555 timer callbacks/sec bottleneck that was causing UI lag
- Never mix setInterval + rAF for the same animation stream; rAF is browser-throttled and paused when tab hidden

## Bot sync across office + workflow
- **Pitfall** — James (or any bot) deleted from dashboard still appears in office/workflow because Hermes profile folder ($LOCALAPPDATA/hermes/profiles/<name>/) persists; /bots endpoint pulls bot names from all profile folders
- **Fix** — remove the profile folder when deleting a bot; both office crew chips and workflow role plates read from the same live /bots list, so deletion propagates everywhere
- On create: new profile folder auto-appears; bot syncs to both surfaces immediately
- **Verified**: James profile folder removed from $LOCALAPPDATA/hermes/profiles/; /bots endpoint now returns 7 bots (edd, eddy, didi, dexter, ed, friday, natrix); bot busy/idle state propagates to both office crew chips (● WORKING badge) and workflow role plates (INBOX/ENGINEER/TESTER/LOOP indicators); task creation for Dexter (reverse_engineering) correctly sets busy=True and propagates to both surfaces
