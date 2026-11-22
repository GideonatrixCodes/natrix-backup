# StarNet -> Agents Office port (integration map)

Concrete map for the starnet-office port into the jarvis-network dashboard.
Re-verify every path/route before relying on it; this is the depth behind the
class-level rules, not a substitute for a live probe.

## Where the truth lives
- Full StarNet source tree: `C:\Users\GideoNatrix\starnet` - logic/render in
  `frontend/app/*.js` (world.js, worldmodel.js, build.js, propanchor.js,
  propsprites.js, propremaster.js), sprite/blit math in `frontend/js/assets.js`,
  art in `frontend/assets/{industrial,furniture,sprites}`. `Downloads\starnet`
  holds ONLY the installer exe - never hunt there for source.
- Cite the source file:line in code comments for every ported law
  (e.g. `// world.js:3681`) so the next session can re-check it in seconds.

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
  picker therefore mounts even when the clips engine is down. It also returns
  `desks` plus per-bot `abilities[]`/`app`.
- `/office/apps` -> `{apps, bots:{name:{role,emoji,app,abilities[]}}, market[]}`;
  abilities come from each bot's real capabilities block (unmapped ids get a
  derived label, so nothing is silently dropped).
- `/office/desks` -> `{desks, free_workstations}` (the self-heal view).
- `/office/market` -> `{market:[{id,label,cat,w,h,blocks,desc,grants,png}]}`,
  read from the `props.json` entries flagged `market:true`.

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
  not found". A 429 is transient upstream capacity - retry. A reply that
  carries no actual description of the image is NOT a visual read: do not count
  it as the required eyeball pass - verify numerically and report the
  look-check as outstanding.
- `cdp(...)` in the harness is RAW CDP: it sends one method and returns the
  result, so it CANNOT subscribe to events - `Runtime.consoleAPICalled` is an
  event, not a method, and calling it as one throws "wasn't found". Collect
  page errors by injecting `window.addEventListener('error', ...)` before the
  run and reading the array back.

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
- Crew enrolment is DATA, not a hand-kept list. `/bots` derives the crew from
  `clips-company/config.yaml` (`server.py _crew_all()`), so a newly
  created bot shows up as soon as it is added there - the office must not keep
  a second hardcoded roster. Desks live in `bot-desks.json`
  (`<bot>: {seat, work, app}`); for workstations `seat` == `work` because the
  desk IS the seat and its chair is derived. A bot with no entry is AUTO-ENROLLED: `server.py ensure_desks()` runs on every
  `/bots` poll, assigns the next FREE workstation (persisted to `bot-desks.json`
  with `seat` == `work`), and when the office is full it APPENDS one more `desk`
  prop to `level.json` on a free 2x1 patch inside a room rect (`_free_desk_spot`).
  Crew discovery is wider than config.yaml too: `_crew_all()` unions Hermes
  `profiles/<name>/SOUL.md`, so a newly created bot shows up with no code edit.
  Two invariants keep that self-heal honest: build the EXISTENCE set from every
  prop in level.json (a `stool`/`chair` seat is a valid assignment - validating
  only against workstations marks valid leisure seats dangling and silently
  reassigns them), add each newly placed desk to the run's taken-set immediately
  (two bots discovered in the same pass otherwise get the SAME new desk), and
  treat a stored ref that no longer resolves as UNSEATED (re-seat it, never as
  taken). Append placed desks with explicit `w/h` (2x1) or occupancy maths sees
  a 1-tile prop. Verify idempotency by polling `/bots` twice and diffing bodies.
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

## Occluded tab = frozen sim: drive it, and pin state on ITS clock
- `requestAnimationFrame` is PAUSED ENTIRELY (not merely throttled) whenever the
  tab/window is hidden or occluded, including the headless harness page. An
  rAF-driven state machine then never advances: bodies halt mid-path with a
  non-empty `path`, `spd=0`, `odo=0` frozen, no exception thrown, `__errs`
  empty - it reads like a logic bug, not a stopped clock. Distinguish by
  evaluating `new Promise(r=>requestAnimationFrame(()=>r(1)))`: if the eval
  TIMES OUT, frames are not arriving at all.
- Durable fix in the renderer: a STALL WATCHDOG. Timestamp every frame; a 250ms
  interval that finds >600ms since the last frame advances the SAME update path
  from a timer. Keep simulating while occluded (state must not desync from the
  visible world) and skip only the paint. Clear the interval in `destroy()`.
