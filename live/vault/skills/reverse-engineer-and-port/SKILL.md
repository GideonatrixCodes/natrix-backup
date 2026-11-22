---
name: reverse-engineer-and-port
description: Port a legacy visual system into the user's dashboard.
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [windows, linux, macos]
metadata:
  hermes:
    tags: [reverse-engineering, porting, verification, server-routing, end-to-end]
    related_skills: [app-ui-curation, dogfood, systematic-debugging]
---

# Reverse-engineer and port

Reverse-engineer a legacy or competing system's visual/asset layer and port it
into an existing dashboard, then repair and verify the dashboard's hosting
server before the team accepts any claim of done.

## When to use
- A legacy/competing system ships sprites, canvases, or a renderer you need on
  a dashboard (e.g. the Starnet station world into Agents Office).
- An endpoint or static route is reported 404 or down and needs a minimal,
  verifiable fix.
- Any time a source-of-truth claim ("9,160 PNGs, 99/99 sprites") needs
  corroboration before the team acts.
- A competing/legacy service or engine (HTTP API + its own state DB) needs its
  surface mapped and corroborated before you propose a port, a fix, or a
  migration. Recipe: `references/service-engine-re.md`.

## Always-on rules
1. **Corroborate before you agree.** Read the target's routing/source code AND
   hit the live endpoint; a reported 404 or tree-mismatch is a hypothesis
   until a probe returns what you expect.
2. **Verify with real read-back.** Read the file, curl the endpoint, query the
   DB, or capture the screen. Every "it works" must be backed by a fresh
   read-back - never a tab title.
3. **Serve files from a contained root.** Static routes enforce
   `Path.resolve()` + `Path.relative_to(root)`; a parent-equality check on the
   raw path makes legit subfolder assets 404 and lets `../` probes escape when
   the containment is missing.
4. **Compare against the RAW path.** Do not `lstrip("/")` before matching
   slash-prefixed constants (`"/"`, `"/app.html"`); lstrip turns `"/"` into
   `""` and strips the leading slash from `"/app.html"`.
5. **Restart through the supervisor, not hand-kills.** After a manual kill the
   watchdog relaunches `server.py`; its health probe confirms liveness only,
   not code change - re-probe endpoints after restart. In git-bash, prefix the
   command with `MSYS_NO_PATHCONV=1` (`MSYS_NO_PATHCONV=1 taskkill /PID <pid>
   /F`) or the `/PID` switch is path-mangled and rejected as an invalid option;
   `kill` does not terminate `pythonw.exe`. `powershell.exe -NoProfile -Command
   "Stop-Process -Id <pid> -Force"` also works, but can be refused on a
   protected instance - then report it rather than assuming the kill landed.
   Identify the listener PID via `(Get-NetTCPConnection -LocalPort <port>
   -State Listen).OwningProcess`, but CONFIRM that PID's CreationDate/
   CommandLine with `Get-CimInstance Win32_Process` before trusting the kill -
   a one-liner can resolve the wrong listener and the pre-edit server keeps
   serving old code.
6. **Show, don't claim - and LOOK before you say done.** Read HTTP status
   codes and bodies; a tab title is not a status. For any UI/design claim,
   capture a screenshot and actually look at it (vision) BEFORE reporting
   done: DOM text proving elements exist is not visual verification, and the
   user requires seeing it. If the vision backend is rate-limited (HTTP
   429), do not stall and do not claim it looks right - verify numerically
   (`scrollWidth` vs `clientWidth`, rects, node counts inside iframes) and
   state plainly that the eyeball pass is pending. An image-analysis reply that
   carries NO description of the image (only a wrapper line) is not a visual
   read - treat it as absent and say so, then verify numerically.
