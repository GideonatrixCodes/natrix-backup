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
| Idle behaviour | Partial | `updateBody` includes deterministic personality, object discovery, needs/mood-aware leisure/rest selection, favourite hangouts, companion-follow and short chase behaviour; full StarNet planning remains unported. |
| Work state | Partial | Busy state, active-task state, per-agent pending/processing queue counts, work-priority routing and Focus Mode are integrated. Office reflects Hermes work state; it does not dispatch or execute jobs itself. |
| Furniture/build editor | Substantial port | Select, room, hallway, surface, delete, props, copy, selection, transforms, undo/redo, persistence and presets are implemented. Verify every currently exposed tool before claiming full parity. |
| Workflow preview | Partial | Current flow mode is explicitly a dry-run crate/route visualization. It does not itself execute Hermes jobs. |
| Social/ambient life | Partial | Personality, curiosity, six local needs/mood, greetings, affinity, companions, three-agent huddles, mimic beats, favourite hangouts and short companion chases are implemented. Per-agent queued/active work blocks ambient behaviour; Focus Mode pauses all optional social/leisure behaviour. |
| Camera/arrival/cinematic states | Partial / not verified | Basic pan/zoom/fit exist. StarNet's follow-lock, idle director, awakening/arrival and camera choreography are not established as ported. |

## Runtime checks performed 2026-11-23
- `node --check` completed without syntax errors for `starnet-office.js` and `office-picker.js`.
- HTTP 200 from the local Hermes server for `/app.html`, `/starnet-office/roster.json`, `level.json`, `props.json`, `starnet-office.js`, and `office-picker.js`.
- HTTP 200 from `/bots` and `/active-tasks`; the latter currently reports the listed agents as idle.
- The existing `BUILD_REPORT.md` records prior real-browser verification of the character roster, room/furniture editor, persistence, undo/redo and interactions. That historical report is not a fresh visual check of the current live browser.

## Main parity gap
StarNet's original `world.js` is a 13,034-line live-world simulation. The current renderer is a 2,600-line standalone reimplementation with a deliberately small body state machine (`makeBody`, `pickTarget`, `startWalk`, `updateBody`). It has the visual and basic movement foundation, but not the full agent-life system.

The purposeful-object, personality/curiosity, needs/mood, social-intelligence and advanced agent-life slices are now implemented and browser-tested. Remaining major gaps are long-term relationship persistence, richer companion routines, larger social groups and advanced traffic/cinematic systems. Keep these systems isolated so original character art can be replaced without rewriting the simulation.

## Change log
- 2026-11-23: Initial source/target audit. No application source files changed.

- 2026-11-23: Added the original prop interaction metadata (`use.kind`, `use.sit`, `use.approach`) to 13 matching entries in `props.json`. Existing footprint/blocking/build fields were retained. Backup: `props.json.bak-20261123-before-agent-interactions`. The renderer subsequently gained leisure and curiosity behaviours that consume this metadata.

## Agent leisure behaviour — implemented 2026-11-23
- Added a task-preemptible leisure layer inside the Office renderer.
- Supported use kinds: arcade, jukebox/music, TV, coffee, bookshelf/reading, couch/lounge, and sit-enabled seats.
- Agents only select objects with a reachable walkable approach tile; navigation uses the existing BFS grid.
- A prop is claimed while an agent is walking to it or using it, preventing two agents from choosing the same leisure object at once.
- Agents spend most idle time at their assigned workstation; a portion of idle decisions now select a reachable leisure object instead of immediately returning to the desk.
- Non-seat activities pause the agent facing the object and display a small activity label. Sit-enabled seats use the existing sit animation and then return the agent to a walkable approach tile.
- The existing roster refresh preserves active leisure trips and activities. When Hermes marks an agent busy/pending, the leisure target is cleared and the agent routes to its assigned workstation. When the task clears, the work state is released.

