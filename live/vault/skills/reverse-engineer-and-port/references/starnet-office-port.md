# StarNet -> Agents Office port (integration map)

Concrete map for the starnet-office port into the jarvis-network dashboard.
Re-verify every path/route before relying on it; this is the depth behind the
class-level rules, not a substitute for a live probe.

## Files
- `jarvis-network/starnet-office/starnet-office.js` — dependency-free canvas
  renderer. Exposes `initOffice(canvas, opts)` with `opts.agents`,
  `opts.assignments`; returns `{roster, setAgents, setAssignments, debug,
  destroy, cam}` (`cam` = `{scale,panX,panY}`, exposed for testing). Sizes the canvas from `clientWidth/clientHeight * devicePixelRatio`
  inside the frame loop, so the bitmap follows its CSS box.
- `jarvis-network/starnet-office/office-picker.js` — dashboard mount. Exposes
  `window.StarnetOffice.mount(container, bots)`; persists assignments + shift
  to `localStorage['starnetOffice.v1']`; `DEFAULT_ASSIGN` maps bot ids to
  character ids; `ACCENTS` maps bot ids to hex.
- `jarvis-network/starnet-office/{roster.json,level.json,props.json}` — data.
- `jarvis-network/app.html` — loads both scripts. Dock mode `?dock=bots`
  builds `#starnet-scene` and calls `StarnetOffice.mount(scene, bots)` with
  bots from `/bots`. The main `#office` view is a DIFFERENT surface: the
  bot-cards list written by `loadBots()` from `/bots`.
- `jarvis-network/server.py` — static handler + `/bots`.

## Routes (containment = `resolve()` + `relative_to(HERE)` under the jarvis-network root)
- `/starnet-office/roster.json`, `/starnet-office/starnet-office.js`,
  `/starnet-office/office-picker.js`, `/starnet-office/level.json`,
  `/starnet-office/props.json` -> 200.
- `/starnet-office/assets/sprites/<id>/rot_south.png` and
  `/starnet-office/assets/agent-animation-0914/<char>/rotations/south.png`
  -> 200. Roster `preview` paths resolve under the `/starnet-office/` prefix.
- `/app.html`, `/`, `/index.html` -> 200 (app shell; the special-case runs
  before the static block). `/starnet-office/test.html` -> 200 (`.html` is in
  `STATIC_TYPES`).
- `/bots` -> 200, served from the company DB (NOT the clips engine). The
  picker therefore mounts even when the clips engine is down.

## roster.json shape (verify before designing cards/badges)
- `characters`: 101 entries; `animated: true` on 96.
- `scale`: present on 101/101 — key any card height off this.
- `sourceStandingHeight`: null on 38/101 — optional only.
- `status`: absent/null on all — there is no roster-driven badge.
- `preview`: resolvable for all 101 under `/starnet-office/`.

## Verify
- Dock view `http://127.0.0.1:8768/app.html?dock=bots`: `.sn-status` reads
  `READY — 101 characters · N crew on shift`; `.sn-crew` children = crew
  count; `.sn-grid` children = roster count.
- For authoritative status + byte counts use python `urllib` (curl on this
  host can report `HTTP 000` / exit 23 even on a good response); if you curl,
  read bodies into a real file, never `/dev/null` (reports `size=0` on 200).
- Restart through the watchdog: `powershell.exe -NoProfile -Command
  "Stop-Process -Id <pid> -Force"` on the listener PID (git-bash mangles
  `taskkill /PID`, and `kill` does not terminate `pythonw.exe`), let the
  watchdog relaunch, then re-probe. Watchdog health probe is `/health`.
- A watchdog that probes `/health` while the server is still loading will
  spawn a second instance (some servers bind only after init); check for an
  existing process / PID file before starting another.
- `Runtime.evaluate` timeouts are usually a HIDDEN-TAB artifact, not a heavy
  page: a backgrounded tab throttles rAF to 0 and suppresses
  IntersectionObserver callbacks. Call `Page.bringToFront` before measuring,
  then verify interaction programmatically in ONE eval: dispatch a synthetic
  `WheelEvent` and read `cam.scale`, or a
  `pointerdown`/`pointermove`/`pointerup` sequence and read
  `cam.panX`/`cam.panY` (should move by the drag delta). No vision needed.
- Return probe values as `JSON.stringify({...})` and `json.loads` them in the
  harness. The browser helper hands back a PYTHON-repr string, which
  `ast.literal_eval` rejects ("malformed node") - parsing it fails and reads as
  a broken probe rather than a bad payload.
