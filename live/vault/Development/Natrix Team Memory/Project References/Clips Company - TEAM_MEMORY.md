# Natrix Team Memory

Implemented locally on 2026-11-23.

## Storage
- Canonical SQLite database: `D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory/team_memory.db` (inside the existing Obsidian vault).
- Does not migrate, rewrite, or delete data/company.db.
- Project outcome records are keyed by the existing Natrix parent task ID and upserted idempotently.
- Specialist performance is calculated live from completed/failed task rows in company.db; no hand-entered scores.

## What is remembered
1. Completed multi-agent project briefs, team plans, specialist outcomes, failures and reported artifact paths.
2. Explicit user/team decisions and lessons, with title, project, tags, source and confidence.
3. Specialist completion/failure counts, success rate, average completion time and recorded recovery retries derived from actual task history.

## Initial verified knowledge
On first use, Natrix seeds nine idempotent decisions/lessons from the existing AGENTS.md and MULTI_AGENT_WORKFLOW.md project rules. Specialist performance is always calculated from the current live task records; missing history is displayed as unknown rather than estimated. No performance figures are invented.

## How memory is used
- The intent router retrieves semantically and keyword-relevant decisions, approved lessons and similar archived project outcomes using local Nomic embeddings.
- It includes a compact team-performance summary.
- Relevant memory is appended as reference context to single-specialist and multi-agent task briefs.
- Existing task dependencies and dispatch rules remain unchanged.
- Memory capture errors are logged but never prevent parent-task completion.

## Office Memory Room
Open the Hermes dashboard, enter Office, then choose MEMORY ROOM. The local panel supports searching/filtering, adding/editing/deleting decisions and lessons, browsing captured project archives, and viewing specialist task performance. Project archive entries are read-only historical records. Deleting a memory removes only that memory row; it never touches the live task queue or project outcomes.

## Explicit memory commands
Run from C:\\Users\\GideoNatrix\\clips-company:

```powershell
python -m core.team_memory status
python -m core.team_memory search --query "Unreal character animation"
python -m core.team_memory add --type decision --title "Genesis character direction" --project "Genesis" --tags "unreal,characters" --text "Use the approved MetaHuman character pipeline; do not use Manny or Quinn."
python -m core.team_memory add --type lesson --title "Avoid placeholder assets" --project "Genesis" --tags "unreal,assets" --text "Verify imported FAB assets in the target level before building gameplay around them."
```

Memory is local to this PC. Add only decisions/lessons that should influence future projects. Search results are suggestions, not instructions that override a new user request.

## Lesson proposal review
- When a multi-agent project closes, concrete specialist failures with recorded error text create one idempotent pending lesson proposal per project/specialist.
- Proposals are stored separately from memories and are never injected into future task context while pending.
- Memory Room > Lesson Proposals lets the user edit the title/body, approve into long-term lessons, or reject. Approval creates an `observed` lesson tied to the project; rejection only marks the proposal rejected.
- Successful outcomes remain in the project archive. Natrix does not invent a lesson from success-only projects or generate fake performance insights.

## Recurring failure patterns
- Memory Room compares failure text from archived specialist outcomes across distinct project IDs.
- It normalizes common wording variants (for example package/module/library to dependency, unavailable/not-found to missing) and groups only meaningfully overlapping signatures.
- A pattern appears only after matching evidence exists in at least two separate projects. The UI shows the supporting project, specialist, task ID and recorded error snippets.
- Pattern detection is advisory and read-only: it does not write memories, change instructions, rank specialists, or auto-approve proposals. Review individual lesson proposals before saving reusable guidance.

## Project intelligence planner
- Office → Memory Room → Project Planner provides a read-only preview before any task is queued.
- It uses the same intent/domain routing rules as `scripts/intent_router.py`, then displays the detected specialist stages and actual dependency order.
- The preview retrieves relevant approved decisions/lessons, up to three similar archived projects, relevant recurring failure patterns and measured specialist history. Missing history is displayed as missing, never estimated.
- Nothing is queued by generating a plan. The user must explicitly confirm `CONFIRM & QUEUE THIS PLAN`; the server then submits the original brief through the existing router and its existing duplicate guard/task queue.
- The planner is rule-based, not an LLM-generated scope estimator. If it cannot confidently identify a specialist, it does not offer a queue action; refine the brief.