## Live browser QA — 2026-11-23
Tested in isolated temporary Brave tabs against the running Hermes dashboard; test agents existed only in those tabs and did not alter backend agents or persistent data.
- Dashboard mounted successfully: 101 characters, 7 crew on shift, 1 Office scene canvas; no JavaScript exceptions or failed network requests were reported in the final smoke test.
- A QA agent found a reachable leisure target and began walking to the TV.
- A simulated three-second roster refresh preserved its active leisure destination.
- Setting the QA agent to busy cleared its leisure destination and set `mustWork=true`; the agent began walking to its desk.
- Clearing the task released `mustWork`.
- Forced seat test: agent reached a stool, entered the sit pose, then exited to a walkable tile after the activity timer elapsed.
- Task-preemption test while seated: leisure seat state was cleared immediately and the agent began routing to its workstation.
- `node --check starnet-office.js` passed after the changes; local dashboard and Office asset routes returned HTTP 200.

## Current limits
- Personality and needs are deterministic local simulation state, not a learned long-term psychology model. Needs are in-memory only and are intentionally not written to Hermes or browser storage.
- Arcade, TV, coffee, bookshelf and lounge visits currently use a facing/idle pause with a label; dedicated interaction animations, prop-specific effects and sound remain future work.
- Social awareness is intentionally conservative: one nearby idle group of up to three at a time, short face-to-face holds, long per-pair cooldowns, affinity-weighted chance, and immediate cancellation when a participant becomes busy. There is no dialogue system, persistent cross-reload relationship storage, mimic/chase or deep companion simulation.
- Bed/sleep, pool, poker, gym and other specialised prop behaviours are intentionally not enabled yet.
- No Hermes backend, task database, live roster data, or persistent room layout was modified by the isolated QA tests.

## Change log
- 2026-11-23: Added leisure selection, approach navigation, per-prop claims, activity labels, seat use/exit, roster-poll continuity and busy-task pre-emption to `starnet-office.js`.
- Backup before renderer changes: `starnet-office.js.bak-20261123-before-leisure-behaviours`.
- 2026-11-23: Leisure reservation guard also excludes every other agent's assigned desk/seat, not only already-active leisure claims, so ambient visits cannot steal a teammate's workstation.


## Social awareness — implemented 2026-11-23
- Added a lightweight, local-only social beat coordinator to the Office renderer.
- Nearby idle agents can occasionally pause and face one another; two-agent chats and three-agent huddles display CHAT / HUDDLE indicators.
- Only one group of up to three can be in a social beat at a time. Per-pair cooldowns prevent repetitive looping.
- Agents must be idle, unoccupied and not using leisure props. The interaction ends on timeout, missing participant, movement/state change, or when either agent becomes busy / mustWork.
- Roster polling is supported: the coordinator reattaches active group members to refreshed body instances by agent ID. Relationship affinity and active follow paths are rebuilt by agent ID across the three-second poll.
- The public deterministic step(ms) test surface now advances social decisions; debug() reports socialPartner for QA.

## Social awareness QA — 2026-11-23
- Isolated headless Chromium / Puppeteer test loaded /starnet-office/test.html and the current renderer.
- Forced two test agents onto nearby walkable tiles; a reciprocal social pair formed (natrix ↔ ed).
- Simulated a roster refresh while the pair was active; the interaction remained intact.
- Marked one participant busy; the social interaction cleared immediately.
- Seven test agents loaded; zero page errors; Node syntax check passed.
- All tests ran in a temporary browser tab with test-only agents. No Hermes roster, task database, persistent layout or real agent records were changed.
- Backup before social changes: starnet-office.js.bak-20261123-before-social-awareness.

## Hermes dashboard mount smoke test — 2026-11-23
- Loaded `http://127.0.0.1:8768/app.html?dock=bots` in a fresh headless Chromium session using `networkidle2`.
- Dashboard title resolved to GideoNatrix Office; visible page content reported 101 characters and 7 crew on shift; six canvas elements were present.
- `window.makeBrain`, `window.makeOrb` and `window.initOffice` were all available; no page JavaScript errors were reported.
- One sprite request transiently returned connection refused during the first browser pass; a direct follow-up request for the exact PNG returned HTTP 200, so this was not a missing asset.