7. **Fidelity first, then headroom.** When polishing a ported/legacy visual
   system, make it behave like the ORIGINAL first and leave deliberate room for
   improvement - the user asks for "works the same way as the original, with
   room for improvements", not a redesign. Match the source's constants,
   conventions and draw order before proposing any change to them. Enumerate
   the source's interactive VERBS (place / remove / paint / drag / click-to-open
   / presets ...) and confirm each has a counterpart in the port before calling
   it done: a whole verb can be missing while every visible asset looks right.
   Enumerate the original's OWN tool table before you design the port's UI, not
   at the end as a checklist - otherwise you ship a plausible reduced subset
   (two buttons where the original has a ten-tool editor) that passes your own
   smoke test and still reads as "not the same" to the user. Orientation/mirror
   state is first-class DATA, not a draw flourish: a prop's `r`/`m` changes its
   footprint (w/h swap on quarter turns), which side an agent approaches from,
   and which art variant is drawn - ignoring it breaks three subsystems at once
   and reads as "props don't rotate".
8. **Syntax-check the extracted inline scripts after EVERY dashboard JS edit.**
   `node --check` each `<script>...</script>` block pulled out of the HTML (the
   patch tool can embed a literal `\n` or split a block, and one bad token kills
   the WHOLE page's script - every tab silently dies). Then grep the file for
   duplicate `function <name>` declarations: the last one wins at runtime, so a
   stale copy from an earlier insertion silently overrides the edit you just
   made and the page keeps serving old behavior.
9. **Port a field only where something consumes it.** Before mapping a source
   system's data layer (capability grants, toolset gating, conveyor routing,
   mount/stack axes), find the HOST app's consumer first. If nothing reads it,
   either build that consumer or name the gap plainly - inert schema in the
   ported file looks shipped and misleads the next session into thinking the
   feature exists. The same rule for mechanics: a behaviour that needs a
   renderer axis the port lacks (a z-layer for stacked furniture, a baked
   routing graph for belts) is reported as UNBUILT with the missing piece
   identified, never approximated with a flag that no code honours.

## Procedure
1. **Read, do not guess.** Paginate read_file until you have exact markup and
   routing code around the region. For a large reference file (>~3k lines),
   do not read it serially into context: fan out 2-4 parallel subagent
   extraction briefs (editor mechanics / data model + bake pipeline / domain
   semantics), each returning exact identifiers and NO file dumps, and
   synthesize the design from those. State the parity target up front so the
   children extract the behaviour, not just the structure. SPOT-CHECK the
  identifiers they return against the real source (`grep <symbol>`) before
  designing against them: a child's "no such field anywhere" is a finding
  about the source, and building around an unverified identifier (or inventing
  a replacement for one it could not find) costs a whole build cycle.
2. **Enumerate the asset library.** Walk canonical dirs; record the character
   set, animated chars, and prop counts. Cross-check any prior inventory
   claim.
3. **Corroborate the reported bug.** Run the probe the team reports failed
   (curl or python urllib), read the code path it hits, and note expected-vs-
   actual. Record both before changing anything.
4. **Land the smallest verifiable patch.** patch() with exact old_string incl.
   next line as context; single-line deletes without context fuzzy-match wrong
   spans. Serve from a contained root (`resolve()` + `relative_to(HERE)`).
5. **Restart through the supervisor.** Kill by the PID the supervisor spawned
   (`taskkill /PID <pid> /F`, or `powershell.exe -NoProfile -Command
   "Stop-Process -Id <pid> -Force"`; `kill` does not terminate `pythonw.exe`),
   let the watchdog relaunch, then re-probe the endpoints.
6. **Re-probe until green.** Hit the endpoints and read the bodies. A 200 must
   carry the right bytes (roster JSON, JS, PNG all > 0 bytes); a 404 must be
   confined to the root (traversal probes return 404).
7. **Report with proof.** Show the real HTTP status + byte size and a
   screenshot or file read for each claim.

## Common pitfalls
- A self-healing / auto-assignment loop (grant each discovered entity a free
  resource: desk, seat, id, slot) must be idempotent in BOTH directions. Add
  every placement it makes to the run's OWN taken-set inside the same pass, or
  the next entity is handed the same resource twice; and validate each STORED
  reference against LIVE state before treating it as satisfied, or an entry
  pointing at a since-removed object reads as "already assigned" while its
  target no longer exists. Build the existence set from the WHOLE collection,
  not only the subtype being handed out - checking leisure seats against a
  workstation list alone marks valid records dangling and silently reassigns
  them. Prove idempotency by polling the endpoint twice and diffing the bodies,
  not by inspecting the code path once.