- After editing a file the server already served, reload with cache bypass
  (`Page.reload` with `ignoreCache:true`) before concluding anything about the
  new code - a warm cache serves the OLD script and the page reproduces the
  pre-edit error.
- `Emulation.setDeviceMetricsOverride` is per-target and is RESET by a new
  tab: open the tab, then set the metrics, then navigate, and re-apply after
  every `new_tab`.
- Vision checks read a local image only by absolute Windows path
  (`C:/Users/.../x.png`); `/c/...` and `file:///c/...` come back as "media file
  not found". A 429 is transient upstream capacity - retry.

## Dock layout (`?dock=bots`)
- Two-column flex: `#dockholder` is `flex-direction:row`; `#starnet-scene` flexes left and `.sn-panel` is a CSS grid `minmax(0,1fr) min(400px,34vw)` with rows head / crew / tools / grid(1fr) / hint. The canvas fills column 1; the 101-card grid scrolls inside column 2 with a visible scrollbar.
- The rail is `min(400px, 34vw)` so narrow windows don't squeeze the scene: at 1440 it is 400 with the scene ~1036; at 764 it drops to ~260 and the scene keeps ~500. A hard `400px` rail starves the scene below ~900px. Verify at BOTH a small (~764x429) and a desktop (1440x900) viewport — drive it with `Emulation.setDeviceMetricsOverride {width,height,deviceScaleFactor:1,mobile:false}` (then `clearDeviceMetricsOverride`) — reading `.sn-canvas` and `.sn-grid` `getBoundingClientRect()` plus `.sn-grid` bottom against `innerHeight`.
- Do not stack the panel vertically in dock mode: a full-width canvas plus a `max-height` grid pushes the picker below the fold.

## Desk-to-App Mapping (click interactivity)
- Single source of truth: `jarvis-network/starnet-office/bot-desks.json` maps
  bot id -> `{seat, work, app}`, where `seat`/`work` are `"<type>@<x>,<y>"`
  keys into `level.props[]` and `app` is an `openWin()` window kind.
- Window kinds that actually exist in `app.html`: `barehands`, `brain`, `ed`,
  `analytics`, `bots`, `clips`, with `barehands` as the fallback for anything
  else. There is NO `clips-kitty`, `security` or `talk` kind - a desk wired to
  one of those silently opens the fallback window, so check the kind list
  before promising a mapping.
- **`clips` opens a panel, not an iframe.** `openWin('clips')` renders a
  two-column status panel in `app.html` (video list + clips pane) fed through
  the dashboard's same-origin proxy `GET /ck?path=<engine path>`. NEVER iframe
  `http://127.0.0.1:8765/` - its `/` is **404**, because Clips Kitty is a
  headless FastAPI engine (`/health`, `/jobs`, `/jobs/{id}`,
  `/videos/{id}/clips`, `/media/preview/{id}`). The proxy is required, not
  stylistic: the engine sends no CORS headers to the dashboard (its
  `allow_origins` is the Vite dev port only), so a browser `fetch` from `:8768`
  is silently blocked while curl works. Treat the panel as a truthful STATUS
  surface - it reads "0 clips" while the pipeline renders nothing, and becomes
  a clip browser only once the engine renders one. Probe any URL
  (`curl -s -o /dev/null -w '%{http_code}' <url>`) before wiring a click to it.
- Refs must be validated, not assumed: check every `bot-desks.json`
  `seat`/`work` string resolves against `level.props[]` (a `node -e` loop over
  both files; report the unresolved ones). A typo'd or stale ref silently drops
  the bot back to positional seating.
- The scene can run as the top document OR inside an iframe
  (`app.html?dock=bots`), so a canvas click should resolve its opener in order:
  `opts.onOpenApp(app, prop, body)` -> `parent.openWin(app)` -> `window.open`.
  A bare `openWin` resolves against the iframe's own `window` and finds nothing.
  Exposed renderer surface for this: `deskFor(id)`, `openPropApp(prop)`,
  `botDesks`, `geo`, plus per-body `desk`/`work`/`app` (`propAt` is internal).
- Click vs drag: `pointerdown` hit-tests prop footprints and starts a furniture
  drag. Opening an app is a SEPARATE click path - record the down point, set
  `moved` past ~5px, and fire on `pointerup` only when `!moved`, never on
  `pointercancel`. Hover cursor is `pointer` over a work desk, `grab` over
  other props.
- Verify the click with a real `click_at_xy` at the desk's screen centre,
  then assert the window exists (`#fwin-<kind>`) and read its iframe `src`.
  Compute the centre from the CANVAS rect
  (`document.querySelector('.sn-canvas')`), not the `#starnet-scene` container -
  the two rects are offset, and using the container clicks empty floor, which
  reads as a broken handler. Sanity-check the mapping with
  `document.elementFromPoint(x,y)` first. Negative test: a click on empty floor
  must open nothing.

