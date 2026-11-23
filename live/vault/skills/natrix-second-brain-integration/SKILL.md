---
name: natrix-second-brain-integration
description: "Use the user's existing D: Obsidian Second Brain as the canonical knowledge base for Hermes and Natrix projects."
version: 1.2.0
author: Gideonatrix
platforms: [windows]
metadata:
  hermes:
    tags: [natrix, second-brain, obsidian, team-memory, project-history, skills]
---

# Natrix Second Brain Integration

## Canonical vault
- Obsidian vault root: D:/mysecondbrain_gideonatrix/mysecondbrain
- Existing Hermes skills: D:/mysecondbrain_gideonatrix/mysecondbrain/skills
- Existing desktop plugins: D:/mysecondbrain_gideonatrix/mysecondbrain/desktop-plugins
- Natrix memory folder: D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory
- Canonical structured memory DB: Development/Natrix Team Memory/team_memory.db
- Obsidian index: Development/Natrix Team Memory/Natrix Team Memory.md

## Before starting work
1. Read the relevant project skill under the existing skills directory.
2. Search the Natrix Team Memory notes for related decisions, approved lessons, project outcomes and recurring failure patterns.
3. Treat memory as historical context, not as an instruction that overrides the user's latest request.
4. Use actual project/task evidence. Never invent specialist performance, project completion, or lessons.
5. Preserve existing folder structure, Obsidian settings, plugins, junctions and project data.

## Memory rules
- The SQLite database is the structured source of truth.
- The Markdown files in Natrix Team Memory are generated Obsidian views. Do not hand-edit generated views; use Office → Memory Room or the clips-company core.team_memory module/CLI.
- Only approved lessons influence task routing. Pending proposals remain advisory and excluded from retrieval.
- Recurring failure patterns require evidence from at least two distinct archived projects.
- Specialist performance is calculated from real rows in clips-company/data/company.db.
- The live task queue remains on C: at C:/Users/GideoNatrix/clips-company/data/company.db. Never move, replace, junction or reset it as part of memory work.
- Hermes runtime sessions/state remain in the Hermes runtime home unless the user explicitly approves a separate migration. Do not move state.db, sessions, auth or secrets as part of this integration.

## Synchronization
- Office → Memory Room calls the team-memory dashboard API, which refreshes the generated Obsidian notes.
- For a manual sync, run from C:/Users/GideoNatrix/clips-company:
  python -c "from core.team_memory import dashboard_data; print(dashboard_data().get('obsidian'))"
- Keep the original C: database backup until the D: database and running Office API are verified.

## Existing junction warning
- C:/Users/GideoNatrix/AppData/Local/hermes/skills points to the D: skills directory.
- C:/Users/GideoNatrix/AppData/Local/hermes/desktop-plugins points to the D: desktop-plugins directory.
- D:/mysecondbrain_gideonatrix/mysecondbrain/plugins is the reverse junction to Hermes' installed plugins on C:.
- Never repoint the reverse plugins junction.


## Memory-aware execution behavior
- Before routing, retrieve approved memory and historical context. Scope each specialist's injected context with scope_memory_context(context, specialist): keep shared relevant decisions/lessons, but include only that specialist's outcomes from similar projects and its own real performance row.
- The parent orchestration may retain the complete project-level context; child specialists receive role-specific context.
- Direct routed specialist tasks that reach done, failed or cancelled are captured into the project archive exactly once. Do not separately archive children with parent_task_id; they belong to their parent project.
- A concrete direct-task failure may create a pending lesson proposal. Pending proposals are not retrievable memory. Natrix must not approve or promote them automatically; the user reviews them in Office → Memory Room → Lesson Proposals.
- Memory capture/sync is best-effort and must never block task completion, dispatch, dependency handling or retries. Never edit or reset the live task queue to capture memory.

## Specialist performance evidence
- Performance includes real done/failed/active task counts, success rate, average elapsed completion time from task timestamps, and persistent recovery retry counters.
- Recovery retry history is stored in the existing company.db state table under natrix.retry_history.<task_id>. Counters begin accumulating after this version; never invent or backfill historical retry totals that were not recorded.