- Verify without rAF via the module's own deterministic `step(ms)` when it
  exposes one: `for (var k=0;k<N;k++) office.step(50)` advances the sim AND
  paints in one call. Note the watchdog still interleaves real-time advances
  between your calls, so wall-clock independence is not guaranteed.
- PIN state for a proof frame against the SIM's clock, never the wall clock:
  `updateBody` compares `sitUntil` with the virtual clock that `step()` passes,
  so `sitUntil = performance.now()+600000` expires instantly once you drive
  with `step()`. Use `sitUntil = Number.MAX_SAFE_INTEGER` (plus `mustWork=true`
  when standing up is gated on `!mustWork`).
- PIXEL PARITY against the source texture beats an off/on region diff when the
  question is "which sprite is this": pin the camera
  (`cam.scale=1; cam.panX=0; cam.panY=0`), then map world->canvas as
  `px = world*cam.scale*dpr + cam.panX*dpr` with
  `dpr = canvas.width / canvas.getBoundingClientRect().width`. `TILE` is a
  module constant (`geo` carries `ox/oy` but NOT `tile`), and the office canvas
  is NOT the first `querySelector('canvas')` - pick the largest backing store.
  Compare `getImageData(rect)` with the source PNG re-drawn at the SAME
  computed fit (bottom-aligned, centred): the mean-abs-diff against the LIVE
  texture should be roughly half the MAD against the retired sprite (measured
  22-38 vs 42-54 across six desks). Pitfalls: `await` inside a `forEach`
  callback is a SyntaxError - use a `for` loop; bodies/nameplates overlapping
  the rect inflate MAD, so sample an unoccupied desk; copy the screenshot out
  of the shared `capture_screenshot()` tmp path immediately.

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
  `onload`, ON DUTY only when assigned. Card height keys off roster `scale` but
  stays bounded (~56-64px) so the grid stays uniform.
- Skin assignment is GATED on animation data. A sheet shipping only `rot_south`
  (the `industrial_*` sets, `minionchar`) has no `walk`/`sit`/`type` frames: the
  body slides frozen mid-stride and perches standing on its chair - the user
  reads it as "walking animations don't work / floating T-pose". The picker
  therefore tests `Object.keys(tracks.walk).length > 1 && (sit || type)` before
  assigning, REFUSES a static pick with that explanation, self-heals saved
  assignments once the roster is known (roster arrives AFTER `load()`, so the
  repair runs in the `initOffice(...).then(...)` handler, not at load), and
  `DEFAULT_ASSIGN` names only animated sets. The RENDERER still mirrors the
  source's lenient fallback (a rotations-only sheet sits/stands on its rot
  pose) - that is correct for the renderer and must not be used to justify
  assigning such a skin to a crew body.
- Picker ORGANISATION (user asked for "organise everything" like the original):
  the character grid is shelved per `source` - header + live count, cards sorted
  A->Z inside each shelf (`FULL ANIMATION SETS 5 characters`, `APPROVED ·
  SPRITES 96 characters` on this roster), search + filter run WITHIN shelves and
  empty shelves collapse. Static sheets are visually separated (dashed, dimmed
  cards) rather than mixed into the animated shelf, so the T-pose skins cannot be
  picked by accident. There is ONE `isAnimatedChar(c)` predicate
  (`Object.keys(tracks.walk).length > 1 && (sit || type)`) shared by the card
  class, the `animated` filter and the assign gate; verify its split against the
  raw roster before trusting any of them (see the `.length`-on-object trap in
  SKILL.md).

## Level / prop expansion (level.json)
- Schema: `level.props[] = {t, x, y, w, h, room}` in TILES (`TILE = 12`);
  `props.json` defines each `t` with `{w, h, blocks, flat, seat, png}`. The
  renderer anchors a prop's art at `(x + w/2, y + h)` and treats
  `blocks && !flat` as occupied tiles; `flat` (rugs) render under bodies and do
  not block. `w`/`h` in the level must equal the catalog def's.
- Seat anchoring has ONE discriminator: does the catalog def carry an authored
  `sit:{dx,dy,face}`? YES = leisure seat (`chair`, `stool`, `bench`), NO =
  WORKSTATION (`desk`, `desk2`, `pixelrig`, `console`, `consoleL`). Do NOT use
  `cat` alone - `bench` is `cat:"workstation"` yet ships a `sit` offset, and
  treating it as a workstation paints remaster desk art over its own sprite.
  Leisure seats: `py=(d.y+d.h+dy)*TILE+geo.oy`, SIGN from the
  bottom edge (negative = up into the art: chair -0.30, stool -0.33,
  bench -0.90, read off the sprite). Workstations are the OTHER case: the desk
  IS the seat and its chair is DERIVED, so they carry NO `sit` offset.
