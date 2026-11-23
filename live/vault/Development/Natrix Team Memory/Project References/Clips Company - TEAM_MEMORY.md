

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