## Personality and curiosity — implemented 2026-11-23
- Each agent receives a deterministic, ID-derived personality profile: curiosity, sociability, focus, wanderlust, and per-activity interest weights. Profiles remain stable across page sessions and do not require a database or network call.
- Focus influences the probability of returning to the assigned workstation; curiosity and per-kind interests influence leisure selection; wanderlust changes the chance of roaming outside the current room; sociability weights the chance of a social encounter.
- First-time visits to supported leisure props are marked `DISCOVER`. Per-agent prop-visit memory and discovery counts survive roster polling and layout rebuilds; repeated visits use the normal activity label.
- Debug output exposes archetype, trait values, curiosity count and current discovery label for QA.
- Task priority remains absolute: real busy/pending state prevents ambient leisure/social selection and interrupts active leisure.
- Backup before these renderer changes: `starnet-office.js.bak-20261123-before-personality-curiosity`.

## Personality / curiosity / social QA — 2026-11-23
- Isolated headless browser test loaded the Office test harness with seven agents and no page errors.
- Seven agents produced four distinct deterministic archetypes; trait profiles were stable within repeated reads.
- Forced an agent to a reachable coffee prop: it navigated there, displayed `DISCOVER`, and recorded one discovery.
- Simulated a Hermes roster refresh: profile, discovery count and visited-prop memory were preserved.
- Forced two nearby agents to high sociability: a social encounter started; marking one busy immediately cancelled it.
- Final live dashboard smoke test: `app.html?dock=bots` returned GideoNatrix Office, mounted the Office scene canvas and renderer, showed 101 characters / 7 crew, with zero JavaScript errors and zero failed network requests.
- `node --check starnet-office.js` and `node --check office-picker.js` passed.


## Needs and mood — implemented 2026-11-23
- Added six local per-agent values on a 0–100 scale: energy, social, entertainment, comfort, stress and satisfaction. Higher is better for all except stress.
- Initial values are deterministic per agent ID. The system runs locally in the Office renderer and is not written to Hermes, backend tasks, roster records, or browser storage.
- Energy and comfort recover while resting; social recovers during a social beat; entertainment and satisfaction recover during leisure; stress rises during work and eases during leisure/social time or quiet idle periods.
- Low energy/comfort/entertainment reduces desk-first idle behaviour and increases selection pressure for reachable rest/leisure props. High stress also increases the desire for a break. Low social need increases the chance of a nearby social encounter.
- Mood is derived as steady, content, tired, lonely, bored or strained. A small status dot is shown beside each agent nameplate; the debug surface exposes all six values and mood.
- Real Hermes busy/pending tasks remain higher priority: they interrupt leisure and route the agent to its assigned workstation. Needs continue to evolve without changing task state.
- Need state survives roster polling and layout rebuilds in the current Office session; a page reload starts a fresh deterministic baseline. No persistence backend was added.
- Backup before changes: starnet-office.js.bak-20261123-before-needs-moods.

## Needs/mood QA — 2026-11-23
- Headless Brave test loaded seven agents with no page error; node --check starnet-office.js passed.
- Forced low energy, social, entertainment and comfort plus high stress; the agent selected a reachable stool as its next target rather than returning directly to its desk.
- Forced a rest/leisure/social state and advanced simulation time; energy, social, entertainment, comfort and satisfaction increased while stress decreased.
- Simulated roster refresh and verified the six need values were preserved.
- Marked the agent busy; mustWork became true and the leisure/rest target was cleared, confirming Hermes task pre-emption.
- QA used a temporary isolated browser page and test-only agents; no Hermes roster, task database, saved layout or live agent record was modified.
- Temporary QA page was removed after testing.