- Each seat carries `sit: {dx, dy, face}` in `props.json`, consumed by
  `seatSpot(d)` in starnet-office.js. `dx`/`dy` are TILE units relative to the
  prop's own box; `py = (d.y + d.h + dy) * TILE + geo.oy`. SIGN: `dy` is
  measured from the prop's BOTTOM edge - positive = further SOUTH (below the
  art, in mid-air), negative = UP into the art. Seat surfaces sit ABOVE the
  bottom edge, so dy is NEGATIVE: chair -0.30, stool -0.33, bench -0.90, read
  off the art (seat at 30/33/90% of sprite height from the bottom).
- Every workstation gets its chair DERIVED (never hand-placed), and the chair is
  drawn ONLY for an assigned desk:
  1. `deriveSeatAnchor(desk)` = StarNet `PropAnchor.deriveAnchor` ported: side order
     south,north,east,west turned by `r` (`turnSide` CW map), each side's tiles
     ordered centre-out (ties toward the higher index), first WALKABLE tile wins;
     face = `facingToward(tile, prop)`. For a 2-wide desk that is the RIGHT-hand
     south tile; for a 3-wide console the middle south tile.
  2. Feet = `seatFoot` (world.js:3689): `x=(cx+0.5)*TILE`, `y=ty*TILE+TILE-1`,
     where `cx = prop.x + w/2 - 0.5`, kept only when within half a tile of the
     anchor else the tile index (`seatCx`, :3681). On a 2-wide desk `cx` is the
     BOUNDARY between its two tiles - the sitter is centred on the DESK, not on
     a tile. `gotoSeat` still paths to the INTEGER anchor tile (BFS needs a
     tile); only pixels/feet use `cx`. East/west approaches set `cy` instead
     (:3673).
  3. Chair art draws at that SAME fractional anchor: pass
     `drawChairAt(tx,ty,cx,cy,face)` and take `sx=(cx==null?tx:cx)` for the tile
     origin. Drawing the chair on the tile centre while the body uses `cx`
     splits them by half a tile (the "chair sits at the side of the desk"
     bug). Sort key stays `(ca.ty+1)*TILE`; only assigned desks get a chair.
- PERCH LIFT + PAD are ONE coupled law (assets.js:703-712, world.js:3794):
  `seatLift = b.sitting && /\.(sit|type)\./.test(key) ? (b.seatLift || workstationLift) : 0`,
  with `workstationLift = isReviewSet(set) && b.sitting && !b.seated &&
  (b.working || b.goal==='work') ? 7 : 0` and `SEAT_LIFT = {stool:4, chair:2}`
  measured off the prop art. Whenever any lift applies the pad SWITCHES to the
  sit track's own bottom margin (`getTrackPad(key)` = padding of that track's
  first frame); anchoring a perched body by the standing foot-pad is exactly
  what floats it above the chair/stool. Keep `b.sitting` true for every perch
  and `b.seated=true` (+ `seatLift`) only for single-tile seat PROPS - a desk
  perch is `sitting && !seated`, which is what selects `workstationLift`.
  Live sanity metric: rendered-sprite-bottom minus `b.py` for a seated body
  within ~1-2px of a standing body's (~7.5-8.3 on this roster), not the
  ~4.3-vs-7.8 split the wrong lift/pad pairing produces.
  Hand-placing a `chair` prop on a derived anchor makes it BLOCK that tile, so
  the anchor falls through to a flank and the bot sits in the wrong place, and
  the legacy chair sprite then doubles with the derived one. Delete the
  stand-in chairs after switching to derived seating (`level.json.bak-*`
  before editing), then re-run the placement constraint pass.
- Do NOT gate sitting on a skin shipping `sit`/`type` frames. The original
  picks `pick(set,['sit','rot'],dir)`, so a rotations-only sheet (the
  `industrial_*` sets ship only `rot_*.png`) still sits, drawn on its stand pose.
  Blocking that leaves those bots standing forever and the desk's work/type
  animation never runs - it reads to the user as "animations don't play".
