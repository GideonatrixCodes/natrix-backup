

## Natrix Project Regression Intelligence v1 (2026-11-23)
- Extended `core/project_test_runner.py` with append-only `project_test_baselines` and regression metadata on `project_test_runs`.
- A user explicitly promotes a passing run as a baseline and labels it with a release/version/commit. Failed/timed-out runs cannot be promoted; baselines are scoped to the approved project and stage.
- Extracts individual test identifiers from verbose Python unittest/pytest output and Node built-in test runner with explicit TAP reporting. Python profiles now require `-v`/`--verbose` to ensure test-level reporting.
- Later test runs compare against the latest explicitly promoted baseline. Statuses: `regressed` (previously passing case now fails), `coverage_changed` (baseline case no longer reported), `clear`, `unmapped_failure`, `not_compared`.
- New test IDs are recorded separately. No automatic baseline updates, test execution, repairs, task queue mutation or retry. All prior approved runner safeguards remain.
- Office Memory Room → COMPLETION & HANDOVER now displays baseline, version label, regression status, newly failing tests and missing previous tests. Users can explicitly set/update a baseline from a passing run.
- 16 focused tests passed; full suite: 236 passed; 3 Office inline JS scripts passed Node syntax validation. Temporary fixture projects only; no production baseline or queue task created.
- Canonical D: note: `Development/Natrix Team Memory/Project Regression Intelligence v1.md`.


## Natrix Project Change Intelligence v1 (2026-11-23)
- Added core/project_change_intelligence.py with append-only project_change_captures and project_file_change_snapshots metadata in company.db.
- Explicit Office checkpoints hash only exact specialist-reported artifact paths for approved tracked project stages, confined to C:\Users\GideoNatrix and D:\mysecondbrain_gideonatrix; 20 MB per-file bound.
- Before/after SHA-256 values and change classifications are retained. Python AST and relative JavaScript import analysis map dependencies only between reported artifacts; static dependency hints are advisory and incomplete.
- Changed artifacts and downstream importers flag project stages for review and surface whether an approved test profile exists. No tests/builds are auto-run and no task queue, retries, repairs or assignments are changed.
- Office APIs: GET /team-memory/changes and POST /team-memory/changes/capture. Memory Room → COMPLETION & HANDOVER → PROJECT CHANGE INTELLIGENCE.
- 7 focused tests passed; full Clips Company suite: 243 passed; 3 inline Office JS blocks passed Node syntax checks. No production checkpoint created.
- Canonical D: note: Development/Natrix Team Memory/Project Change Intelligence v1.md.


## Natrix Automatic Change Capture v2 (2026-11-23)
- core/state.py now triggers a checkpoint after a tracked specialist project-stage task transitions into done, after committing its result.
- The exact task must be linked to an approved project stage. Only artifact paths reported by completed stage tasks are included; pending/processing/failed stages are excluded.
- Automatic captures are idempotent per stage task, using trigger_task_id with a unique partial index. New project_change_auto_events records capture outcomes and errors.
- project_change_captures tracks trigger_task_id, trigger_stage and capture_source. Existing v1 databases migrate additively without overwriting history.
- Capture failure never converts a successful task into failure and never changes task queue rows. Manual checkpoints remain available; no automatic tests, builds, repairs, retries or shell commands.
- Office labels automatic vs manual checkpoints and displays automatic completion events. Full suite 246 passed; focused suite 10 passed. No production project captured during testing.
- Canonical D: note: Development/Natrix Team Memory/Automatic Change Capture v2.md.


## Change Review Intelligence v3

Implemented `core/project_change_review.py` and Office endpoints `/team-memory/change-review` and `/team-memory/change-review/decision`. The Memory Room includes a Change Review inbox grouping changed specialist-reported files by stage, explaining direct vs static-dependency evidence, and showing confidence and approved test-profile status. Decisions (`approved`, `dismissed`, `reviewed`) are append-only with optional notes. No tests, builds, repairs, retries, task-queue changes, or artifact edits are triggered by review actions. See the D: Second Brain note `Development/Natrix Team Memory/Change Review Intelligence v3.md`.