## Canonical Second Brain integration (2026-11-23)
- Canonical structured memory database: `D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory/team_memory.db`.
- The original C: database was copied with SQLite's online backup API and remains untouched as a rollback copy. The live task queue database remains at `data/company.db` on C: and is never moved by this integration.
- The Natrix Team Memory folder is inside the existing root Obsidian vault (the root already contains `.obsidian`). It contains generated notes: `Natrix Team Memory.md`, `Decisions.md`, `Lessons.md`, `Project Archive.md`, `Specialist Performance.md`, `Recurring Patterns.md`, and `Lesson Proposals.md`.
- `dashboard_data()` refreshes these notes from the canonical SQLite database. They are readable Obsidian views; structured edits remain through Office → Memory Room or the team-memory CLI, not by editing generated notes directly.
- The Hermes `MEMORY.md` now points to this canonical location. Existing D: skills/plugins junctions and the reverse `plugins` junction are unchanged.
- The intent router imports the same `core.team_memory` module, so task retrieval reads the D: database without changing routing rules or the task queue.


## Memory-aware execution upgrade (2026-11-23)
- Each routed specialist now receives a role-scoped memory context: relevant saved decisions/lessons, only its own historical specialist outcomes from similar projects, and only its own measured performance row.
- The multi-agent parent retains the full project-level memory context for orchestration, while each child receives the filtered context for its role. Dependency results are still attached by the existing queue gate.
- Direct single-specialist routed tasks are archived when they reach a terminal state. The archive stores the real specialist, task status, result/error and brief; it is keyed by the original task ID and captured idempotently.
- Multi-agent child tasks remain part of their parent archive and are not separately duplicated as projects.
- Concrete failures from direct specialist tasks create pending lesson proposals using the same review workflow as team failures. Pending proposals are never retrieved as approved memory; Office review is required.
- Natrix's daemon/dispatch sync captures terminal direct tasks. Memory capture failures are logged and must never block task completion or queue processing.
- No task rows are changed by memory capture, and the live queue remains at data/company.db on C:.

## Measured performance metrics
- Specialist cards and Obsidian performance notes show success rate, done/failed/active counts, persistent orchestration recovery retries, and average elapsed time for completed tasks.
- Average completion time is calculated from each real task row's created_at and updated_at timestamps; it is not an estimated model score.
- Recovery retry totals are retained in the existing company.db state table under natrix.retry_history.<task_id>, separately from the live task status. The task queue itself is not reset or rewritten for metrics.
- These recovery retry counters begin accumulating after this upgrade; older retry attempts that were not retained historically are not reconstructed or guessed.


## Semantic Second Brain retrieval (2026-11-23)
- Retrieval uses the local Ollama embedding model nomic-embed-text (768-dimensional vectors) alongside keyword overlap scoring. It can retrieve conceptually related knowledge even when the query and saved lesson use different wording.
- Embeddings for saved decisions/lessons and archived project briefs/outcomes are stored as binary float vectors in the canonical D: team_memory.db table semantic_embeddings. The live task queue is not used as a vector store and is not changed.
- Indexing is incremental by content hash: only changed/new records are embedded; removed records are dropped from the semantic index. Pending lesson proposals are not indexed as approved memory.
- Query and document embeddings are generated by Ollama at 127.0.0.1:11434/api/embed. Text remains on this PC. No external vector database, API key, subscription or cloud service is required.
- Semantic cosine similarity is blended with keyword relevance. Semantic-only matches must meet a conservative 0.65 cosine threshold; exact/strong keyword overlap can still qualify below it. This reduces unrelated memories entering a specialist brief.
- Nomic's search_document and search_query prefixes are used for document and query embeddings. The embedding recipe is versioned into each content hash so changing it triggers a safe re-index.
- If the local embedding service is unavailable, retrieval falls back to the existing keyword search and reports the fallback mode.
- Use python -m core.team_memory semantic-status to inspect the index, python -m core.team_memory semantic-reindex to refresh it, and python -m core.team_memory search --query "..." to inspect retrieval results.
- Office → Memory Room displays the embedding model and indexed document count; Project Planner shows whether a preview used semantic+keyword or keyword fallback.