- `deskFor` must fall back to the `work` ref when `seat` no longer resolves
  (a removed chair prop must not silently demote a bot to positional seating).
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

## Workstation art = the LIVE remaster textures
- The desks/consoles you see in StarNet are NOT `assets/furniture/*.png`. Those
  legacy sprites are still shipped (and are byte-identical to the port's
  `furniture/desk.png`), but nothing loads them; the live renderer draws the
  remaster texture set. Copy these from the source tree:
  `industrial/workstation.png`, `industrial/workstation-compact.png`,
  `industrial/remaster/workstation-{e,n}.png`,
  `industrial/remaster/workstation-compact-n.png`,
  `industrial/chair-{s,e,n}.png`.
- Fit exactly like `IndustrialTextures.workstationFit()`: `compact =
  Math.max(w,h) < 30` (at TILE=12 every 2x1 desk is compact); name picks
  `remaster/workstation-e` / `remaster/workstation[-compact]-n` /
  `workstation[-compact]`; cabinet fraction `.75` for facing `e`, `.92` for
  north non-compact, else 1; `scale = min((w+2)/(fw*cf), (h+11.5)/fh)`; drawn at
  `x+(w-dw)/2, y+h-dh` (bottom-aligned, monitor overhang above the footprint).
  Chair: `scale = min(w/im.width, (h+4)/im.height)`, centred, bottom-aligned.
- Orientation (`viewOf`, ported from propsprites `viewAt`): `r` = quarter turns
  clockwise from the shipped south art, `m` = user mirror. Only props with
  authored turned views can turn (`canRotate = facings(id).length > 1`) - here
  that is the remaster desks. Resolution: `r=2` -> north crown, `r=3` -> east
  profile, `r=1` -> THE EAST PROFILE MIRRORED (there is no authored west view;
  west is derived as east flipped). Do NOT index art with
  `['s','w','n','e'][r]` - that ships an unmirrored side view for a west-facing
  desk. The `{south:0,west:1,north:2,east:3}` mapping belongs to the CHAIR's own
  facing (`drawSeatChair`), not to desk art selection.
- Odd turns on a remaster desk SWAP the stored effective box (2x1 <-> 1x2);
  even turns keep it. Mirror about the desk's own centre line:
  `translate(x+w/2,0); scale(-1,1); drawImage(im,-dw/2,dy,dw,dh)`.

## Station editor — BUILD MODE port (StarNet `frontend/app/build.js`)
- Tool ids/labels/keys are the original's: `select` 0, `room` 1, `hall` 2,
  `paint`→SURFACE 3, `reclaim`→DELETE 5, `prop` 6, `dupe`→COPY 8 (key 4 MOVE was
  retired upstream). BELT(7)/CONVEYOR LINES(9) are NOT editor tools in this port:
  the routing plan is DATA (`level.belts`, see the workflow-preview section) and
  the dry-run is toggled from the picker's `flow` button, not from build mode.
  `armTool('place'|'remove')` still works as aliases for `prop` / `reclaim`.
- Palette lives in `.sn-tools` (a grid item with `min-width:auto`): it MUST
  carry `min-width:0` and `.sn-strip` must be `min-width:0`, or the flex item
  blows out to min-content (~2846px) and `.sn-panel`'s `overflow:hidden` hides
  every button past the first three.
- Equipment browser = StarNet's shelves: `TIER_LABEL` (⚙ SYSTEMS / ✦ DECOR) over
  `CAT_LABEL` groups; `props.json` now carries `cat`/`tier` copied from the real
  CATALOG (43 of 48 ids matched by name; `cans/beltH/poster/parcels/chairbig`
  are local-only and get an assigned `cat`). `surface`/`stack`/`mount` are also
  carried where the source has them (`stack` on coffee/plant/boxes/speaker) —
  the editor's tooltips advertise them, but placement does NOT yet resolve a
  stacked host (no z-layer in the renderer): that is the one unported mechanic,
  not a stubbed one.
- Undo history is worldmodel-shaped: one deep snapshot per mutation
  (`{order,rooms,props}`), cap 120, redo stack cleared on a new edit. Push BEFORE
  mutating; a refused/invalid drag pops its own no-op entry. Both stacks hold
  `{label,doc}` — restoring a raw snapshot from one into the other's shape is a
  crash (`d.order` of undefined).
- Layout store `starnetOffice.layout.v1` now holds `{sig,props,rooms,order}`;
  `sig` covers props AND rooms/order/surfaces/floorPaint so editing level.json
  invalidates the override. Pre-room files (`items`) still load.