## Task-Status Bridge (bots "responding to work")
- Route: `GET /active-tasks` on the jarvis-network server (`server.py`
  `active_tasks_map()`, read-only against `company.db`). Returns
  `{"edd":"pending","eddy":"pending","didi":"pending","dexter":"idle",
    "ed":"processing","friday":"processing","natrix":"processing"}`.
  Values: `processing` | `pending` | `idle` | `unknown`.
- `office-picker.js` polls `/bots` AND `/active-tasks` together in one
  `Promise.all` (immediately on mount, then every 15 s) and tags each bot with
  `task`; `agents()` passes `task` through to the renderer.
- Renderer semantics (`makeBody`):
  - `processing` -> sit at the desk with `working=true` -> the `type` loop.
  - `pending` -> sit at the desk with `working=false` -> the `sit` pose, i.e.
    "at the desk, waiting". Do NOT type: there is no live task.
  - `idle` / `unknown` -> wander/lounge. `unknown` (DB unreachable) must hold
    the last state, never invent work; the picker defaults a missing key to
    `idle`.
- `/bots` alone is NOT enough: it marks `busy` on `processing` only, so a
  `pending` bot reads `busy:false` and would wander instead of waiting.
- Two state-sync rules that bite here:
  1. A poll can resolve before the scene object exists. Guarding with
     `if (S.office) S.office.setAgents(...)` then silently drops the very first
     update and the crew mounts with empty task state. Re-apply the crew inside
     the `initOffice(...).then(...)` handler once `S.office` is assigned.
  2. `setAgents` re-creates every body. Preserve `px/py/tx/ty` from the previous
     body ONLY when `old.state === new.state` - carrying position across a
     state change (idle->sit) leaves the bot seated at its old floor tile.
     `dir`/`dir8`/`faceA` stay unconditional.
- Persist assignment in `localStorage['starnetOffice.v1'].assignments` so the
  desk-bot mapping survives reload.

## Furniture drag (moving props)
- `pointerdown` hit-tests prop footprints (topmost by y wins): a hit starts a
  prop drag, a miss starts a camera pan. Hover sets cursor grab/grabbing.
- Move tile-snapped (`Math.round((world - grabOffset - origin)/TILE)`), clamped
  to the level bounds; rebuild the walk map during the drag so pathing follows.
- Validate on release: footprint on floor, no overlap with other solid props,
  no spawn covered, flood-fill still connects every spawn. Invalid drops snap
  back to the grab-time position; valid drops persist.
- Persistence: ONE writer — `localStorage['starnetOffice.layout.v1']`
  (`{sig, items:[{t,x,y,w,h}]}`) holds the whole layout; see the Build mode
  section below. The older `localStorage['starnetOffice.props.v1']` =
  `{"p<index>":{x,y}}` is READ once as a migration path and is never written
  again — a drag that still writes it is silently overridden by a saved
  layout.v1 on reload. Assign `p._id='p'+i` UNCONDITIONALLY at load —
  assigning it only when stored overrides exist writes an `"undefined"` key on
  the first save (lazy-init bug).
- World->screen for synthetic events: `sx = wx*scale + panX + rect.left` with
  `wx = tile*TILE + geo.ox` — forgetting the `geo.ox/oy` origin offset misses
  the footprint by a few px, and the "drag" silently pans instead.

## Frame-cost rules (canvas scene)
- One static bake: floors + walls + light/darkness overlays drawn into a single
  offscreen canvas at init; per frame draw it once, then props + bodies only.
- Pre-build and pre-sort the static prop render items once (their y never
  changes unless dragged); per frame refill ONE reused array with those plus
  the moving bodies and sort that — no per-frame allocation for static props.
- `imageSmoothingEnabled` once per frame, not per sprite; dpr capped at 2.
- Pause DRAWING (not the rAF loop) while the canvas is offscreen via
  IntersectionObserver.
- Cold-load cost is usually the picker, not the scene: building 101 cards with
  `img.src` set immediately fetches every preview up front (~14s to READY).
  Gate `img.src` behind an IntersectionObserver on the grid (rootMargin
  ~240px) so only near-viewport cards fetch (measured 6/101 initial). IO
  callbacks do not fire in a hidden/backgrounded tab, so a lazy-load check
  reads 0 until `Page.bringToFront`.