## Unified Project Health v1

Implemented `core/project_health.py` and Office GET endpoint `/team-memory/health`. The Memory Room Project Health tab aggregates existing approved-project execution, handover, static QA, saved test-run regression comparisons, checkpoint metadata and human change-review decisions. Statuses are `attention`, `watch`, and `on_track`; missing test/QA data is `not_run`, never assumed passing. The aggregation is read-only and does not create tasks, execute tests, or alter task state. See D: Second Brain note `Development/Natrix Team Memory/Unified Project Health v1.md`.


## Specialist Accountability v1 (2026-11-23)
- Added read-only `core/specialist_accountability.py` and Office GET `/team-memory/accountability`.
- Extends Memory Room Specialist Performance into evidence-based profiles: done/failed/cancelled/active/explicitly blocked and dependency-wait counts, blocker/dependent impact, success rate, attempt-based retry rate, median completion time, verified existing artifact paths, task-kind outcomes and concrete failure examples.
- Live task history and archived Second Brain project outcomes are separate to prevent double counting. Natrix orchestration/dispatch rows are excluded.
- Confidence labels describe sample volume only: under 5 insufficient, 5–9 early signal, 10+ established sample. No rankings, automatic assignment changes, retries, queue edits or memory promotion.
- 9 focused tests passed, including dependency blocker attribution; full Clips Company suite: 261 passed; all 7 inline Office JS blocks passed Node syntax checks; Python compilation passed. `/health`, `/team-memory/accountability`, `/team-memory/health` and `/command-centre` returned HTTP 200 after restart; live queue remained at 20 rows.
- Canonical D: note: `Development/Natrix Team Memory/Specialist Accountability v1.md`.


## Autonomous Project Workflow v1 (2026-11-23)
- Added `core/project_workflow.py`; exact approved stage completion now automatically checkpoints specialist-reported artifact paths and runs bounded static QA.
- Added append-only `project_workflow_events` and Office GET `/team-memory/workflow`; Memory Room → Autonomous Workflow shows stage QA, next action, dependency holds and handover readiness.
- Natrix's prerequisite dispatcher now holds dependent project tasks in `pending` when an approved predecessor stage has a confirmed static QA failure. After the artifact is corrected and static QA passes, normal dispatch releases the dependent task. Ordinary non-project dependencies are unchanged.
- `review_required` remains visible but does not hard-block the queue. Runtime tests, test profile creation, baseline promotion, repair tasks, builds, deployment and final requirement/handover approval remain explicit.
- No automatic retries, repairs, reassignment, task creation/deletion or retroactive project registration.
- 4 workflow tests + 4 dependency tests passed; full Clips Company suite: 266 passed; Python compilation passed; all 7 inline Office JS blocks passed Node syntax checks. Live endpoint verification and post-restart queue preservation are recorded in the canonical D: note.
- Canonical D: note: `Development/Natrix Team Memory/Autonomous Project Workflow v1.md`.


## Integration & Reliability v1 (2026-11-23)
- Added read-only `core/integration_reliability.py` and GET `/team-memory/reliability`; Memory Room → INTEGRATION & RELIABILITY.
- Audits company.db and canonical D: team_memory.db SQLite integrity, foreign-key integrity, deployed module tables, task/project references, workflow event gaps, latest failed-QA dependency progression, orphan workflow events and orphan regression baselines.
- Findings are healthy/watch/attention; historical gaps are surfaced for review. No schema migration, task/project mutation, retries, repairs, reassignment, queue reset or automatic data correction.
- 5 focused tests passed; full Clips Company suite: 271 passed; Python compilation passed; all 7 Office inline JS blocks passed syntax checks.
- Live audit: healthy, company.db 11/11 expected tables and integrity ok, Second Brain 4/4 tables and integrity ok, 0 foreign-key violations, no findings. Live queue 20 tasks (19 done, 1 failed), project registry 0; no data changed.
- Canonical D: note: `Development/Natrix Team Memory/Integration & Reliability v1.md`.