## Social intelligence — implemented 2026-11-23
- Expanded the social coordinator from two-person conversations to small groups of up to three nearby idle agents. One group runs at a time; every participant faces another member and displays HELLO, CHAT or HUDDLE.
- First encounters display HELLO; repeat encounters can become CHAT or HUDDLE. Interactions are short, local, and gated by proximity, personality sociability, social need and relationship affinity.
- Added per-agent relationship affinity keyed by colleague ID. Greetings and conversations increase affinity in both directions; affinity is capped at 100 and survives roster refreshes and layout rebuilds in the current session.
- Added favourite-colleague following: an idle agent with a sufficiently low social need and a strong affinity may walk to a reachable tile beside their best nearby idle friend. The FOLLOW label appears while travelling.
- Debug output exposes social partner, interaction kind, current follow target, top three friends/affinity scores and greeting count.
- Real Hermes busy/pending tasks still pre-empt ambient behaviour. A busy participant ends the active group; a follower is recreated without a follow target and is routed to its assigned work post.
- Relationships are in-memory only. They are not written to Hermes or browser storage and reset to baseline after a full page reload. No backend relationship schema or persistence was introduced.
- Backup before these changes: starnet-office.js.bak-20261123-before-social-intelligence.

## Social intelligence QA — 2026-11-23
- Isolated headless Brave browser test loaded seven test agents and found a three-agent social group; greeting and huddle states were both observed.
- Relationship records were created and verified to survive a simulated roster refresh.
- A test agent with affinity 40 and low social need began following its favourite colleague along a reachable path.
- Marking a following agent busy caused Hermes work priority to take over and cleared the follow target.
- Debug output exposed the new relationship, greeting, social-state and following fields. `node --check starnet-office.js` passed.
- All tests used temporary browser-only test agents. No live Hermes roster, task database, persistent layout or real agent record was changed.
- Follow-path continuity was explicitly verified across a roster refresh: the follower retained its target colleague and continued walking after `setAgents()` rebuilt the bodies.
- Busy-task pre-emption was re-tested after following: a new busy task removed the follow target and set the agent to its work-priority state.

## Advanced agent life — implemented 2026-11-23
- Added favourite hangout memory. Each agent increments a local visit score when arriving at a leisure prop; its most-visited prop becomes its favourite and receives a small gold star marker in the scene. Favourite locations receive extra weight in later leisure selection.
- Favourite hangout scores and the current favourite prop ID survive roster polling and layout rebuilds for the current Office session. They are not written to Hermes or browser storage.
- Added companion recognition: a colleague with reciprocal affinity of at least 55/100 is recognised as a companion. Companions are prioritised when an agent seeks company and may take a short companion-follow trip even when the social need is not critically low.
- Added playful mimic beats for established pairs. One agent becomes the lead; the other copies its facing direction while the MIMIC interaction is active. The event is short, proximity-gated and affinity-gated.
- Added short companion chase behaviour: when a strongly bonded colleague is already walking, an idle agent may follow toward the colleague's next reachable waypoint. CHASE is shown while travelling; the route is preserved across roster refreshes and re-planned on layout rebuilds when possible.
- Added a follow cooldown to prevent repeated companion-follow/chase attempts from turning into a permanent tail. Real busy/pending Hermes tasks still pre-empt all ambient behaviour.
- Debug output now includes companion ID, favourite hangout ID, number of visited hangout spots, mimic target and follow kind.
- Backup before these changes: `starnet-office.js.bak-20261123-before-advanced-agent-life`.

## Advanced agent life QA — 2026-11-23
- Isolated headless Brave browser test verified a favourite hangout was recorded and remained after a roster refresh.
- Reciprocal affinity 100/100 was recognised as a companion on both sides and survived a simulated roster refresh.
- A mimic interaction was observed; the follower's mimic target was exposed in debug output.
- A strongly bonded agent began a short chase toward a moving colleague's next waypoint; the chase target and `CHASE` follow kind survived a roster refresh.
- Marking the agent busy interrupted ambient movement and cleared the follow target.
- `node --check starnet-office.js` passed. Test agents existed only in the temporary QA page; no Hermes task, roster record, saved layout or persistent storage was changed.