- Ghost tints: green legal / red refused / amber = the footprint touches a seat
  or work desk a bot is assigned to (`refsUnder`). Rooms also refuse <3×3,
  corridors <2 tiles or shorter than 3, anything overlapping an existing room,
  and anything covering a solid machine. Workstations add StarNet's
  `deskSeatFree(x,y,w)`: the row SOUTH of a seat/work prop must leave >=1 clear
  deck tile for the chair, so a desk pushed flush against another solid prop has
  nowhere to sit (refused at 2,0 with a desk filling the south row; accepted at
  1,0; all 19 shipped seats pass).
- Keyboard: 0/1/2/3/5/6/8 tools, Esc (drag→hand→tool→selection→exit),
  Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z / Ctrl+Y, Del/Backspace deletes the selection, arrows
  nudge ×1 (Shift ×5). R turns the hovered/selected prop clockwise (Shift = CCW)
  and M flips it (worldmodel `faceProp`/`mirrorProp`); only `canTurn` props obey -
  the remaster desks here - everything else reports 'only faces one way'.
  Rotation is an ordinary undoable mutation: pushUndo -> swap the effective box on
  odd turns -> `saveLayout()` -> `setAgents(agents)`. Its placement validator
  excludes the prop BY IDENTITY, so validate by temporarily assigning `p.w/p.h`
  and restoring them; passing a cloned rect makes the prop overlap itself and the
  turn always fails as 'blocked spot'. Guard `ev.target` against INPUT/TEXTAREA so
  the picker's search box keeps its keys.
- Build-mode UI verbs beyond the tool row (user expectation: "like the original
  one"): a PRESETS strip (DESK / DESK PAIR / CONSOLE ROW / WORKSHOP / STUDIO /
  FLOW LINE) where arming a kit then CLICKING THE DECK stamps every piece at once
  (`presetStamp(name,tx,ty)` validates all pieces BEFORE committing, one
  `pushUndo('preset '+name)`, `setAgents(agents)` re-seats); a top-bar zoom
  cluster (− / % / +) calling `zoomBy(f)` / `zoomReset()` because wheel-zoom is
  undiscoverable; and a selection inspector with turn/flip/duplicate/copy/delete,
  POSITION X/Y and WHO SITS HERE, shown whenever `selProps` is non-empty (not only
  under the SELECT tool). See "Build-mode chrome parity" below for the full
  chrome. Mirror is DATA (`m:1`) and MUST be honoured by the draw path too -
  `drawProp` flips about the prop's own centre line when `p.m`, otherwise the
  button appears to do nothing.
- SURFACE click: room rim tile → `wallStyle`/`wallMat`, interior →
  `floorStyle`/`floorMat`; drag paints per-tile `room.floorPaint[...]`, which
  `bake()` draws as a flat swatch + hairline cell edge.
- Placement re-seats the crew: set `layoutDirty=true`, then `setAgents(agents)`
  rebuilds bodies WITHOUT carrying px/py (a carried position leaves a bot seated
  on a tile whose chair was just removed). `setAgents` consumes the flag, so
  status polls keep the usual carry-forward behaviour.
