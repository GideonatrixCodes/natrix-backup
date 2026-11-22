---
name: starnet-office-ui
category: ui
description: Build-mode UI parity with StarNet office.
---
# starnet-office-ui

Version note: This skill targets StarNet 0.15.0 conventions; the downloaded source zip is 0.15.4 with additional features/fixes documented below.

## Editing starnet-office.js safely
- **Always `node --check starnet-office/starnet-office.js` (and office-picker.js) before claiming an edit works** — a syntax error surfaces in the UI only as `FAILED: starnet-office.js not loaded` in `.sn-status`.
- **TOOLS array comma placement**: each entry is two lines — verb line ending `,`, hint line ending `cursor:'x'},` (comma AFTER the brace). Writing `cursor:'x',}` (comma before brace) removes the array separator → `Unexpected token '{'`. Preserve the closing `];` when replacing entries by index.
- **`else if(build.tool===...)` chain**: the previous block's closing `}` doubles as the separator, so the FIRST new block starts with bare `else if(...)`; subsequent ones use `} else if(...)`.
- **Bump the cache-buster** in app.html (`starnet-office/*.js?v=YYYYMMMDa`) after any edit, or browsers keep serving the stale broken file.
- **Verify visually** at `http://127.0.0.1:8768/app.html?dock=bots` (the `?dock=office` mode is a different :4890 iframe path). Check `.sn-status` = `READY — N characters`.
- **CRLF discipline**: starnet-office.js / office-picker.js are CRLF — edit with binary reads and `\r\n` anchors. A Python text-mode write silently doubles every newline (`\r\r\n`); normalise with `raw.replace('\r\n','\n').replace('\r','\n').replace('\n','\r\n')` before writing back.
- **Real station presets** (SOFTWARE STUDIO etc.) are room+hollow+line compositions in `frontend/app/stationtemplates.js`; the office renderer's `PRESETS` only stamp prop rows, so don't invent kit item lists.

## Walls (visible height)
- Walls are a STANDING face + lit crown, ported from `stationbake.js` (`bakeTallNorthFace`, `faceGrade`, `crownPlate`, `bakeWallCastShadow`): north faces rise `WALL_UP=30` (corridors `WALL_CORUP=30`) with a 4-step graded face, 2-tile panel frame, dark hull lip, bright `wallCap` crown, floor-contact seam, and a stepped cast shadow on the deck.
- **`PAD` must exceed `WALL_UP+capH`** (now 46, was 7) or the tall faces clip off the bake canvas.
- Verify by sampling pixels: above the topmost room's floor line you should see space, then hull lip, then a BRIGHT crown row (~dy-34), then graded face down to the contact seam.

## Crew must stay inside after a layout switch
- `makeBody` used to fall back to `{x:geo.minX+2,y:geo.minY+2}` — outside the hull whenever a template moved rooms, so crew stood in space.
- Use `spawnTile(i)` (level.spawns → first non-corridor room centre → nearest walkable to the station centroid) and `snapInside(b)` after any dirty rebuild in `setAgents`.
- Soak-test: apply a preset, let crew roam 12 s, assert every body's `geo.walk[tx,ty]` is true.

## Preset card thumbnails
- `templateThumb(id,W,H)` draws the template DOC (rooms tinted by FLOOR_STYLES, prop footprints, belt path) to a data URL; cards show it via `.sn-ps-thumb`. Verify `naturalWidth>0` (not a broken-image icon).

## Station layout templates (change-layout verb)
- `STATION_TEMPLATES` / `TEMPLATE_ROOMS` / `TEMPLATE_SLOTS` / `TEMPLATE_LINES` in starnet-office.js are a port of StarNet `frontend/app/stationtemplates.js` + `worldmodel.js BLUEPRINTS`.
- **Every template is built on `starterDoc()`'s seeded 18x11 HOME room** at (0,0)-(17,10) plus its five essentials; wing rooms attach to it via the slot hallways. Omitting the base room leaves wings disconnected.
- `applyLayoutPreset(id)` replaces order/rooms/props/belts wholesale, pushes undo, reseats crew, persists. Exposed as `stationTemplates` + `applyLayoutPreset`.
- Picker (`renderPresets`) lists the 5 WORK templates with real names/descriptions and USE buttons; head bar has `SET UP SOFTWARE STUDIO` + `RESTORE LAST SAVED`. The old `choosePreset`/`restorePreset` inline onclick handlers were dead (ReferenceError) — don't reintroduce inline handlers that don't exist.
- `saveLayout`/`loadLayout` must include `belts`, or a template's line vanishes on reload.
- Five original props had no office sprite (`bookshelf`, `industrial_drawerbank`, `industrial_roundtable`, `dinerchair`, `research_samplecart`) — they are procedural in StarNet; added to props.json with original sizes and nearest existing art.

## First paint latency
- `initOffice` used to await EVERY assigned character's full frame set before starting rAF → ~20s blank `loading station…` on the python dev server.
- Start `requestAnimationFrame(frame)` right after bake/fitCamera; `drawBody` already draws an honest placeholder until frames land. Measured ~2s to first paint.
- **Fast boot vs. mount-time state**: when `initOffice` resolves before the first `/bots` poll returns, anything derived from `activeAgents()` at mount (e.g. the `.sn-status` crew count) is written as 0 and never refreshed — re-set the status once bots land. Never gate first paint on sprite loads; the canvas fills in from the image caches.