## Productivity-first agent control — implemented 2026-11-23
- The Office now reads each agent's `/bots` `counts.pending` and `counts.processing` values in addition to `busy` and `/active-tasks` state. A nonzero pending queue or active task creates a work lock even when the current task label says `idle`.
- Work-locked agents cannot start conversations, huddles, mimic beats, companion following/chases, leisure visits or random roaming. Existing ambient interactions are interrupted when the next status poll detects queued/active work.
- Work-locked agents route to their assigned workstation and wait there; when no workstation exists they hold position rather than selecting ambient activity. A pending queue is represented as waiting, not as actively processing, so the needs model does not charge it as active work.
- When the queue clears and the task returns to idle, the work lock is released and normal free-time behaviour can resume.
- Added persistent Focus Mode in the Office header. When enabled, agents are routed to/held at workstations and all optional social/leisure behaviour is paused. The button state is saved in the existing `starnetOffice.v1` localStorage record; default is OFF, while task priority is always enforced.
- Crew cannot be manually taken off shift while they have queued or active work. If a task appears while an agent is off shift, the next successful status poll automatically restores that agent to the active crew.
- Status polling now retains the last good bot list if `/bots` temporarily fails, and only replaces task labels when `/active-tasks` returns successfully. Missing task keys on a successful response are treated as idle so stale pending states clear.
- Added queue/focus fields to renderer debug output and QUEUED/WORKING crew-chip indicators.
- Backups before this change: `starnet-office.js.bak-20261123-before-productivity-priority`, `office-picker.js.bak-20261123-before-productivity-priority`, and `app.html.bak-20261123-before-productivity-priority`.

## Productivity-first QA — 2026-11-23
- Headless Brave simulation verified that `queuePending > 0` blocks ambient activity even when the task label is `idle`.
- An explicit `pending` task state locks the agent even when queue counts are absent.
- Focus Mode blocked social, leisure and following for all test agents; its state survived a roster refresh and the on/off API toggle worked.
- Clearing the pending queue released the work lock.
- A controlled two-agent social interaction was started, then a queued task was added; the social beat ended and the queued agent entered work-priority state.
- Both `starnet-office.js` and `office-picker.js` passed `node --check`. The temporary QA page was removed after testing.
- No Hermes task was created, cancelled, modified or executed by this Office UI change. The Office only observes existing work state and controls ambient simulation.

## Task awareness and completion reporting — implemented 2026-11-23
- Added a live Hermes task board to the Office, using the existing read-only `/bots`, `/active-tasks`, and `/bot-tasks` endpoints.
- Each agent card shows the current task kind/summary when Hermes reports one, state (processing, pending, stale, failed, done, idle/unknown), queued/running/done/failed counts, and the latest error when present.
- Added an indeterminate activity indicator for queued/running work. It deliberately does not invent percentage progress: the current Hermes API exposes task state and counts but no percentage or structured progress events.
- Added per-agent TASK LOG drill-down using `/bot-tasks?bot=...&status=all&limit=5`; displays the latest real task records returned by Hermes.
- Added completion/failure change detection by comparing done/failed counts against the first successful poll baseline. New completions/failures show an in-Office toast. Desktop notifications are opt-in through the ENABLE DESKTOP ALERTS button and only request permission after the user clicks it.
- Collaboration status is grounded in the router's existing shared `route_key` stored in task payloads. The dashboard now groups live pending/processing task rows with the same route key into a confirmed Natrix-to-specialist handoff (and can display multiple specialists if they share that key). The database schema has no dedicated parent-task column; no new schema or task writes were introduced.
- Task state is not created, edited, assigned, retried, or deleted by this UI. All task and history reads are GET/read-only.
- Stale processing rows are rendered as STALE when `/bots` reports stale counts and there is no fresh busy/processing/pending count, preventing the Office from presenting old work as live progress.
- Backup before this change: `office-picker.js.bak-20261123-before-task-awareness`; audit backup: `PARITY_AUDIT.md.bak-20261123-before-task-awareness`.

