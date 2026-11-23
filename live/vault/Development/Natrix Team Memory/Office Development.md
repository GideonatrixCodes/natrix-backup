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


## Natrix Team Command Centre (2026-11-23)
- Hermes Office ? Office ? TEAM COMMAND CENTRE provides a unified, read-only operations view of the configured specialist roster and recent task execution.
- The local /command-centre endpoint reads company.db in read-only mode and returns actual per-specialist pending/processing/done/failed/stale counts, each specialist's current processing assignment when present, recent task summaries/errors/attempt counts, and the existing active handoff groups.
- The panel includes workload cards, task filters, execution-trace drill-down and six-second refresh while the panel is open. It does not queue, claim, retry, reset, or otherwise modify tasks.
- Explicit dependency references are surfaced as blockers only when the referenced task is present in the returned recent task window and is not complete. Missing or unrecorded dependency relationships are not guessed.
- The task stream is capped at the most recent 300 task rows at the API and displays up to 80 in the panel. The live queue is unchanged; no test tasks were submitted.
- Verified: server.py compiles; all three inline JavaScript blocks pass node --check; the live /command-centre endpoint returns ok=true, 7 configured specialists and the actual current task counts. Office health returned HTTP 200 after the watchdog restarted the updated server.