- Multi-piece placements (preset kits, machine groups) must be ATOMIC: validate
  EVERY piece against the placement rules before committing ANY, commit them in
  ONE undo entry, then re-seat/rebuild once. A stamp that drops its first desk
  and fails its second leaves a half-built layout the user has to clean up, and
  per-piece undo entries make "undo" restore only part of the kit.
- Verify a persisted-data edit by reading the file back IN THE SAME PROCESS,
  immediately after the write, and again after a few seconds - never from the
  writer's own print. Mirrored/junctioned project dirs on this host can show a
  stale copy moments after a successful write, and a "wrote N" line plus a
  later read of the OLD value otherwise reads as a failed edit (or as a broken
  script) instead of a sync race.
- Before probing what a page SHOWS from an edited source file, clear its
  persisted client-side override (e.g. `localStorage['starnetOffice.layout.v1']`)
  and reload - a saved override silently replays stale coordinates/props over
  the file you just changed, so the probe reports your edit as not working.
- **Port the LIVE renderer's assets and laws, not the asset tree.** A sprite
  copied from the source can be byte-identical and still be DEAD art: grep the
  source for who actually loads that path (an image-name table, a draw-dispatch
  function) before assuming the file you found is what users see. Legacy
  `furniture/*.png` sets routinely survive next to the live texture pack
  (`industrial/workstation*.png`) that the renderer really draws, and shipping
  the retired copy passes every visual smoke test while reading as "not the
  original" to the user. Same discipline for MECHANICS: find the function that
  DERIVES the behaviour (seat anchor, facing, draw order) instead of the data
  file that merely stores a lookalike field.
- Tightening a placement/validation rule can invalidate state that ALREADY
  exists, and a rule that refuses everything is indistinguishable from a broken
  rule. Roll a new rule out in three steps: (a) PROBE THE SHIPPED DATASET -
  count how many existing records would now fail it, by evaluating the same
  predicate over the live level/state; if any do, gate the rule to NEW
  placements only or soften it, because pre-existing objects suddenly read as
  invalid and their drag/delete paths start snapping back or refusing;
  (b) prove REFUSAL on a constructed failing case through the app's OWN
  placement API, asserting the state did NOT change; (c) prove ACCEPTANCE on a
  near-miss control (the same call one tile away, or one field changed).
  Report the probe count with the two test results.
- A blank/crummy tab title is not an HTTP status - it can be 200, 404, or
  connection refused. Read the status code and body.
- Hand-killing a supervisor-managed process does not prove the new code is
   running. Re-probe endpoints after the supervisor settles, and confirm the
   listening PID actually changed - a stale pre-edit instance otherwise keeps
   serving the old code and your re-probe reads as a failed fix. Enumerate EVERY
   listener, not just the first row: `Get-NetTCPConnection -LocalPort <port>
   -State Listen` returns one row per owning PID, and with Windows
   `SO_REUSEADDR` several instances can bind the same port and round-robin your
   requests - a stale copy answering half the calls reads as an intermittent,
   unreproducible bug in the NEW code, not as duplicate processes. Kill all
   owners, start exactly one, then re-probe twice and compare bodies.
- A watchdog that health-probes an endpoint which is DARK during a long init
  spawns a duplicate on every probe miss, and the duplicates accumulate.
  Bind and serve `/health` BEFORE the heavy init (report a `loading` flag the
  probe accepts), or guard the spawn with a PID file / existing-process check.
  On Windows `SO_REUSEADDR` lets multiple instances bind the same port, so
  "the port bind guards against a second instance" is false.
- Writing downloaded bodies to `/dev/null` on this host reports `size=0` even
  on 200; write to a real file (the hermes scratch dir) to get an accurate
  size.
- Perf claims need a COLD load. The browser cache makes a re-test read far
  better than the user's first load, so disable it (CDP
  `Network.setCacheDisabled` with `cacheDisabled:true`) before timing, report
  time-to-READY plus the resource/image count, then re-enable. A warm-cache
  number does not reproduce on a fresh profile and will be used against you.