- Baseline to beat: ~60 fps with 71 props at dpr 1, canvas ~715x298. Measure
  with an in-page rAF counter over 2 s, installed fire-and-forget:
  `window.__f=0;(function c(){window.__f++;requestAnimationFrame(c)})()`
  returns immediately - do NOT `await` a promise for the count, the evaluate
  then blocks until its timeout. Sleep, then read `window.__f`.
- Separate LOAD cost from STEADY-STATE cost before calling anything a perf
  bug: `performance.timing.loadEventEnd - performance.timing.navigationStart`
  plus `performance.getEntriesByType('resource')` (count by extension, sum by
  duration) attribute the wait to asset volume, while an in-page rAF counter
  over 2 s (after `Page.bringToFront`) measures the steady frame rate. A heavy
  cold load with a healthy steady state is a loading problem, not a rendering
  one - fix the fetch count, not the frame loop.

## Readiness + lexical-binding gotchas (verification)
- The renderer sets its handle only after roster+level+props fetch AND ~150
  images load — fixed sleeps are too short. Poll `!!(office && office.cam)`.
- `let office` in a classic script is a global LEXICAL binding: usable as
  `office` in a later eval, but NOT as `window.office` — `window.office &&
  office.cam` throws when it is null. Poll the bare identifier.
- Picker badges are derived, never painted: READY only after the card image's
  `onload`, ON DUTY only when assigned. Shift defaults seed `industrial_*`
  skins where a character has one; card height keys off roster `scale` but
  stays bounded (~56-64px) so the grid stays uniform.

## Level / prop expansion (level.json)
- Schema: `level.props[] = {t, x, y, w, h, room}` in TILES (`TILE = 12`);
  `props.json` defines each `t` with `{w, h, blocks, flat, seat, png}`. The
  renderer anchors a prop's art at `(x + w/2, y + h)` and treats
  `blocks && !flat` as occupied tiles; `flat` (rugs) render under bodies and do
  not block. `w`/`h` in the level must equal the catalog def's.
- Seat anchoring (implemented): only real seats carry `seat: true` - `chair`,
  `stool`, `bench`. Desks/consoles (`desk`, `desk2`, `pixelrig`, `console`,
  `consoleL`) are WORK TARGETS (`work: true`) and must NEVER be seats: the
  renderer used to treat them as seats and parked the bot at `y+h+0.35` -
  4.2px south of the desk, in `sit` state, with nothing under it.
- Each seat carries `sit: {dx, dy, face}` in `props.json`, consumed by
  `seatSpot(d)` in starnet-office.js. `dx`/`dy` are TILE units relative to the
  prop's own box; `py = (d.y + d.h + dy) * TILE + geo.oy`. SIGN: `dy` is
  measured from the prop's BOTTOM edge - positive = further SOUTH (below the
  art, in mid-air), negative = UP into the art. Seat surfaces sit ABOVE the
  bottom edge, so dy is NEGATIVE: chair -0.30, stool -0.33, bench -0.90, read
  off the art (seat at 30/33/90% of sprite height from the bottom).
- Every workstation a bot can be stationed at needs a matching chair south of
  it; a desk with no chair guarantees a floating bot. Add the chair to
  `level.props[]`, then re-run the placement constraint pass.