## Task queue reliability and reset protection (2026-11-23)
- Queue claims are now atomic: two workers cannot both claim the same pending row. A claim records its attempt count.
- New task payloads must be JSON objects, non-empty bot/kind names, and no larger than 100 KB. Router briefs must be non-empty and no longer than 6,000 characters.
- A task that crashes or times out while still processing is retried at most three total claims, with a short increasing cooldown. Once the attempt limit is reached, it becomes failed with the reason retained; it is not silently looped forever.
- The queue schema adds attempts and available_at columns and an indexed dispatch lookup. Existing rows migrate in place; no task rows are rewritten during migration.
- The Office per-specialist reset now archives full task snapshots to task_reset_archive inside the same SQLite transaction before deleting live rows. If archive insertion fails, the reset rolls back. Bulk reset remains disabled.
- Reset confirmation now explains that live rows are cleared but a local snapshot is retained. The current live queue remains separate from the Second Brain memory database.
- Regression tests cover input validation, single-claim behavior, attempt counting, retry cooldown/limit and archive-first reset behavior.


## Live Natrix end-to-end verification (2026-11-23)
- A controlled security-only request was routed through `scripts.intent_router.route_message`, claimed by Natrix, executed by Friday, and recorded as `done` in `company.db` (specialist task 7755; handoff marker 7754).
- Friday's report is saved at `D:\mysecondbrain_gideonatrix\mysecondbrain\Security\friday_report_20261123_084444.json`. The Agent Security Guard audit verified 8,283 records with zero unchained records; Windows Defender antivirus/real-time protection and Domain/Private/Public firewall profiles were enabled. The source scanner found no possible hard-coded secret patterns in its Python scan; the report's targeted project-path scan count was 0.
- The first QA wording included a negated publishing instruction. The old substring matcher incorrectly routed it to Didi. Didi's existing gate held the task because there was no clip artifact; scheduling was dry-run and YouTube Shorts/TikTok/Instagram Reels were all locked. No post was published. The task and its result remain in the queue history as an honest QA trace.
- Intent classification now uses whole-word/phrase matches and ignores keywords explicitly negated in the nearby clause. Regression tests cover negative publishing language, the `posture`/`post` substring collision, and a genuine positive publish request.
- Full local test suite after the fix: 168 tests passed. Office health endpoint remained healthy.


## Isolated Natrix dispatch regression tests (2026-11-23)
- Added `tests/test_natrix_e2e.py` with a temporary SQLite database and temporary specialist scripts. The test exercises the real Natrix `dispatch()` function and child-process handoff without touching `data/company.db`, the Hermes gateway, or the Second Brain vault.
- Success-path coverage verifies a specialist receives the task, writes its result to the task row, and Natrix records a successful dispatch marker.
- Failure-path coverage simulates a specialist process exiting with code 7; Natrix records the error and returns the still-processing task to the pending retry state instead of crashing.
- The two new end-to-end tests pass. Full local unittest suite: 170 tests passed. `pytest` is not installed, so validation used Python's built-in unittest discovery.
- No live tasks were submitted; the live queue remains untouched.


## Natrix execution intelligence timeline (2026-11-23)
- Added an append-only local `task_events` table to the existing Clips Company SQLite database. New tasks record creation, atomic specialist claims, retry scheduling with the recorded error/cooldown, and terminal status transitions with the acting specialist.
- Office task drill-down now includes `VIEW EXECUTION TIMELINE`, which opens a per-task trace with timestamps, actor, status transitions, retry details, final error and result. The read-only `/task-timeline?task_id=...` endpoint returns only the selected task and its event history.
- Older tasks created before this upgrade display a clearly labeled baseline note; the system does not invent missing historical steps.
- Specialist reset now stores the task's timeline events inside the existing `task_reset_archive.task_json` snapshot in the same transaction, then removes the live event rows with the task. Archived task timelines remain retrievable through the same endpoint.
- Tests verify ordered create/claim/complete events, retry details and failed status errors. Full local suite: 173 tests passed. A temporary-database reset test verified 3 events preserved in the archive and 0 remaining live rows/events.
- No production tasks were created, completed, reset or modified for testing.


