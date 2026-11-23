# Hermes Office and Clips Company Development

This page makes the current project records discoverable from the existing D: Obsidian vault.

## Active source workspaces
- Hermes dashboard and Office source: C:/Users/GideoNatrix/jarvis-network
- StarNet Office renderer and assets: C:/Users/GideoNatrix/jarvis-network/starnet-office
- Clips Company agents, router, tests and task database: C:/Users/GideoNatrix/clips-company
- Canonical Natrix team memory: D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory/team_memory.db

## Mirrored project records
- [[Project References/Clips Company - AGENTS]]
- [[Project References/Clips Company - MULTI_AGENT_WORKFLOW]]
- [[Project References/Clips Company - TEAM_MEMORY]]
- [[Project References/Hermes Office - PARITY_AUDIT]]
- [[Project References/Hermes Office - BUILD_REPORT]]

## Existing development skills
- skills/office-ui/SKILL.md
- skills/starnet-office-ui/SKILL.md
- skills/multi-agent-automation-pipeline/
- skills/autonomous-ai-agents/hermes-agent/

Project source code remains in its existing C: workspaces. These D: documents are read-only knowledge mirrors; the synchronizer refreshes them from the current source documents. No source project files were moved.


## Natrix Blocker Intelligence v1 (2026-11-23)
- The existing dependency gate in bots/natrix.py now records an append-only task timeline event when a task first waits on prerequisites, when its waiting dependency state changes, and when all prerequisites have succeeded and Natrix releases the stage. Repeated 30-second watchdog polls do not duplicate identical wait events.
- A prerequisite failure or missing task reference fails the dependent task with the exact prerequisite ID, specialist/kind, terminal state and recorded error where available. It is never silently skipped.
- When prerequisites complete, their real result objects are attached to the dependent specialist payload and brief before the atomic claim. Repeated release attempts do not append duplicate prerequisite-result blocks.
- Office /command-centre resolves dependency references against the live read-only SQLite queue, including prerequisites older than the recent-task display window. It distinguishes waiting, failed, missing and ready dependencies, and returns the blocker specialist, task ID, kind, current status, reason and wait timestamp where available.
- Team Command Centre now includes Waiting & blockers cards, global blocked/dependency-failure counts, a dependency-failed filter and a direct execution-timeline drill-down.
- Automatic progression uses the already-running local intent_watchdog_v2.py: every 30 seconds it dispatches pending specialist queues and runs Natrix sync. Confirmed its process is alive and its log is advancing. There is no separate resident natrix.py daemon on this installation; do not launch a duplicate daemon.
- Verification: 3 isolated blocker tests pass (waiting-event deduplication, successful release with prerequisite result injection, failure propagation, and dependency lookup outside the 300-row API window are covered across the tests); full unittest suite: 176 passed. Python compilation passed for Natrix/server/tests and all 7 inline Office JavaScript blocks passed node --check.
- Live Office health returned HTTP 200; live Command Centre API returned ok=true with 7 specialists and zero current blockers. The live queue still contains 8 completed historical rows and no pending/processing/failed rows. No production task was created, reset, claimed or modified for testing.