## Task awareness QA — 2026-11-23
- `node --check` passed for both Office JavaScript files.
- Live dashboard loaded in headless Brave with 7 agent cards, the LIVE TASK BOARD, task log controls and Focus Mode; zero page errors.
- A browser-only mocked Hermes response (no DB writes) verified processing state, active task summary, queue/running counts and all 7 agent cards.
- A second browser-only mocked response incremented the done count and verified the in-Office toast displayed `Edd completed 1 task.` and the aggregate DONE count updated.
- The live `/bots`, `/active-tasks`, and `/bot-tasks` endpoints returned HTTP 200. Live environment currently has 7 bots and no active/pending tasks; task-history tables currently return no task rows for sampled agents.
- The browser QA used in-memory mocked responses only; no Hermes task records, queue entries, or bot configuration were modified.

## Confirmed task handoff visibility — implemented 2026-11-23
- Added read-only `active_handoffs()` in `server.py`. It groups only pending tasks and fresh processing tasks whose JSON payloads contain the same router `route_key`; stale processing rows older than 60 seconds are excluded.
- `/bots` now includes a `handoffs` array with the shortened route key, linked task IDs, bot names, task kinds, statuses and summaries. Existing `/bots` fields and response structure remain intact.
- Office displays each confirmed handoff as a chain, e.g. `Natrix / dispatch → Edd / research`, sourced from the shared route key. Multiple specialist task rows can appear in the same group if they carry the same route key.
- This is collaboration visibility, not a new delegation engine. It reflects the router's current real dispatch pattern; it does not automatically create additional specialist tasks or change the task routing policy.
- No task schema migration, queue mutation, task dispatch, task completion or task deletion was performed. `active_handoffs()` opens the company database in read-only mode.
- Backup: `server.py.bak-20261123-before-handoff-awareness`.

## Confirmed handoff QA — 2026-11-23
- `server.py` passed Python compilation. An isolated temporary SQLite database verified that a Natrix dispatch and Edd specialist task sharing a route key are grouped, while an unlinked task is excluded. The temporary test database was deleted.
- The watchdog restarted the dashboard server after the controlled server-process recycle; `/health` returned HTTP 200 and `/bots` returned 7 agents plus the new `handoffs` field.
- Headless Brave verified the Office renders a confirmed handoff chain from a browser-only mocked response. Zero page errors.
- Live `/bots` currently returns an empty handoffs list because no task is queued or processing. No live task data was inserted for testing.

## Natrix multi-agent workflow visibility — implemented 2026-11-23
- Office handoff cards continue to read the shared `route_key`; long-running Natrix orchestration parents remain visible while stale specialist child rows are labeled STALE rather than disappearing.
- Natrix TASK LOG now expands a completed orchestration result into per-specialist status and actual result summary/artifact path lines.
- QA: isolated SQLite tests verified the 4-stage Edd → Ed → Dexter → Friday dependency chain, prerequisite-result transfer, parent result aggregation, duplicate idempotency, and failure propagation. No live company queue rows were created or changed.
- Headless Brave QA verified the confirmed handoff chain and expanded Natrix task log with Edd/Ed/Dexter results; 7 crew cards rendered and there were zero browser page errors.
- Office picker cache version bumped to `20261123m1`.

