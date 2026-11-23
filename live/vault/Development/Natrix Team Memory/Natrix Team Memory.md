# Natrix Team Memory

This is the Obsidian-facing knowledge view for Natrix. The canonical structured database is team_memory.db in this folder.

## Knowledge
- [[Decisions]]
- [[Lessons]]
- [[Project Archive]]
- [[Specialist Performance]]
- [[Recurring Patterns]]
- [[Lesson Proposals]]
- [[Semantic Search]]
- [[Office Development]]

## Integration
- Hermes skills and desktop plugins remain in their existing D: vault folders and junctions.
- The live Clips Company task queue remains at C:\Users\GideoNatrix\clips-company\data\company.db; it is not moved or modified by this memory integration.
- Natrix retrieves decisions, approved lessons, similar project records and real specialist outcomes from the database before routing work.
- Obsidian notes are generated views; use Office → Memory Room or python -m core.team_memory to edit structured records.

Last synchronized: 2026-11-23T09:11:23+02:00


## Natrix Adaptive Team Intelligence v1 (2026-11-23)
- Added core/team_intelligence.py with a read-only recommendation engine. It ranks the configured crew by explicit role/domain fit, matching configured skills/tools/connectors, exact task-kind outcomes when sample thresholds are met, and current pending/processing queue pressure.
- Added GET /team-recommendations?kind=...&brief=... to the Office server. It returns ranked specialists, capability-fit score, exact-kind performance confidence, success/retry metrics when available, median elapsed time, current queue load and human-readable reasons.
- Added the Build the right team panel to Team Command Centre with task categories for development, research, editing, publishing, art, security and orchestration plus a free-text brief.
- Natrix is recommended only as the coordinator for orchestration tasks; for specialist work it is excluded from the candidate list. Unknown task categories do not produce guessed matches. Low capability matches are filtered out.
- Recommendations are advisory only. The feature never creates tasks, assigns work, changes retry settings, modifies queue state or invokes specialist subprocesses.
- Exact-kind performance is used only after at least 3 terminal outcomes including at least 2 successes. Otherwise the UI clearly labels history INSUFFICIENT and relies on configured capabilities plus queue pressure.
- Current live data is sparse; a development task currently recommends Dexter based on the configured Developer role and matching code/debug/test capabilities, with exact-kind performance marked INSUFFICIENT. This is a capability fit, not a proven performance winner.
- Tests cover capability ranking, minimum history thresholds, exact-kind outcome scoring, live queue pressure, Natrix coordinator-only routing, unknown-category abstention and missing task type.
- Verification: targeted adaptive-team tests 7 passed. Full suite validation is in progress. Office API returned Dexter as the development lead; no production tasks were created or changed.


- Final verification: full Clips Company test suite passed with 193 tests; all 7 inline Office JavaScript blocks passed Node syntax validation; server.py and team_intelligence.py compiled. The live Office server returned HTTP 200 and the /team-recommendations API returned the expected primary specialist for all seven categories: Dexter/development, Edd/research, Eddy/editing, Didi/publishing, Ed/art, Friday/security and Natrix/orchestration. All seven categories correctly show INSUFFICIENT exact-kind performance history because the live queue does not yet contain the required sample size.