## Natrix Team Command Centre (2026-11-23)
- Hermes Office ? Office ? TEAM COMMAND CENTRE provides a unified, read-only operations view of the configured specialist roster and recent task execution.
- The local /command-centre endpoint reads company.db in read-only mode and returns actual per-specialist pending/processing/done/failed/stale counts, each specialist's current processing assignment when present, recent task summaries/errors/attempt counts, and the existing active handoff groups.
- The panel includes workload cards, task filters, execution-trace drill-down and six-second refresh while the panel is open. It does not queue, claim, retry, reset, or otherwise modify tasks.
- Explicit dependency references are surfaced as blockers only when the referenced task is present in the returned recent task window and is not complete. Missing or unrecorded dependency relationships are not guessed.
- The task stream is capped at the most recent 300 task rows at the API and displays up to 80 in the panel. The live queue is unchanged; no test tasks were submitted.
- Verified: server.py compiles; all three inline JavaScript blocks pass node --check; the live /command-centre endpoint returns ok=true, 7 configured specialists and the actual current task counts. Office health returned HTTP 200 after the watchdog restarted the updated server.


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


## Natrix Team Learning Loop v1 (2026-11-23)
- Extended the canonical D: Second Brain integration in core/team_memory.py with learning_loop_insights(). It derives specialist profiles from archived project/task outcomes without mutating the live task queue.
- The learning report separates observed outcomes from reusable knowledge. A specialist strength is only surfaced after at least 3 archived completions for the same task kind and at least 1 referenced artifact file that currently exists locally. The confidence is labelled observed, not proven.
- Existing artifact verification checks file existence only; it does not claim to validate artifact contents or quality. A done status without an existing artifact path is not enough to create a strength claim.
- Failure evidence is shown with its project/task context. Cross-project recurring failure patterns continue to require matching evidence from at least 2 distinct archived projects.
- Only explicitly saved or human-approved lessons appear in specialist learning context. Pending failure proposals remain review-only and are not retrieved as approved knowledge.
- Memory Room now has a Team Learning Loop view showing archived outcomes, verified artifact counts, observed strengths, recorded mistakes, approved lessons and recurring cross-project failures. The Obsidian vault now generates Development/Natrix Team Memory/Team Learning Loop.md and links it from Natrix Team Memory.md.
- Adaptive team recommendations include relevant observed strengths, approved lessons and failure evidence as explainable context. A strength that passes the evidence threshold adds a transparent +5 fit adjustment with an explicit reason. Lessons and failures are surfaced for review; assignments, specialist policy and retry behavior are never changed automatically.
- Current live archive coverage is small: 2 archived project records, Didi and Friday each have 1 completed outcome, and neither currently has a verified artifact path. Therefore no specialist strengths are claimed yet. This is an insufficient sample, not a negative performance assessment.
- Added tests for the 3-completion + existing-artifact threshold, missing-artifact suppression, approved-lesson-only visibility and dashboard API shape. Full suite: 196 tests passed. Python compilation passed; all 7 inline Office JavaScript blocks passed Node syntax validation. Live /team-memory and all 7 /team-recommendations categories returned successfully.
- No production task was created, reset, claimed, assigned, retried or modified. The live task queue was not changed.


## Natrix Project Intelligence v1 (2026-11-23)
- Read-only analysis groups archived projects by exact specialist combination and measures full-project completion, failures, and existing artifact evidence.
- `observed` requires >=3 separate projects, >=2 fully successful projects, and >=1 artifact path that exists locally. All smaller samples remain `low_sample`.
- Similar-project matching is advisory and based on archived title/brief/team text.
- No task creation, assignment, retry, reset, or queue mutation is performed.


## Natrix Project Forecasting v1 (2026-11-23)
- Existing project planner previews now include specialist work units, dependency-aware stage timing, measured workload, queue pressure, and sampled failure bottlenecks.
- Per-specialist timing requires at least 3 valid completed task timings; otherwise no duration estimate is displayed.
- Sequential workload is the sum of per-stage median timings and is not a deadline promise.
- Queue pressure >=2 active/queued tasks and failure rate >=30% across >=3 terminal records are surfaced for review.
- Forecasting is read-only and does not create or modify queue tasks.
- Canonical Obsidian note: `Development/Natrix Team Memory/Project Forecasting.md`.


