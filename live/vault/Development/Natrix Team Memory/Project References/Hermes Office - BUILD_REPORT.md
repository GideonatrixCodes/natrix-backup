# StarNet Office — Phase 1 Build Report (verified 2026-11-20)

Target: StarNet station world (C:/Users/GideoNatrix/starnet, Node agent-harness,
canvas-rendered frontend). Code MIT (c) Andrew Sims; artwork/sprites NOT covered
by MIT — extraction approved by GideoNatrix for PERSONAL, NON-COMMERCIAL use only
(decision 2026-11-20, recorded in company task 7333 payload).

## What was extracted (real counts, verified on disk)
- Assets copied: **9,160 files / 255,725,537 bytes**, integrity check `bad: []`
  (`_copy_verify.json`). Source PNGs copied verbatim — nothing redrawn.
- `assets/sprites/`: **99/99** source character dirs (0 missing).
- `assets/agent-animation-0914/`: all 5 fully-animated characters
  (ultron, skeleton, plaguedoctor, secretagent, voidwizard) with
  rotations/walk/idle/gesture/sit/type tracks in 8 directions.
- `assets/furniture/`: 49 prop PNGs; `assets/industrial/` prop sheets included.
- Level geometry ported from worldmodel.js/stationbake.js reads into
  `level.json` (8.6 KB) and `props.json` (8.2 KB).

## roster.json
- **101 characters** total, **96 animated** (incl. `anim_ultron`, `anim_skeleton`,
  `anim_plaguedoctor`, `anim_secretagent`, `anim_voidwizard`).
- Every entry: {id, label, source, preview, tracks{track:{dir:[frames]}}, animated}.
- Preview-path check: **0 missing** (all 101 previews exist on disk).

## Renderer — starnet-office.js (34 KB, dependency-free canvas)
- Exposes `initOffice(canvas, opts)`; opts.agents=[{id,name,accent,color}],
  opts.assignments={agentId: characterId}.
- Renders level tiles/rooms, furniture props, directional animated sprites
  (idle/walk/sit), per-agent visor/eye accent recoloring mirroring assets.js.
- Recolor proof: `_proof_android_orig.png` vs `_proof_android_green.png` /
  `_proof_android_pink.png`, `_proof_minion_orig.png` vs `_proof_minion_green.png`.

## Visual verification (real screenshot, vision-checked)
- `screenshot-test.png` (162 KB) via `test.html`: header
  "CUL-DE-SAC OFFICE // STARNET RENDERER TEST", status
  "READY — 101 characters in roster", agent/character pickers + assign button.
- Scene confirmed rendered: grid floor + partitioned rooms (incl. FRIDAY room),
  desks/workstations/plants/arcade/pool table props, 7+ sprite characters
  (CRT Head seated at desk, robot, bear, etc.). NOT blank, no error text.

## Integration gate (phase 2) — server.py static route
- Live check: `http://127.0.0.1:8768/` → 200, but
  `/starnet-office/roster.json` → **404**.
- Root cause (server.py lines 1521–1534): `.js` and image branches only serve
  files whose `parent == HERE` (jarvis-network root); subfolders 404. `.json`
  has no static branch at all.
- Exact change needed: add a scoped branch BEFORE the `.js` branch, e.g.
  ```python
  elif self.path.split("?")[0].startswith("/starnet-office/"):
      rel = self.path.split("?")[0].lstrip("/")
      f = (HERE / rel).resolve()
      root = (HERE / "starnet-office").resolve()
      if f.is_file() and f.is_relative_to(root) and f.suffix.lower() in (".js", ".png", ".json", ".html"):
          ct = {".js": "application/javascript", ".png": "image/png",
                ".json": "application/json", ".html": "text/html; charset=utf-8"}[f.suffix.lower()]
          self._send(200, f.read_bytes(), ct)
      else:
          self._send(404, "not found", "text/plain")
  ```
  (traversal-guarded via resolve()+is_relative_to; scoped to this subfolder only).
- Then in app.html Agents Office view (`view-bots`/`#office`, loadBots()):
  load `/starnet-office/starnet-office.js`, call `initOffice(canvas, {agents,
  assignments})`, persist assignments (e.g. localStorage or /state) so picks
  survive reload. app.html/server.py are single-owner files — phase 2 edits
  go through the owner (ed/hermes), not this phase.

## Phase 2 + polish (2026-11-20, later rounds)
- **Picker** (`office-picker.js`, 17 KB): mounts scene + crew "shift" chips
  (on/off, select), searchable 101-card grid (real `rot_*` previews, `walk_*`
  hover cycle for animated chars, hover lift), badges derived not painted
  (READY only after the preview image loads; ON DUTY only when assigned).
  Persists `{assignments, active, selected, collapsed}` to
  `localStorage['starnetOffice.v1']`. Defaults seed the `industrial_*` skins
  where a character has one (natrix→industrial_ultron, ed→industrial_voidwizard,
  friday→industrial_secretagent). Card image height keyed off roster `scale`
  (101/101 coverage) but bounded 56/60/64 px so the grid stays uniform;
  `sourceStandingHeight` (63/101) deliberately unused.