- Verify: green ghost on a free tile vs red over an occupied one (numeric:
  crop the canvas region and compare avg RGB off/on — animated sprites make a
  whole-frame diff useless); place/reject/remove (`plant` ok, same-tile stack
  rejected, solid crate over a desk rejected, crate off-floor rejected, rug
  under a desk allowed); room + hallway drag, 3×3 rejection; LOUNGE deck oak→teal
  via SURFACE; undo/redo round-trip; reload and read `level` to prove persistence
  (props AND rooms survive).

  ## Parity target: faithful BUILD MODE (ported 2026-11-22)
  The tool table above is now the real one, taken from `frontend/app/build.js`:
  SELECT(0) · ROOM(1, click/drag to size) · HALLWAY(2) · SURFACE(3, room deck +
  material, plus per-tile `floorPaint`) · DELETE(5, incl. drag-across) · PROPS(6) ·
  COPY(8), with a build grid overlay, green/red/amber ghosts driven by validators,
  an undo stack and keyboard shortcuts. BELT(7) / CONVEYOR LINES(9) remain
  non-tools — the routing plan lives in `level.belts` and plays as a labelled
  dry-run (see the workflow-preview section), not as a build verb.
  - The MODEL side supports surfaces: `level.rooms[]` carries
    `rects / floorStyle / floorMat / wallStyle / tier / floorPaint`; the renderer
    consumes all of them (`FLOOR_STYLES` / `FLOOR_PITCH`), including per-tile
    `floorPaint` overrides drawn as flat swatches.
  - Equipment/catalog semantics: `props.json` now carries the source's
    `cat`/`tier` (plus `surface`/`stack`/`mount` where the CATALOG has them).
    CAPABILITY GATING (`grants` -> toolset -> capGate / withheld /
    capsSummary) is still unported and nothing ENFORCES it, but the `grants`
    field now exists as DATA for the 13 market props (workbench, INBOX/BAY/
    OUTBOX + the belt junctions, DISH, INTEL CAB, SERVER CART, STUDIO media
    studio) and is surfaced by `/office/market` + the ability registry. Treat
    toolset withholding as the unbuilt piece, not the field.
    `cl` does not exist anywhere upstream and `pw` survives only as a v7 window
    tag in design docs, so neither is worth mapping. Agent->desk binding upstream
    is `prop.agentId` + `assignDesk` (one desk per agent, derived room/tools);
    here it stays `bot-desks.json` because that file is the hub's source of
    truth for crew placement.

## Build-mode chrome parity (top bar · library tabs · selection inspector)
Ported onto `.sn-palette`, mirroring the original `#refit` chrome:
- **Top bar**: `BUILD MODE` · readout `OUTPOST · N ROOMS · N HALLS · N TILES ·
  N OBJECTS` (halls = rooms whose `kind === 'corridor'`; tiles = `geo.floor`
  size) · zoom cluster `− / <pct>% / +` (clicking the % resets to fit) ·
  `↶ UNDO` `↷ REDO` · `⊹ FIT` · `SAVE & EXIT` (exits build mode; the layout was
  already persisted by each mutation).
- **BUILD LIBRARY tabs** `Props · Rooms · Surfaces · Conveyors · Edit`
  (`S.tab`; picking a tool auto-switches to its tab). Props carries the
  source's search box over the existing tier/category shelves (match
  name/id/cat/label). Rooms = `ROOM ▸ TYPE` chips (HAB/BRIDGE/LAB/FOUNDRY/
  QUARTERS/STORAGE → `office.setRoomKind(k)`, honoured by room drag/dupe) plus
  the source's "a type is just the deck it starts with" note and
  `HALLWAY ▸ WIDTH` (1/2/3 tiles → `setHallWidth(w)`, feeds `STAMP.hall.width`).
  Surfaces = target tiers `▧ DECK / ▤ WALLS / ▥ SHELL` (`S.surfAxis`, passed to
  `setPaint(axis, ...)`) then the hue swatches and material chips. Conveyors = the
  source hotbar 1–8 (BAY, INBOX, OUTBOX, SPLITTER, MERGER, JOINER, FILTER, LOOP)
  each arming `armTool('prop', t)`. Edit = the presets strip + undo/redo.
- **Selection inspector** (`#refit-selection` equivalent) shows whenever
  `selProps` is non-empty, regardless of active tool: header (name + `✕`
  deselect), meta line `t · W×H tiles · facing <south|west|north|east>
  [· flipped] · drag it to move · arrows nudge`, buttons `TURN FLIP DUPLICATE
  COPY DELETE`, a `POSITION` X/Y pair with `APPLY POSITION`, and for workstations
  `WHO SITS HERE` with `NOBODY` + one chip per bot. Backing APIs:
  `selectionDetails()` (per-prop `{t,x,y,w,h,r,m,label,agentId,workstation}`),
  `duplicateSelection()`, `moveSelectionTo(x,y)`, `setPropAgent(t,x,y,agentId)`.
- An inspector field is only real if something CONSUMES it: `deskFor(id)` now
  falls back to a prop carrying `agentId === id` when the bot-desks.json ref no
  longer resolves, so clicking a WHO SITS HERE chip visibly moves the bot.
  Verify by assigning through `setPropAgent` and re-reading `deskFor`.