- Draw order is intentional: prop render items sort on `(p.y+p.h)*TILE` (the
  prop's bottom edge) and bodies on `b.py` (the feet). A seated body's feet sit
  ABOVE that edge, so the furniture paints OVER the bot's lower body. That is
  the right look - characters are ~36px and furniture ~12px, so the opposite
  order hides the furniture entirely. Do not "fix" it by nudging the body's
  sort y.
- `b.ty`/`b.tx` bookkeeping: `seatSpot` returns the tile the bot occupies; the
  walk-approach target stays `d.y+d.h` (the tile SOUTH of the seat), which is
  the walkable one because seats are `blocks: true`.
- Placement constraint pass - run after EVERY addition, not only at the end:
  1. every footprint tile inside ONE room rect, and never in a `corridor` room;
  2. no overlap with any other solid prop (flat rugs may sit under things);
  3. no spawn tile covered;
  4. flood-fill over all floor tiles minus solid tiles still reaches every
     walkable tile (`connected: True`).
- Score candidates by wall distance + crowding so props sit against walls and
  spread out, instead of clumping on the first free row a naive scan finds.
- Verify by reloading the written file and re-running the checker (expect 0
  errors), then render the scene and sample the debug overlay twice ~1 s apart:
  states (`sit`/`walk`/`idle`), poses (`type.*` working, `walk.*`, `rot.*`
  idle) and the frame/odo counters must advance - that proves the animation
  cycles actually fire, not just that a pose exists.

## Build mode (the missing verb: place / remove furniture)
- UI: `office-picker.js` adds a `build` button in `.sn-head` and a `.sn-palette`
  inside `.sn-tools` (NOT a new grid child — `#dockholder .sn-panel` has fixed
  grid rows, so an extra element would break dock layout). Palette = place /
  remove toggles + a scrollable strip of all 48 catalog types (real prop PNGs,
  `BASE + '/' + def.png`) + `N props placed` + reset-layout.
- Renderer API (`starnet-office.js`): `setBuildMode(on)`, `armTool(tool,type)`,
  `buildState()`, `placeProp(type,tx,ty)`, `removePropAtTile(tx,ty)`,
  `resetLayout()`, getter `catalog`. `opts.onBuildChange` / `opts.onLayoutChange`
  keep the palette in sync; `onBuildChange` fires on every arm/toggle, so the
  palette re-renders rather than tracking state itself.
- Ghost preview: `drawBuildOverlay` paints the candidate footprint after the
  y-sorted items (before nameplates) at alpha .30, fill+stroke `#34d399` when
  `propValid` passes and `#f87171` when it fails, plus the prop art at alpha .6
  bottom-centre anchored like `drawProp`. A rejected click sets `build.flash`
  for a ~450 ms red pulse. While build is on, the drag/pan/app-open handlers
  early-return; right-click disarms the prop (or exits build), Esc exits.
- Overlap rule tightened in `propValid`: only FLAT props (rugs) may share a
  footprint. Before, the check was `qd.blocks && !qd.flat`, so two plants (or a
  plant on a desk) stacked legally — `candFlat||qd.flat -> skip` is the fix.
- Persistence: ONE writer for all layout mutations. `starnetOffice.layout.v1`
  stores `{sig, items:[{t,x,y,w,h}]}` where `sig` is captured from the SHIPPED
  level.json props at load (`snapshotBase()`), so editing level.json invalidates
  the override instead of replaying stale coords. Legacy
  `starnetOffice.props.v1` index overrides are still READ as a migration path.
  Drag moves must call `saveLayout()` too — writing the legacy key while a
  layout.v1 exists is silently ignored on reload (drag appeared to work, then
  reverted after refresh).
- Placement re-seats the crew: set `layoutDirty=true`, then `setAgents(agents)`
  rebuilds bodies WITHOUT carrying px/py (a carried position leaves a bot seated
  on a tile whose chair was just removed). `setAgents` consumes the flag, so
  status polls keep the usual carry-forward behaviour.
- Verify: green ghost on a free tile vs red over an occupied one (numeric:
  crop the canvas region and compare avg RGB off/on — animated sprites make a
  whole-frame diff useless); then place/reject/remove
  (`plant` ok, same-tile stack rejected, solid crate over a desk rejected,
  `crate off-floor rejected, rug under a desk allowed); reload and read
    `level.props` to prove persistence.

  ## Parity target: faithful BUILD MODE (still unported)
  The place/remove palette above is a reduced stand-in. The original
  (`frontend/app/build.js`) is a full-screen station editor; its tool table is
  the parity contract: SELECT(0) · ROOM(1, click/drag to size) · HALLWAY(2) ·
  SURFACE(3, room deck + material, plus per-tile `floorPaint`) · DELETE(5, incl.
  drag-across) · PROPS(6) · BELT(7) · COPY(8) · CONVEYOR LINES(9) — with a build
  grid overlay, green/red ghosts driven by the model's validators, an undo
  stack, and a dimmed live sim. Key 4 is deliberately free (MOVE was retired:
  select + drag moves instead).
  - The MODEL side already supports surfaces: `level.rooms[]` carries
    `rects / floorStyle / floorMat / wallStyle / tier / floorPaint`, and the
    renderer consumes floorStyle+floorMat+wallStyle (`FLOOR_STYLES` /
    `FLOOR_PITCH`) but IGNORES `floorPaint` — per-tile painting has no consumer
    yet, so adding SURFACE means wiring paint -> re-bake, not new schema.
  - EQUIPMENT/DESK semantics are NOT modelled: `props.json` carries only
    `{w,h,blocks,flat,seat,sit,work,png}`. The original's catalog adds `cat`,
    `cl`, `pw`, `grants`, which drive toolset/capability gating, and agent-desk
    binding is DERIVED there rather than hand-listed in a json file. Porting
    "equipment with the desks" therefore means porting that field set plus the
    derivation, not merely more prop art.
  - Fan out three extraction briefs against the original before implementing
    (editor mechanics / worldmodel+bake / capability-desk semantics); expect
    ~10k+ lines across those files.