- **Dock integration** (ed, app.html): `mountOfficeWhenReady()` + `#starnet-scene`
  host; scene persists across loadBots refreshes.
- **Furniture drag** (dexter, `starnet-office.js`): pointer down hit-tests the prop
  footprint (topmost wins) → drag moves it tile-snapped; empty-canvas drag pans;
  hover shows grab/grabbing. On release the placement is validated — inside the
  floor, no overlap with other solid props, not sealing a spawn, and every spawn
  still reaches every other spawn (flood fill). Invalid drops snap back; valid
  drops persist to `localStorage['starnetOffice.props.v1']` as `{p<index>:{x,y}}`
  and are re-applied on load.
- **Perf** (dexter): darkness/light overlay merged into the static bake (one
  fewer full-canvas blit per frame), prop render items pre-built + pre-sorted
  once (per-frame work is only the ~7 moving bodies), `imageSmoothingEnabled`
  set once per frame, dpr capped at 2, draw paused while the canvas is offscreen
  (IntersectionObserver). Measured **60 fps** with 71 props.
- **Props** (ed): 47 → 71 placed, all 48 catalog types present, flood-fill
  `connected: True`. **Zoom** (hermes): wheel zoom around cursor + drag pan.
  **Static types** (hermes): `.html` added → `/starnet-office/test.html` 200.

### Drag verification (real, in-browser, synthetic pointer events)
- coffee (13,2) → dragged to (16,4): moved ✓, persisted `{"p5":{"x":16,"y":4}}` ✓
- reload → prop loads at (16,4) ✓ (override applied)
- invalid drop onto a solid desk (2,1) → snapped back to (13,2) ✓
- dock view `app.html?dock=bots`: status `READY — 101 characters · 7 crew on
  shift`, 7 chips, 101 cards, canvas rendered (vision-checked screenshot).
- screenshots: `C:\Users\GideoNatrix\.config\browser-harness\tmp\p-6b20f18a2574\shot.png`

## Queue reconciliation
- Tasks 7279 & 7333 (bot=dexter, dev_job starnet_office phase 1) were marked
  `failed` with empty result although all artifacts existed — the run died
  before writing its report/result. This report + DB result update close that
  gap; no rebuild was needed.

## Remaining for phase 2
1. server.py scoped static branch (diff above) + restart dashboard server.
2. app.html Agents Office wiring + character picker UI + persisted assignments.
3. Verify in browser at :8768/#office with screenshot (visual proof required).

## Phase 3 — Build mode (2026-11-22, hermes)
The port had drag-to-move only; the original StarNet ships a station editor
(`frontend/app/build.js`, "BUILD MODE"). Added that verb.

- **Renderer** (`starnet-office.js`): `setBuildMode/on/off`, `armTool('place'|'remove', type)`,
  `buildState()`, `placeProp(type,tx,ty)`, `removePropAtTile(tx,ty)`,
  `resetLayout()`, getter `catalog`; `opts.onBuildChange` / `opts.onLayoutChange`.
  Ghost preview drawn after the y-sorted items: footprint fill+stroke
  `#34d399` valid / `#f87171` invalid, prop art at alpha .6 bottom-centre
  anchored like `drawProp`, ~450 ms red pulse on a rejected click. Right-click
  disarms then exits; Esc exits. While build is on, drag/pan/app-open handlers
  early-return.
- **Picker** (`office-picker.js`): `build` toggle in `.sn-head`, `.sn-palette`
  inside `.sn-tools` (all 48 catalog types as real PNG thumbnails + place/remove
  toggles + live prop count + reset-layout). No `app.html` edit needed.
- **Validation tightened** (`propValid`): only FLAT props (rugs) may share a
  footprint. The old `qd.blocks && !qd.flat` check let two plants (or a plant on
  a desk) stack legally.
- **Persistence**: single writer — `localStorage['starnetOffice.layout.v1']`
  = `{sig, items:[{t,x,y,w,h}]}`, `sig` snapshotted from the shipped level.json
  props so an edited level invalidates the override. Legacy
  `starnetOffice.props.v1` index overrides are read once as a migration path.
  Drag moves now call the same `saveLayout()` (previously they wrote the legacy
  key, which a saved layout silently overrode on reload).
- **Crew re-seat**: a layout mutation sets `layoutDirty`, and `setAgents`
  rebuilds bodies WITHOUT carrying `px/py` that once, so nobody stays perched on
  a tile whose chair was just removed; polls keep the usual carry-forward.

### Build-mode verification (real, in-browser)
- Dock view mounts `READY — 101 characters · 7 crew on shift`, 75 props, build
  button present, palette 48 chips + place/remove/reset, `0` page errors.
- Green ghost confirmed VISUALLY on a zoomed crop, and numerically: same view
  with ghost off/on, avg RGB inside the footprint went `(75,68,66)` ->
  `(49,91,74)` (green shift), region just outside unchanged.