## Dock mode toggles
- Three top-level sections: **characters**, **build**, **presets**, **flow** (toggle from dock header)
- `setMode(m)` / `applyMode()` / `renderPresets()` exposed via `window.StarnetOffice`
- Mode persistence in `S.mode`; `S.buildOn` / `S.flowOn` drive canvas callbacks
- **Event delegation** — click handlers attached to `.sn-mode` class rather than individual buttons (`#sn-build`, `#sn-flow`); this survives DOM re-render and preserves the mode-state mapping even when the dock button HTML changes
- **Preset section visibility** — the preset panel uses both `style.display = 'none'` and the `hidden` attribute; `applyMode()` toggles both so the panel is truly hidden from screen readers and layout

## Five library tabs
- **Props** — search box over tier/category shelves (⚙ SYSTEMS / ✦ DECOR → WORKSTATIONS, WORKFLOW, CAPABILITY…)
- **Rooms** — ROOM ▸ TYPE chips (HAB/BRIDGE/LAB/FOUNDRY/QUARTERS/STORAGE) + HALLWAY ▸ WIDTH (1/2/3 tiles), note that SURFACE re-lays any room later
- **Surfaces** — target tiers ▧ DECK / ▤ WALLS / ▥ SHELL, then hue swatches and material chips
- **Conveyors** — 1–8 hotbar: BAY INBOX OUTBOX SPLITTER MERGER JOINER FILTER LOOP. **BELT** (key 7) and **CONVEYOR LINE** (key 9) are present in `TOOLS` and arm correctly, but placement is a stub (tip only) — belts are currently data-driven: `level.belts` polylines are drawn, and template lines come from `TEMPLATE_LINES`.
- **Edit** — presets + tool verbs (TURN FLIP DUPLICATE COPY DELETE POSITION X/Y WHO SITS HERE)

## Character organisation
- Shelves per source with counts (FULL ANIMATION SETS · 5, APPROVED · SPRITES · 96)
- A→Z within shelf; static skins dashed/dimmed; animated skins full-anim
- Searchable: `Search N props · name or category`
- Walk-cycle: rAF-driven per-card scheduler (see *Walk-cycle scheduler* below), no per-card setInterval

## Crew desks + work posts
- `assignCrewDesks()` gives every crew member exactly ONE desk (a still-valid bot-desks.json binding wins, else next free workstation, then any free seat) and sets `b.work` for workstation props. Call it after EVERY body rebuild, not only dirty ones — `makeBody` resets `work` to null, so the periodic status poll would otherwise clear everyone's work post.
- Idle crew spend most of their time AT their own desk working: high pull-back probability (~0.97) and a short post-return delay; only crew without a desk wander.
- Verify: `deskAssignments()` ids must all be distinct (no shared desks) and `dexter` must keep a workstation with `work:true`.

## Layout preset picker
- `renderPresets()` lists the five station templates with a `templateThumb` mini-map, name, room count, description and a USE button that calls `applyLayoutPreset(id)` (whole-layout replace). Head bar: `SET UP SOFTWARE STUDIO` + `RESTORE LAST SAVED`.
- Wire buttons with `addEventListener`; a dead inline `onclick` surfaces only as a ReferenceError when clicked.
- The legacy prop-stamp kits (`desk`, `desk pair`, `console row`, `workshop`, `studio`, `line`, `office row`, `lounge kit`, `lab kit`, `storage kit`) remain in `PRESETS` and are armed from the build-mode **Edit** tab via `setPresetStamp(name)`.

## Walk-cycle scheduler
- **Pitfall** — per-card `setInterval(function(){img.src=...}, 180)` on 101 cards = ~555 timer callbacks/sec + 101 image reflows, choking the UI
- **Fix** — replace with single `requestAnimationFrame(tickWalk)` loop per card that only advances when `now - walkStart >= 180`; `walking` flag stops rAF on mouseleave
- **Verified**: Fix tested in browser with 101-character grid (0.15.0 codebase); the 0.15.4 source retains the same pitfall pattern. Hover animates frame advance, mouseleave returns to preview; eliminates ~555 timer callbacks/sec bottleneck that was causing UI lag
- Never mix setInterval + rAF for the same animation stream; rAF is browser-throttled and paused when tab hidden

## Bot sync across office + workflow
- **Pitfall** — James (or any bot) deleted from dashboard still appears in office/workflow because Hermes profile folder ($LOCALAPPDATA/hermes/profiles/<name>/) persists; /bots endpoint pulls bot names from all profile folders
- **Fix** — remove the profile folder when deleting a bot; both office crew chips and workflow role plates read from the same live /bots list, so deletion propagates everywhere
- On create: new profile folder auto-appears; bot syncs to both surfaces immediately
- **Verified**: James profile folder removed from $LOCALAPPDATA/hermes/profiles/; /bots endpoint now returns 7 bots (edd, eddy, didi, dexter, ed, friday, natrix); bot busy/idle state propagates to both office crew chips (● WORKING badge) and workflow role plates (INBOX/ENGINEER/TESTER/LOOP indicators); task creation for Dexter (reverse_engineering) correctly sets busy=True and propagates to both surfaces

## Office UI mode delegation
- **Pitfall** — attaching individual click listeners to `#sn-build` and `#sn-flow` buttons causes handlers to break when the dock HTML is rebuilt (e.g., after a mode toggle or panel refresh)
- **Fix** — delegate to `.sn-mode` elements: `container.querySelectorAll('.sn-mode').forEach(function (btn) { btn.addEventListener('click', function () { setMode(btn.dataset.mode); }); });
- This single listener survives DOM regeneration; the `data-mode` attribute on each button determines which section activates
- Always pair with `applyMode()` which toggles `style.display` AND the `hidden` attribute on target sections