## Workflow preview — belts as routing data (shipped)
The office carries a routing PLAN as data and plays it as a declared dry-run; it is
not a job engine. No agent moves, no task row changes, nothing is spent.
- Data: `level.belts = [{kind, pts:[[tx,ty],...]}]`, kinds `feed / build /
  verify / retry / ship`. Machines are ordinary props whose `t` is one of
  `intake / bay / loop / outbox`, with an optional `label`
  (`INBOX / ENGINEER / TESTER / OUTBOX`) used for plates and captions. Props need
  BOTH a `props.json` entry (with `png`) and the PNG in
  `starnet-office/assets/furniture/` — copy the art from the source's
  `assets/industrial/approved-sheet/` (workbench, studio, intake/inbox, bay,
  outbox, filter/merger/splitter/joiner/loop, comms_dish, gigs_servercart,
  war_intelcab all exist there) and flag the entry `market:true` so
  `/office/market` serves it.
- Shipped layout (LOUNGE / r3): INBOX@(1,16), ENGINEER bay@(4,15), TESTER
  bay@(7,15), LOOP@(10,15), OUTBOX@(11,16); belts `feed`/`build`/`verify` hop
  along the machine row, `retry` runs a longer loop back to the engineer, `ship`
  reaches the outbox directly. Place machines on free patches INSIDE a room rect
  (a script asserting every footprint tile + every belt point is unoccupied beats
  hand-picking coordinates), and route belts with a tile BFS over
  floor-minus-footprints so the path never crosses a machine or a solid prop;
  then assert belt tiles are disjoint from machine footprints.
- GROUP PLACEMENT MUST BE SOLVED OFFLINE, and spawns are the usual culprit: a
  first attempt at this line put the ENGINEER bay over spawn (25,19) in the LAB,
  which sealed that spawn - and because `propValid` refuses any placement that
  leaves the deck disconnected, EVERY later place/move in build mode was refused
  ('blocked spot' everywhere). The symptom reads as 'build mode is broken', not
  as 'one bad prop'. Recipe that works: dump the renderer's authoritative state
  (`Object.keys(office.geo.floor)`, `level.props`, `level.spawns`) into a JSON
  file, run a python solver over that file (candidate footprints from
  floor-minus-existing-props, reject anything covering a spawn, flood-fill all
  spawns after adding the group, BFS each belt between machine-adjacent free
  tiles), then write level.json ONCE and reload. Note `loadPropOverrides()`
  renumbers `_id='p'+i` on load - identify workflow props by `t`/`label`, never
  by `_id`. Also give placed desks explicit `w/h` or occupancy maths reads them
  as 1-tile.
- Renderer law (in `starnet-office.js`): `drawBelts` (dark plate + crawling
  direction dashes keyed off the frame clock), `drawWorkflowRoles` (permanent
  role plate under each machine), and `wfTick(now)` — a script built lazily as
  feed → build → {approve ? ship : verify → retry}, retries capped at 3, drawn
  as a small crate at `wfPointAt(pts, dist)` plus a caption over the target
  machine and a status line that states "no agent runs · nothing is spent".
  Public surface: `setWorkflowPreview(on)`, `workflowPlan()`,
  `get wfDebug(){return {on,pos,caption}}`; picker toggle is the `flow` button.
- Arm the timer on the loop's OWN clock (`if(!wfReset) wfReset=now`), not
  `performance.now()` — `step()` passes a virtual clock, and a wall-clock reset
  makes the first tick read negative elapsed time.
- Verify by driving `office.step(400)` in a loop and sampling `wfDebug`: the
  position must advance leg by leg and the caption sequence must show
  INBOX→ENGINEER→TESTER→(LOOP→ENGINEER on a fail)→OUTBOX, with the retry branch
  reachable within a few runs. Screenshot the LAB region for the eyeball pass.

## Scraping a JS catalog/table out of a source file
- Match the ROW OPENING tolerantly: `\{\s*id:\s*["']([^"']+)["']\s*,(.*?)\},?\n`.
  Requiring exactly `{ id:` (single space) or single-quoted strings silently
  returns ZERO rows on double-quoted sources, and an empty parse reads as "the
  field does not exist" rather than "my regex missed". Always print the row
  count and compare it to the number of `id:` occurrences before trusting a
  zero/empty result.
- Parse scalars per-row with `key:\s*['"]([^'"]*)['"]` OR `(true|false)` - a
  missing key must default to null, never crash the loop.
- Python on this host needs native paths (`C:/Users/...`); `/c/Users/...`
  raises FileNotFoundError even though the same path works in bash.
- Cross-check footprints/fields against the HOST copy after merging: a
  catalog id present in both is a match, ids only in one are either local
  additions or renamed - assign them deliberately instead of dropping them.
