# Agents Office (starnet-office.js) — behavioural rules + verification

The renderer is dependency-free canvas (`jarvis-network/starnet-office/`),
mounted into the dashboard's Workflow view by `office-picker.js`. Art is
StarNet-derived; license boundaries live in that repo's headers.

## Seats are sat ON, never pathfinded ONTO
- Solid props (`blocks:true`) are invalid BFS targets. Walking "south of the
  desk" used to land exactly on the chair tile (desk row y=1, chair y=2), so
  pathing failed and bodies stood/woke INSIDE furniture. Resolve an APPROACH
  tile (walkable adjacent, south preferred) and perch from there.
- Chairs tucked flush between desks have NO walkable adjacent tile — fall back
  to the nearest walkable tile within ~3 rings; give up only then.
- Wake/stand happens on the approach tile, never inside the seat prop.

## Work must persist (this is what "bots going to their computer" means)
- Busy OR pending = hold the post indefinitely (`mustWork`), pose `type.*`
  while busy. A finite sit timer reads as "wandered off mid-task".
- Skins without sit/type tracks (rotations-only sheets) STAND at the desk
  facing it — never park a standing sprite inside a chair to fake a perch.
  Check `tracks.sit || tracks.type` per assigned character.
- Sit-capable skins perch using the CURRENT frame's own bottom padding
  (measure foot pad per resolved frame): sit art carries different margins
  than stand art; anchoring a sit pose by a standing pad floats/sinks it.

## Status polls rebuild entities — make rebuilds idempotent
The picker polls `/bots` + `/active-tasks` every 15 s and calls setAgents,
which rebuilds bodies via makeBody (spawn placement). Without explicit
continuity EVERY bot teleports to spawn and re-walks on every poll. Carry
position, dir, path, goalDesk, sit state/timer, and an `atPost` flag forward;
when a path is carried, re-run BFS from the carried position (absolute
waypoints from spawn are stale).

## RUN clocks (the original's signature detail)
Port of StarNet `drawRunClocks`: world-space phosphor `RUN m:ss` tag at each
desk with a live run, anchored at the desk prop's right edge +1px, font
`7px 'Courier New'/VT323`, fill `#9adcb0`, shadow `#62ff9e`; neighbouring tags
step up a 9px line until clear so side-by-side desks never merge into one
string. Start the clock when the body actually reaches the desk.

## Desk click -> that bot's app
`openPropApp(prop)` fires from pointerup(!moved) AND a plain `click` fallback
(some sinks deliver mouse events without pointer events) AND the explicit API.
Wire `onOpenApp` to resolve the REAL parent window (`window.parent!==window`)
and call its `openWin(appKind)`; `bot-desks.json` maps bot -> {seat, work,
app}. Keep the mapping in DATA (level.json coords), and verify refs against
actual prop placements before blaming the walker.

## Verification without a live rAF loop
- `Office.step(ms)`: advances all bodies and paints one frame; drive hundreds
  of steps, then read `debug()` / `approachFor(id)` (route, pathLen, canSit,
  mustWork, ap) as JSON. This is the ground truth; rAF in a hidden harness tab
  never fires.
- Feet-tile audit: convert px/py -> tile via geo origin, check the tile
  against the bot's own seat/work prop boxes; assert no SOLID prop contains
  the feet tile and the tile is within ~2 of the seat.
- Vision checks (contact sheet + vision_analyze) corroborate, but small
  sprites get mis-mapped between rooms — trust numeric audits over
  per-character visual claims at this scale.