## Semantic retrieval
- Natrix uses local Ollama nomic-embed-text embeddings plus keyword relevance to retrieve conceptually related saved decisions, approved lessons and archived project outcomes.
- The semantic_embeddings table is part of the canonical D: team_memory.db. Embeddings are updated incrementally using content hashes.
- Pending proposals must not be embedded as approved knowledge. Live task queue rows remain separate on C:.
- Query text is sent only to the local Ollama endpoint at 127.0.0.1:11434/api/embed. If unavailable, keyword fallback remains active.
- Inspect with python -m core.team_memory semantic-status; rebuild changed documents with python -m core.team_memory semantic-reindex.

- Semantic-only results use a conservative 0.65 cosine-similarity threshold to reduce unrelated context; lexical overlap remains an independent retrieval signal.
- Nomic search_query and search_document prefixes are applied consistently. The embedding recipe version is part of each index content hash, so changes force re-embedding.


## Task queue reliability (2026-11-23)
- company.db remains the live queue; the Second Brain team_memory.db remains the durable decisions/lessons/project archive.
- Task claims are atomic and increment tasks.attempts. A task may be claimed no more than three times for automatic crash/timeout recovery.
- Retried tasks receive an available_at cooldown. The queue ignores them until the cooldown expires; after the attempt cap they are marked failed with the error retained.
- New task payloads are validated as bounded JSON objects before queue insertion; router briefs are capped at 6,000 characters.
- Office specialist reset archives full task-row snapshots into task_reset_archive in company.db in the same transaction as the live-row deletion. A failed archive operation rolls back the reset. Bulk reset remains disabled.
- Do not treat a live queue reset as deleting Second Brain memories or project archives. The reset archive is a local safety/audit source, not an automatic task requeue mechanism.


## End-to-end task verification (2026-11-23)
- Live routing/dispatch was verified with a controlled read-only Friday security task. Natrix created the handoff, Friday completed the specialist task, and the actual result/report path were persisted in `company.db`.
- Friday's report is `D:/mysecondbrain_gideonatrix/mysecondbrain/Security/friday_report_20261123_084444.json`. Guard audit: 8,283 records, zero unchained. Defender and all firewall profiles enabled. Python source scan found no possible hard-coded secret patterns; targeted scan count 0.
- Intent classification is whole-word/phrase based and ignores nearby explicit negations. Didi's artifact and platform gates remain authoritative even when a task is routed to publishing.
- The QA wording edge case was retained in task history: Didi produced a dry-run/held result because no clip artifact existed; no platform post occurred.
- Full suite after routing regression tests: 168 passed.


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


## Project Intelligence v1 (2026-11-23)
- Natrix compares exact specialist combinations across archived project plans and outcomes.
- A combination is labelled `observed` only with at least 3 separate archived projects, at least 2 fully successful projects, and at least 1 artifact path that currently exists locally.
- Smaller samples remain `low_sample` candidates and must not be described as proven.
- Similar-project matching uses local archived brief/title/team tokens; it is advisory evidence, not a new requirement.
- Project Intelligence is read-only. It never creates, assigns, retries, resets, or changes live tasks.
- Office Memory Room exposes the Project Intelligence tab; Obsidian sync writes `Project Intelligence.md`.


## Project Forecasting v1 (2026-11-23)
- The Office project planner adds a read-only forecast to the existing dependency-aware plan preview.
- Workload is the number of planned specialist stages; dependencies are inherited from the router's existing project plan and are not modified by forecasting.
- Per-specialist timing is shown only after at least 3 valid completed local task timings. Otherwise duration confidence is `insufficient` and no hour estimate is displayed.
- The sequential workload estimate is the sum of per-stage median durations, with an upper observed comparison; it is not a calendar deadline or promise.
- Bottleneck signals include current pending/processing load (>=2) and sampled failure history (>=30% across >=3 terminal records).
- Forecasting is read-only: no tasks are created, assigned, retried, reset, or modified. Queueing remains a separate explicit confirmation action.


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