- UI icons/avatars shipped at 300-1250px but shown at 22-46px are pure load cost, and they are part of the cold-load path you are trying to make fast. Downscale to ~4x the display size (LANCZOS, alpha channel kept), back up the originals to a sibling `*-backup/` dir, then verify with `naturalWidth` on the live page plus a vision check. A 1.31 MB logo rendered at 22px is a ~98% weight saving; do this audit on every ported surface, not just the hero assets.
- A content-type map that omits an extension 404s that file type even when
  containment is correct. `.html` is the usual omission: a subfolder page
  404s while its `.js`/`.png` siblings serve. Check the extension set, not
  just the containment.
- A page with a continuously animating canvas (requestAnimationFrame loop)
  can starve the main thread: CDP `Runtime.evaluate` and
  `Page.captureScreenshot` time out. First rule out the hidden-tab artifact
  (the tab-visibility pitfall below), then confirm it is the page, not the
  harness, by evaluating a trivial expression on a light page (`about:blank`);
  if that returns, the heavy page is the cause. When you cannot pause the
  loop, verify programmatically instead of visually: expose the state you
  care about (a getter on the module's public surface) and dispatch synthetic
  events (`new WheelEvent('wheel',{deltaY,cancelable:true})`,
  `new PointerEvent('pointerdown'/'pointermove'/'pointerup',{clientX,clientY})`)
  inside ONE `Runtime.evaluate`, then read the state back. No vision or
  screenshot needed, and it works while the loop is saturating the thread.
- A hidden/backgrounded tab throttles rAF to 0 and stops IntersectionObserver
  callbacks, which looks exactly like a heavy frame loop or a broken lazy
  loader. Call `Page.bringToFront` before measuring frame rate or IO-driven
  loading, and re-measure with the tab in front before reporting a perf bug.
- An rAF-driven canvas SIMULATION (not just its animation) freezes wholesale
  when the page is occluded: no frames are delivered at all, so bodies halt
  mid-path with a non-empty path and `spd=0`, `odo` frozen, and NO exception -
  it reads as a state-machine bug, not a stopped clock. Diagnose with
  `new Promise(r=>requestAnimationFrame(()=>r(1)))`: an eval timeout means no
  frames are arriving. Fix it in the renderer with a STALL WATCHDOG (timestamp
  each frame; a timer advances the same update path when frames stop, skipping
  only the paint, cleared in destroy), and verify by driving the module's own
  deterministic `step(ms)` in a loop instead of waiting on wall clock. When you
  must hold a pose for a screenshot, pin it against the SIM's virtual clock
  (`Number.MAX_SAFE_INTEGER`), never `performance.now()+N`. Recipe incl. the
  world->canvas pixel-parity mapping: `references/starnet-office-port.md`.
- When the source's engine mechanic is too large to port whole, ship its ROUTE as
  a labelled DRY-RUN rather than faking live execution: store the routing graph
  as data (belts/edges between machines), animate a token over it, let every
  node state its role, and say in the UI that no worker/job/spend is involved.
  A preview that declares itself reads as a feature; the same visuals wired to
  nothing read as a lie. Recipe + shipped example:
  `references/starnet-office-port.md` (workflow preview).
- After an undo/redo that restores a SNAPSHOT, re-read the entity by LOOKUP, not
  through the reference you mutated: the restore swaps in cloned records, so the
  old object is stale and reading it reports the POST-mutation values while the
  scene is actually restored - the probe then reads as "undo didn't work".
- A canvas that PAUSES DRAWING while offscreen (IntersectionObserver gating)
  keeps its last painted frame, so a screenshot taken after you dispatch events
  shows the PRE-event scene and reads as "the overlay never rendered". Force a
  repaint before shooting - call the renderer's exposed deterministic
  `step()`/`advance()`, or re-dispatch with the tab in front - then sample a
  pixel inside the expected rect to confirm the draw happened.
- On an ANIMATING canvas, a whole-frame pixel diff is worthless: moving sprites
  dominate it. Compare the average RGB of the exact target region with the
  feature OFF vs ON - a shift inside the region while the surrounding pixels
  stay put is the proof. Crop and upscale that region for the eyeball pass.
- `capture_screenshot()` reuses ONE tmp path, so consecutive captures silently
  overwrite the file you meant to keep. Copy each capture to a scratch dir as
  soon as you take it when you need more than one, and vision-check the copy.
- A FULL-PAGE screenshot of a dense dashboard is too small for a vision pass:
  tiny control labels get truncated or invented and a scrolling thumbnail strip
  is reported as missing. Crop the exact element rect (`getBoundingClientRect`),
  upscale ~2x with LANCZOS, and vision-check the CROP; use the full frame only
  to confirm overall composition.
- Lazy-loading a long grid: set `data-src` (not `src`) and let an
  IntersectionObserver (`root` = the scroll container, `rootMargin` ~240px) set
  `src` when a card nears the viewport, with a no-IO fallback. Verify by
  counting `img[src]` after `Page.bringToFront` - a loader that never fires looks
  exactly like a broken grid (every card blank).
- Responsive/layout claims need a real viewport, not one size. Drive CDP
  `Emulation.setDeviceMetricsOverride` ({width,height,deviceScaleFactor}) and
  `Emulation.clearDeviceMetricsOverride` to reset, then measure
  `getBoundingClientRect()` at each size. A hard pixel column (e.g. a fixed
  rail) squeezes the flexible pane at narrow widths - use `min(<px>, <vw>)`
  tracks and verify at both ends.
- An API's own summary can disagree with the engine's state store. Read the DB
  read-only (`file:<path>?mode=ro`) and corroborate both; the DB is
  authoritative for persisted state, and a "done" row can still have produced
  zero output. Recipe: `references/service-engine-re.md`.
- Canvas renderers: bake every static layer (floors, walls, light/shadow
  overlays) into ONE offscreen canvas at init and keep per-frame work to the
  moving entities. Every extra full-canvas blit per frame is a frame-cost
  suspect; pre-sort static render items once and merge only the movers into a
  reused array. Cap dpr at 2 and pause DRAWING (not the rAF loop) while the
  canvas is offscreen. Recipe + measured baseline:
  `references/starnet-office-port.md`.
- Expanding a tile level (placing props) can seal a corridor or overlap solids.
  Place with a constraint pass - every footprint inside one room, no two solid
  props overlapping, spawns clear - and re-run a flood-fill connectivity check
  after EACH placement; one dropped prop can make the whole map unwalkable.
  Worse, a level that ALREADY fails that check (a big machine group parked over
  a spawn tile, a sealed corridor) makes the same validator reject EVERY later
  placement - building reads as completely dead, not as one bad prop. When
  adding a GROUP of large props, do not click them in and debug live: solve the
  arrangement OFFLINE first (dump the renderer's authoritative floor/prop state,
  search candidate footprints for one with no overlaps, no covered spawns and
  post-placement spawn-connectivity, compute belt paths by BFS over
  floor-minus-footprints), write the level once, then reload and re-run the
  checker. Recipe: `references/starnet-office-port.md`.
- A sprite set drives the BODY, not just the portrait: a sheet that ships only
  `rot_*` frames (no `walk`, and no `sit`/`type`) slides frozen mid-stride, and
  if perching is allowed it then stands ON its chair in a T-pose. Check the
  character's asset folder/track list BEFORE assigning it to a live body, and
  treat `walk` frame count > 1 plus (`sit` or `type`) as the animated-skin test;
  refuse the assignment in the UI with the reason, self-heal any saved pick that
  fails it, and never promise "full animations" from a single-frame sheet.
  Mirroring the source's own lenient pose fallback is correct for the RENDERER
  and still wrong for a roster - keep the two decisions separate.
- A classification predicate that reads `.length` on an OBJECT
  (`(c.tracks.walk || {}).length`) evaluates to `undefined` -> falsy -> EVERY
  record falls into the fallback bucket. The page then reports 101/101 static
  skins (or 0 matches for a filter) and it reads as corrupt roster data, not as
  a broken counter. Count map entries with `Object.keys(m).length`, and before
  shipping any badge/filter/gate that depends on the split, ASSERT the numbers
  against the raw data file (a one-line python over the JSON). One helper feeds
  the card badge, the `animated` filter and the assign gate - a silent zero
  breaks all three at once.
- A replacement viewport does not survive a new tab:
  `Emulation.setDeviceMetricsOverride` applies to the CURRENT tab and is reset
  by `new_tab`. Set it AFTER opening the tab, then navigate, and re-apply it in
  every call that opens a new tab - otherwise your "1440x900" measurement
  silently runs at the harness default and the layout reads as broken.
- A cache-buster appended with `?` to a URL that already has a query string
  overwrites the real parameter (`...?dock=bots` + `?cb=1` makes the mode
  `bots?cb=1`), so the app loads the wrong view and the probe reads as a broken
  page. Use `&` whenever a query string is already present.
- Renderer anchor offsets have a SIGN, and the intuitively-positive one is
  usually wrong. In the starnet renderer `py = (d.y + d.h + dy) * TILE` puts
  the anchor BELOW the prop's bottom edge for `dy > 0` - mid-air south of the
  furniture - while the seat surface is ABOVE it (`dy < 0`). Never carry an
  offset over from a sibling prop or an earlier heuristic: derive it from the
  art, then verify the sign by computing the overlap BEFORE editing.
- Split the PATH anchor from the RENDER anchor. A source that paths to an
  integer tile frequently renders feet at a FRACTIONAL prop centre
  (`prop.x + w/2 - 0.5`), so even-width furniture seats BETWEEN its two tiles;
  snapping the render anchor to a tile centre parks the body and its chair half
  a tile to one side. Port both numbers: BFS keeps the integer tile, every
  pixel/feet/chair draw uses the fractional one.
- Ground-anchor constants arrive as a COUPLED SET. A perched/seated pose
  normally adds a per-seat LIFT *and* switches the bottom-pad source from the
  standing foot-pad to the SIT TRACK's own measured margin; porting only the
  lift, or only the pad, leaves bodies floating or sunk. Measure the rendered
  sprite-bottom minus the logical py for a seated body against a standing one in
  the live scene (~1-2px apart is parity) before calling the anchor right.
- A state-polling renderer has a poll-then-apply race. An async status fetch can
  resolve before the scene object exists, so `if (scene) scene.setAgents(...)`
  silently drops the first update and the crew mounts with empty state. Apply
  the crew once the scene reports ready, not only from the poll.
- A rebuilt entity must NOT inherit the old position when its WORLD changed.
  Two triggers: the state changed (`idle->sit`), and the layout changed (a prop
  was placed/removed). Carrying `px/py` across either leaves the body standing or
  sitting where the furniture USED to be. Keep `dir`/`dir8`/`faceA`
  unconditional; gate `px/py/tx/ty` on `old.state === new.state`, and have a
  layout mutation set a dirty flag that the rebuild consumes exactly once, so
  the following status poll returns to normal carry-forward.
- ONE writer for a persisted layout, and never two overlapping stores. If build
  mode saves the whole layout under key B while drag-move still writes index
  overrides under key A, then after any build action key A is silently ignored
  on load - drags look fine live and revert on reload. Give moves, additions and
  removals the same save function, and read the older key only as a migration
  path. Guard the stored layout with a signature of the shipped source data so
  an edit to that source invalidates the override instead of replaying stale
  coordinates - and include EVERY editable field in that signature (props +
  rooms + order + surfaces/paint); a signature over props alone lets an edited
  source file replay stale room geometry.
- When the vision backend is rate-limited, do not stall and do not fall back to
  prose: verify placement NUMERICALLY. Composite the exact draw rules offline
  (prop bottom-aligned at `(p.y+p.h)*TILE`, body feet at the anchor, furniture
  drawn after the body) and report the overlap in px. "0 of the character's
  foot rows touch the furniture" proves a floating sprite as firmly as a
  screenshot; one `vision_analyze` on that composite then confirms the look.
- A global reading `undefined` while its `<script src>` is present in
  `document.scripts` and was fetched is a TORN/partial page load, not a code
  regression. Re-navigate and re-check before reporting a break - the same
  page mounts cleanly seconds later.
- A helper declared as `function name(){}` INSIDE an `if`/`for` block is
  block-scoped under `'use strict'`, so it is invisible to the outer scope.
  Putting it on a returned API object (`{foo: foo}`) then throws
  `foo is not defined` at MOUNT - long after `node --check` passed. Hoist any
  helper the module's public surface references, and treat a green syntax check
  as "parses", never as "mounts": the live page is the only proof.
- Undo/redo stacks must hold the SAME record shape. Storing `{label, doc}` in
  one stack and a bare snapshot in the other makes the cross-restore read a
  field off `undefined` and crash the page the instant the user hits redo.
  Snapshot BEFORE mutating (never after), and pop your OWN no-op entry when a
  drag/nudge is refused - otherwise history fills with entries that restore the
  state the user is already looking at.
- A control strip injected into an existing dashboard pane gets CLIPPED before
  it wraps. Flex/grid children default to `min-width:auto`, so a wrapping
  toolbar sizes itself to MIN-CONTENT (a row of buttons easily reaches thousands
  of px) and the host panel's `overflow:hidden` hides everything past the first
  few controls - while the element's own `getBoundingClientRect()` cheerfully
  reports that huge width, so measuring the box does NOT catch it. Set
  `min-width:0` on the injected container AND on any scroll strip inside it
  (`flex:1 1 auto; min-width:0`), then verify by counting VISIBLE controls.
- Drag-to-size controls must update their CURRENT point in the move handler.
  Capturing only the start point on pointerdown (or never writing
  `drag.b = tile` in move) collapses every drag to a 1-tile stamp that still
  passes a "something got created" smoke test. Verify with a TWO-POINT
  synthetic drag and assert the resulting rect/dimensions, not merely that a
  new object appeared.
- A canvas click-to-action must be separated from a drag: record the down
  point, set a `moved` flag past ~5px, fire the action on `pointerup` only when
  `!moved`, and never on `pointercancel`. Compute the target's screen coords
  from the rect of the element that will actually receive the event (the
  canvas), not its container - a container rect is offset from the canvas, so
  the probe clicks empty floor and the handler reads as broken. Confirm the
  mapping with `document.elementFromPoint(x,y)` before calling it a miss.
- browser_exec runs your snippet as PYTHON around the helpers: a bare
  `var x = ...` (or any JS statement) inside the `code=` string is a Python
  SyntaxError, and `sleep()` does not exist - wrap everything in `js("...")`
  expression strings (no `var` declarations) and wait with `time.sleep()`. A
  harness-level SyntaxError reads identically to a page bug; check which
  side threw before debugging the page.
- To let a browser page launch a desktop app (Electron etc.), don't fight
  popup blockers - add a small allowlisted spawn endpoint on the hosting
  server (`GET /launch?app=<name>` -> detached `Popen([exe, "."], cwd=<app>)`)
  and have the UI call it. Recipe incl. embedding the real Electron renderer:
  `references/dashboard-embed-electron.md`.
- An embedded desktop-class app in a dashboard pane is usually WIDTH-starved,
  not CSS-broken: measure `scrollWidth - clientWidth` inside the iframe at
  2-3 viewport widths before touching styles. Reclaim room first (focus mode
  that hides the host rail, toggled from the view-switch function so it
  always resets), then add a media-query scroll guard to the SERVED COPY of
  the app's `index.html` for genuinely narrow panes. Re-measure to 0px
  overflow at both ends. Recipe: `references/dashboard-embed-electron.md`.

## References
- `references/confirmation-protocol.md`
- `references/routing-containment.md`
- `references/dashboard-embed-electron.md` — embedding a real Electron app's
  renderer inside the dashboard: engine CORS allowlist, serving the built
  `out/renderer`, iframe wiring, and the `/launch` desktop-app spawn endpoint.
- `references/starnet-office-port.md` — concrete integration map: files, routes,
  roster.json shape, picker shelf organisation + animated-skin gate, desk
  self-heal/auto-enrol, seat anchoring (authored `sit` offsets vs DERIVED
  workstation chair) + draw order, the LIVE remaster workstation/chair texture
  set and its fit geometry, the faithful BUILD MODE toolset (rooms/hallways/
  surfaces/select/copy/presets/view/undo) + layout persistence, the equipment
  catalog shelves (`cat`/`tier`/`surface`/`stack`/`mount`), scraping a JS
  catalog with a tolerant regex, and the two honestly-unported pieces
  (capability gating, stacking z-layer).
- `references/service-engine-re.md` — mapping/corroborating an HTTP service or engine (openapi contract, read-only state DB, per-job logs, state-machine trace, editing-surface pass) and extracting a competitor's render contract (crop/caption/layout constants) as data.