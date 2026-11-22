# StarNet 0.15.4 → Hermes Office parity audit
Updated: 2026-11-23

## Scope and preservation rules
- Reference source: `Downloads\starnet\starnet-0.15.4\starnet-0.15.4\frontend\app`.
- Target: `jarvis-network\starnet-office`, mounted by the Hermes dashboard at `app.html?dock=bots`.
- Local/private use only. Keep StarNet code, art and the Hermes integration separate so original assets can later be replaced by original Gideonatrix assets.
- Preserve Hermes server, agent data, tasks, desk assignments, saved layouts and browser storage. No reset, database mutation or backend replacement.
- This audit created no changes to application source code.

## Current state — verified from the installed files
| Area | Status | Evidence / notes |
|---|---|---|
| Dashboard integration | Present | `app.html` creates `#starnet-scene`, loads `/bots`, and mounts `StarnetOffice`. |
| Live Hermes roster | Present | Picker polls `/bots` and `/active-tasks` every 3 seconds; active agents are passed to the renderer. |
| Desk/app integration | Present | `bot-desks.json` binds agents to workstation/seat props and app kinds; clicking a bound workstation opens its app through the dashboard. |
| Character library | Present | 101 roster entries; the existing build report records 96 animated characters and valid preview assets. Picker rejects non-animated skins for crew assignment. |
| Sprite animation | Present | Renderer resolves directional pose tracks and frame timing; supports walking and sitting/typing tracks where available. |
| Room/floor rendering | Present | Rooms, floor materials, standing walls, props, workstation/chair rendering and lighting bake are implemented. |
| Navigation | Partial | Renderer has walkable-tile map and BFS pathfinding, plus basic movement/facing. It is much simpler than StarNet's full traffic/avoidance/navigation layer. |
| Idle behaviour | Partial | Current `updateBody` cycles idle, desk visits, sitting and random walking. It is not the full StarNet sentience/needs/curiosity planner. |
| Work state | Partial | Busy/pending states are polled and can send agents to their assigned workstation. Detailed task-aware behaviour, approvals and rich activity states are not ported into this renderer. |
| Furniture/build editor | Substantial port | Select, room, hallway, surface, delete, props, copy, selection, transforms, undo/redo, persistence and presets are implemented. Verify every currently exposed tool before claiming full parity. |
| Workflow preview | Partial | Current flow mode is explicitly a dry-run crate/route visualization. It does not itself execute Hermes jobs. |
| Social/ambient life | Not yet ported in this renderer | StarNet source includes social encounters, mutual glances, acknowledgment, gatherings, mimic/chase, needs, leisure, sleep, curiosity and personality/quirk systems. |
| Camera/arrival/cinematic states | Partial / not verified | Basic pan/zoom/fit exist. StarNet's follow-lock, idle director, awakening/arrival and camera choreography are not established as ported. |

## Runtime checks performed 2026-11-23
- `node --check` completed without syntax errors for `starnet-office.js` and `office-picker.js`.
- HTTP 200 from the local Hermes server for `/app.html`, `/starnet-office/roster.json`, `level.json`, `props.json`, `starnet-office.js`, and `office-picker.js`.
- HTTP 200 from `/bots` and `/active-tasks`; the latter currently reports the listed agents as idle.
- The existing `BUILD_REPORT.md` records prior real-browser verification of the character roster, room/furniture editor, persistence, undo/redo and interactions. That historical report is not a fresh visual check of the current live browser.

## Main parity gap
StarNet's original `world.js` is a 13,034-line live-world simulation. The current renderer is a 2,600-line standalone reimplementation with a deliberately small body state machine (`makeBody`, `pickTarget`, `startWalk`, `updateBody`). It has the visual and basic movement foundation, but not the full agent-life system.

The most concrete next slice is **purposeful object interaction**:
1. Port the source prop-use metadata into the local prop catalog (without changing existing footprint/build fields).
2. Add safe approach/occupancy/seat reservation rules.
3. Let idle agents deliberately use supported leisure objects, sit at seats, and lounge at couch/TV pairs.
4. Make all leisure behaviour immediately yield to a real Hermes task.
5. Add deterministic tests for reachability, occupied props, seat claims, task pre-emption and layout edits.

After that, add social/gaze/needs behaviours, then the more advanced traffic and cinematic systems. Keep these as isolated behaviour modules so original character art can be replaced later without rewriting the simulation.

## Change log
- 2026-11-23: Initial source/target audit. No application source files changed.

- 2026-11-23: Added the original prop interaction metadata (`use.kind`, `use.sit`, `use.approach`) to 13 matching entries in `props.json`. Existing footprint/blocking/build fields were retained. Backup: `props.json.bak-20261123-before-agent-interactions`. This is data preparation only; the renderer does not yet act on these new fields.
