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


## Natrix Self-Recovery Intelligence v1 (2026-11-23)
- Added `core/recovery.py` to classify observed task failures from recorded evidence: timeout, process crash, dependency failure, invalid output, missing artifact, transient service, unknown and unclassified failures.
- Natrix sync assesses failed and stale-processing tasks and appends a deduplicated `Recovery assessment` event to the existing task timeline. Assessments include the evidence, category, repeat-safety policy and recommended next action. The assessor does not alter task status, retry, reset or delete tasks.
- Automatic stale-task retry is now opt-in: a task payload must explicitly contain `recovery_safe_to_retry: true`. Otherwise Natrix withholds retry because repeating builds, publishing, deployments or other external actions may duplicate side effects. A stale non-Dexter task without that explicit flag is escalated to failed/manual review after 30 minutes; it is not silently requeued. Dexter's detached worker liveness remains handled by the existing PID sweep.
- Explicitly repeat-safe stale tasks retain the existing three-attempt cap and use exponential cooldown. This flag is a task-owner declaration; it must only be set for genuinely idempotent/read-only work.
- Team Command Centre's read-only API now surfaces the latest recovery assessment per task and a recovery-needs-review metric. Task cards show the recorded assessment and timestamp; the execution timeline remains the full audit trail.
- Isolated recovery tests cover evidence classification, assessment deduplication, no task-status mutation, refusal to requeue unsafe stale work, and bounded retry for explicitly repeat-safe work.
- Verification: full unittest suite 180 passed; Python compilation passed for Natrix, recovery module, tests and Office server; all 7 inline Office JavaScript blocks passed Node syntax validation. No production tasks were created, reset, claimed or modified for testing.

- Follow-up hardening: specialist subprocess crashes/timeouts now obey the same explicit `recovery_safe_to_retry: true` gate. Without it, Natrix records a terminal failure and requests human review because the child may have produced partial side effects before exiting. The isolated end-to-end suite covers both the opt-in retry and unsafe-crash escalation paths.

- Final validation note: after adding the unsafe subprocess-crash escalation test and aligning the assessment policy label with the actual classification, the complete suite passed: 181 tests.


## Natrix Predictive Intelligence v1 (2026-11-23)
- Added core/predictive.py, a read-only analysis of real terminal specialist task records in the live Clips Company SQLite database. It excludes Natrix orchestration/internal dispatch rows.
- Detects evidence-based early warnings: rising failure rate (latest 5 vs at least 5 preceding terminal outcomes), completion-time regression (recent median vs prior median, with minimum completed samples and an absolute time increase), repeated error families across separate failed tasks, and sustained retry pressure.
- Every alert includes specialist, severity, measured evidence, sample size and a recommended investigation. It never reassigns work, edits task rows, changes retry policies, or writes lessons into long-term memory.
- Specialist cards show observed terminal sample count, done-vs-failed success rate, retry rate, and recent/baseline median elapsed completion time. Specialists with fewer than 5 terminal tasks are explicitly marked INSUFFICIENT, not healthy or risky.
- Team Command Centre exposes predictive warning count, specialist health profiles and early-warning cards. The endpoint calculates fresh data from a read-only SQLite connection.
- Isolated tests cover failure-rate regression, repeated error families, completion-time regression, insufficient-history suppression and exclusion of internal Natrix tasks.
- Live database currently contains only 3 terminal specialist records across 3 specialists; predictive coverage is therefore INSUFFICIENT, with 0 warnings. This is an honest low-sample result, not a clean bill of health.
- Verification: full suite 186 tests passed; Python compilation and all 7 inline Office JavaScript blocks passed. No production tasks were created or modified.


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