## Natrix watchdog dispatch integration — implemented 2026-11-23
- Updated the existing `intent_watchdog_v2.py` to recognize multi-agent parent plans, dispatch exact stage-one task IDs, and poll pending specialist queues every 30 seconds.
- Dashboard-originated sessions (`api_` IDs) now use the same `hermes-dashboard` idempotency key as `/jarvis-chat`, avoiding a duplicate orchestration from the background watchdog.
- The watchdog invokes Natrix `sync` so asynchronous Dexter workers, stale-task recovery and parent-result aggregation complete without a separate resident Natrix daemon.
- Natrix dispatch now enforces one active task per specialist and only releases dependent tasks after all prerequisite IDs report `done`. Single-specialist routing retains its exact handoff marker even if that specialist is temporarily busy.
- Live company DB was empty before watchdog activation; it remains empty after validation. No real work was queued or dispatched during the build.
- `intent_watchdog_v2.py` was restarted successfully with the new scheduler. Dashboard watchdog restarted `server.py` and `/health` returned HTTP 200.
## Natrix Memory Room — implemented 2026-11-23
- Added a Memory Room tab to the docked 3D Office window as well as the standard Office view. The dock now switches between the existing StarNet 3D scene and the memory interface without replacing the scene or its assets.
- Memory Room tabs: Memories, Project Archive and Specialist Performance. Memories can be searched, filtered by decision/lesson, added, edited, and deleted. Project archive entries are read-only. Specialist success rates are computed from actual `company.db` task rows; queued/active counts are displayed separately.
- Added local dashboard endpoints: `GET /team-memory`, `POST /team-memory/save` and `POST /team-memory/delete`. The server imports the existing `core.team_memory` module and uses its separate `data/team_memory.db` store.
- Memory changes never write to or delete the live task queue. Deleting a memory deletes only that memory row. Project outcomes remain read-only in the UI.
- The empty project archive and specialist history states are explicit; no synthetic project entries, specialist rankings or success rates are generated.
- Backups: `app.html.bak-memory-room-20261123`, `server.py.bak-memory-room-20261123`, and `core/team_memory.py.bak-memory-room-20261123`.
- QA: 7 Python tests passed, including memory create/edit/delete, project capture idempotency, data shape and single-/multi-agent memory injection. Python compilation passed for server and memory modules. All 3 inline app scripts passed `node --check`. Live dashboard server restarted; `GET /team-memory` returned 7 decisions, 2 lessons, 0 projects and 0 specialists. HTTP API smoke test passed GET/create/edit/delete and confirmed the temporary test memory was removed.
- Visual browser QA was not completed in this pass; the UI is integrated in the `?dock=bots` branch and the standard Office view, and should be visually checked after refresh.


## Natrix lesson proposals — implemented 2026-11-23
- Added a separate `memory_proposals` table in `team_memory.db`; no changes to the live task queue database.
- Project capture now creates an idempotent pending proposal for each concrete failed specialist outcome with a recorded error. Success-only projects do not generate speculative lessons.
- Memory Room adds a Lesson Proposals tab with editable title/body, explicit approve and reject actions, and pending count.
- Approval saves the user-reviewed text as an `observed` lesson; pending proposals are excluded from retrieval until approved. Rejection does not alter project history.
- Validation: 150 Clips Company tests passed; focused temporary-database proposal smoke test passed; all 7 inline Office scripts passed `node --check`; Python compile passed. Visual browser QA not completed.


## Cross-project recurring failure patterns — implemented 2026-11-23
- Added deterministic, read-only failure signature grouping over archived specialist outcomes.
- Common wording variants are normalized; only patterns supported by at least two distinct project IDs are shown.
- Memory Room now includes a Recurring Patterns tab with project count, specialists, task references and original error excerpts.
- Pattern detection never auto-writes memory or changes task routing. User approval remains required for permanent lessons.
- Validation: focused memory/router tests passed including cross-project match, unrelated failure exclusion, and single-project threshold; all seven Office inline scripts passed `node --check`. Visual browser QA not completed.


## Natrix project intelligence planner — implemented 2026-11-23
- Added read-only `preview_project_plan` to the existing intent router, reusing the actual `plan_team` and `classify_intent` routing rules.
- Preview returns specialist stages, dependencies, measured per-specialist outcomes, relevant approved memories, similar archived projects and relevant recurring failure signals.
- Added `/team-memory/plan` preview endpoint and `/team-memory/queue` explicit-confirmation endpoint. Queueing passes the original brief through `route_message` and its duplicate guard; no direct task inserts or alternate queue were introduced.
- Added Memory Room → Project Planner UI. Brief edits invalidate the existing preview/queue token; unsupported direct/Natrix-only requests cannot be queued from this UI.
- Validation: 13 focused memory/router tests passed; Python compile passed; all seven inline Office scripts passed `node --check`. HTTP endpoint smoke test pending. Visual browser QA not completed.

- Final verification: 154 Clips Company tests passed; all 7 inline Office scripts passed `node --check`; Python compilation passed; live `/health` and `/team-memory/plan` HTTP smoke tests passed with the expected Edd → Ed → Dexter → Friday dependency graph. Invalid queue payload was rejected and the live task count remained unchanged. Dashboard is listening on port 8768. Browser visual QA remains outstanding.