## Project Pilot Launcher v1 (2026-11-23)
- Upgraded the Memory Room Project Planner into Project Pilot Launcher v1 with required project name, objective, deliverables and measurable acceptance criteria.
- The local planner still uses saved decisions, approved lessons, similar archived projects, specialist performance and measured workload. The complete pilot contract is included in the brief sent to the selected specialists.
- Added project_pilot_specs persistence, linked only after the existing explicit multi-agent queue approval and exact specialist task-ID registration. Single-specialist/direct routes cannot be registered as tracked team pilots.
- Each acceptance criterion becomes a separate human review gate in Project Completion & Handover. It is reviewable only when all project stages are done and every stage has at least one explicitly reported nonempty artifact. Artifact presence is not treated as proof; human review is still required.
- Live Execution and Completion views show the project name; Completion also shows the approved deliverables. Integration & Reliability checks the new pilot metadata table.
- No task reset, deletion, restoration, reassignment, auto-approval, auto-repair, deployment or silent memory mutation. Preview is read-only; only explicit Confirm & Queue creates tasks.
- 4 pilot API tests + 2 persistence/criterion tests passed; full Clips Company suite: 277 passed; Python compilation passed; all 7 inline Office JS blocks passed Node syntax checks. Temporary test databases only; no real pilot queued.
- Canonical D: note: Development/Natrix Team Memory/Project Pilot Launcher v1.md.

- Live deployment: Office endpoints returned HTTP 200; reliability healthy; synthetic POST preview assembled EDD → ED → Dexter; live queue remained 20 and project registry remained 0. No pilot queued.


## Project Pilot Launch Integrity v1 (2026-11-23)
- Added deterministic launch preflight for multi-agent pilots: supported distinct specialists, sequential stage numbers, required role/objective, valid earlier-stage dependencies, and required project contract.
- Structural problems block queueing; insufficient forecast samples, low specialist history and forecast bottlenecks are surfaced as warnings and do not invent estimates.
- Added SHA-256 signature over the enriched brief, contract, specialist graph, forecast, retrieved memories, similar projects and risk context. The server regenerates and compares it before dispatch; stale previews are rejected before task creation.
- The live router specialist sequence is checked against the reviewed sequence before calling route_message.
- Office Project Planner displays LAUNCH INTEGRITY PREFLIGHT with READY/WATCH/BLOCKED, passed checks, blockers and warnings. Queue button requires both a valid preflight and review signature.
- Fixed enriched specialist brief formatting to use real newlines between objective, deliverables and acceptance criteria.
- Validation: 9 launch-readiness tests + 5 pilot API tests; full suite 287 passed; Python compile passed; 3 inline JS blocks passed Node syntax. Live stale-signature attempt rejected with HTTP 400; live queue remained 20 tasks and 0 projects. No real pilot queued.
- Canonical D: note: Development/Natrix Team Memory/Project Pilot Launch Integrity v1.md.


## Project Pilot Lifecycle Verification & Read-Only Hardening v1 (2026-11-23)
- New shared `core/db_readonly.py` opens SQLite using enforced `mode=ro`. Project execution/completion/workflow/QA/test-history/change-intelligence/change-review overview paths now use it; missing module tables are reported as uninitialised instead of created by dashboard reads.
- Completion artifact evidence is confined to approved local roots before file content is opened or hashed; resolved symlink targets outside roots are rejected.
- Integration reliability expected schema expanded to include project completion reviews, automatic change checkpoint events and file snapshots.
- Added isolated full lifecycle test through EDD research, Dexter build, completion hooks, automatic static QA, explicitly enabled local test profile, passing baseline, detected regression, restored passing test, changed dependency review, per-requirement human approvals, final handover, health and reliability.
- Added `tests/test_read_only_overviews.py` and `tests/test_project_pilot_lifecycle.py`; completion/reliability tests updated for scoped artifact roots and full schema.
- Full suite: 290 passed. All lifecycle fixture data is temporary and no live tasks, live project, Hermes gateway or D: Second Brain records were modified.
- Real project launch remains paused for explicit user approval.