## Project Execution Intelligence v1 (2026-11-23)
- Added `core/project_execution.py` to attach approved Office planner projects to the exact root and specialist task IDs already created by the existing queue approval.
- Added local SQLite metadata tables `project_executions` and `project_execution_stages` in the live company DB. Approval is idempotent by queue key; dependencies are resolved to actual task IDs.
- Added read-only `/team-memory/execution` reconciliation endpoint and Memory Room → LIVE EXECUTION tab.
- Reports progress, completed actual workload, blocked prerequisites, queue/processing delays against measured thresholds, errors, and remaining sequential workload.
- Remaining workload is recalculated from unfinished stages' historical medians; after a measured stage completes, the observed actual/forecast ratio adjusts the remaining estimate. No calendar deadline is inferred.
- Tracking starts only after the existing explicit approval action succeeds. Preview-only requests are not tracked.
- No task rows are created, modified, deleted, retried, reassigned, reset or restored by monitoring. All data remains local.
- Documentation: D:\\mysecondbrain_gideonatrix\\mysecondbrain\\Development\\Natrix Team Memory\\Project Execution Intelligence.md.


## Natrix Project Completion Intelligence v1 (2026-11-23)
- Added core/project_completion.py and local project_completion_reviews metadata to reconcile approved specialist stages against the exact result records already present in the live company DB.
- Checks only explicitly reported absolute artifact paths: existence, file type, nonzero size, and SHA-256 for files <=20 MB. Does not guess paths or scan folders.
- Separates reported task completion from verified completion. Stage requirements are derived from the approved planner objectives; the original brief is a separate overall handover requirement.
- Approval is refused unless the linked task is done and at least one reported artifact file exists and is nonempty. Final handover requires explicit human approval of every stage requirement and the overall brief.
- File presence/hash is not proof of semantic correctness, functionality, test coverage or requirement satisfaction. Human review remains mandatory; disappeared evidence invalidates prior approval in the live view.
- Office endpoints: GET /team-memory/completion; POST /team-memory/completion/review. UI: Memory Room → COMPLETION & HANDOVER.
- Review decisions are stored separately from task rows. No task create/delete/reset/retry/reassignment/status mutation, automatic command execution, cloud API or paid service.
- Five focused tests passed; full suite: 212 tests passed. Python compilation and all 7 inline Office JS syntax checks passed.
- Canonical note: D:\\mysecondbrain_gideonatrix\\mysecondbrain\\Development\\Natrix Team Memory\\Project Completion Intelligence.md.


## Natrix Automated Quality Assurance Intelligence v1 (2026-11-23)
- Added core/project_qa.py, QA metadata table project_qa_runs, and Office GET /team-memory/qa, POST /team-memory/qa/run, POST /team-memory/qa/repair.
- RUN STATIC QA inspects only absolute artifact paths explicitly reported by the linked specialist task, and only within C:\\Users\\GideoNatrix or D:\\mysecondbrain_gideonatrix. File and parser size/time limits apply.
- Static checks: Python AST parse (no import/execute), Node --check (no source execute), JSON parse, HTML parser, ZIP CRC, CSS brace balance, image signatures, text non-empty/encoding and placeholder warnings. Unsupported formats remain human review.
- No project tests, package scripts, build scripts, installers, shell commands, or specialist-generated commands are executed. passed is a static-check result, not a guarantee of functional correctness.
- Explicit repair handoff is limited to a failed Dexter dev_job in build mode. User confirmation creates a new non-repeat-safe task containing concrete findings; original task is untouched. No automatic retry or repair.
- QA writes only to separate QA metadata; task rows remain unchanged during inspection. Seven focused tests and full suite passed (219 tests); Python compile and all seven inline Office JS syntax checks passed.
- Canonical note: D:\\mysecondbrain_gideonatrix\\mysecondbrain\\Development\\Natrix Team Memory\\Automated Quality Assurance Intelligence.md.

- QA v1.1 addendum: saved Dexter reports are now scanned only within explicit Files created/changed, Deliverables, or Output files sections. Declared absolute paths are resolved and confined to local QA roots before inspection. Focused QA tests: 8 passed; full suite: 220 passed.