- Rules: plant on free tile ok (75->76); same-tile stack REJECTED; solid crate
  over a desk REJECTED; crate off-floor REJECTED; rug under a desk ALLOWED;
  remove tool deletes topmost (77->76).
- Persistence: placed plant survived reload (`level.props` 76, plant list gained
  `1,0`); drag coffee `(13,2)->(15,3)` also survived a reload made AFTER a build
  layout existed (count 76, coffee `[15,3]`).
- Regression: drag move + invalid-drop snap-back still work; rAF counter 122
  frames/2 s; desk-click app open path untouched.
- Restored to the shipped layout afterwards (75 props, no stored layout).

## Phase 3b — faithful BUILD MODE port (2026-11-22, hermes)
The simplified place/remove palette was replaced by the original toolset,
ported from `frontend/app/build.js` (spec extracted from the real source, not
approximated).

- **Tools** (ids/labels/keys/verbs/hints verbatim): SELECT 0 · ROOM 1 · HALLWAY 2
  · SURFACE 3 (`paint`) · DELETE 5 (`reclaim`) · PROPS 6 · COPY 8 (`dupe`), plus
  undo/redo buttons. BELT 7 / CONVEYOR LINES 9 deliberately omitted (factory
  workflow, no office equivalent).
- **Rooms/hallways**: click stamps the remembered size (room 7×5, corridor 2×8),
  drag sizes/resizes; validators refuse <3×3 rooms, corridors shorter than 3,
  overlaps with an existing room, anything covering a solid machine, and edits
  outside the buildable deck (±8 tiles).
- **Surfaces**: click a room interior → `floorStyle`/`floorMat`; click its rim →
  `wallStyle`/`wallMat`; drag paints per-tile `room.floorPaint`, which `bake()`
  now draws (flat swatch + hairline cell edge).
- **SELECT**: click to select (Shift adds), drag a selection to move it, drag a
  box on empty floor to multi-select, Del deletes, arrows nudge ×1 / Shift ×5.
  Invalid drops snap back.
- **COPY**: click a prop or room to pick up a copy, every later click stamps one;
  right-click puts it down.
- **DELETE**: click a prop or an empty room; drag across props clears several in
  ONE undo entry.
- **Undo/redo**: worldmodel-shaped — deep `{order,rooms,props}` snapshot per
  mutation, cap 120, redo cleared on edit, Ctrl/Cmd+Z, Ctrl+Shift+Z / Ctrl+Y.
- **Grid + crosshair**: minor lattice (alpha .05 idle / .15 armed), major every 8
  tiles, hidden below ~5 device px/tile; row/column crosshair on placing tools.
- **Ghosts**: green legal / red refused / amber when the footprint touches a bot's
  seat or work desk ("re-seats the crew").
- **Persistence**: `starnetOffice.layout.v1` = `{sig,props,rooms,order}`, sig
  covers props AND rooms/order/surfaces/floorPaint.
- Fixed along the way: block-scoped `deleteSelection` crashed init (ReferenceError
  at the export literal); `redo()` restored a raw snapshot into `{label,doc}`
  shape; drag `build.drag.b` was never updated (every room drag collapsed to 1×1);
  palette flex item blew out to min-content (~2846px) inside `.sn-tools`.

### Verification (real browser)
- Mount clean: `READY — 101 characters · 7 crew on shift`, 75 props / 10 rooms,
  `0` page errors; tool row renders SELECT·ROOM·HALLWAY·SURFACE·DELETE·PROPS·COPY
  + undo/redo (visually confirmed on a zoomed crop: PROPS highlighted green,
  48-thumbnail strip below, `75 props · 10 rooms`).
- Place plant 75→76; undo→75; redo→76.
- SELECT drag coffee → selected=1; deleteSelection 75→74; undo→75.
- COPY chair → hand='prop', 75→76, history label 'copy chair'.
- HALLWAY drag (-2,13)→(-2,19) → corridor 2×8, floor tiles 746→…;
  ROOM drag (-6,13)→(-4,18) → 'ROOM 12' 3×6; a further 2×2 drag rejected
  (rooms stayed 12); persisted to `layout.v1` (`props` + `rooms`) and survived
  reload (rooms 12, floor tiles 780).
- SURFACE: LOUNGE oak/plank → teal/plank, history 'surface LOUNGE'.
- Keyboard: `1` arms ROOM, `6` arms PROPS (palette re-rendered with chips).
- Catalog port: `props.json` gained StarNet's `cat`/`tier` (43/48 matched by id;
  the 5 local-only props get an assigned cat) and the equipment browser now
  renders the original shelves — ⚙ SYSTEMS / ✦ DECOR over WORKSTATIONS ·
  CAPABILITY · STORAGE · SCREENS · COMMS · LAB · LOUNGE · DECOR, 48 thumbs,
  scrolls inside the rail (239×190), no clipping. `stack` on
  coffee/plant/boxes/speaker is carried into the data + tooltip.
- Restored to shipped layout afterwards (75 props, 10 rooms, 746 floor tiles).


