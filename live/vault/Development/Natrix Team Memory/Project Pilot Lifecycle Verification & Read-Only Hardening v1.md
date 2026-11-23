# Project Pilot Lifecycle Verification & Read-Only Hardening v1

Date: 2026-11-23

## Objective

Complete the final pre-approval verification layer for Natrix Project Pilot. Exercise the approved project lifecycle in an isolated database and tighten all dashboard/report paths so monitoring cannot initialise or migrate SQLite schemas as a side effect.

## Isolated full lifecycle simulation

New test: `tests/test_project_pilot_lifecycle.py`

The simulation uses a TemporaryDirectory database, test artifacts, a temporary project folder and the local Python executable. It does not use the production queue, Hermes gateway, or Second Brain.

Verified sequence:

1. Register an explicitly approved multi-specialist fixture and attach exact existing task IDs.
2. Complete EDD research and Dexter development stages through the real StateStore completion hook.
3. Automatically checkpoint specialist-reported artifacts and run static QA.
4. Enable a confined test profile explicitly within the isolated fixture.
5. Run a passing test suite and promote the passing run to a versioned baseline.
6. Change a test to fail and confirm regression status becomes `regressed`.
7. Restore the passing test and confirm regression status returns to `clear`.
8. Modify a reported dependency and capture its changed hash.
9. Detect the downstream importing stage and surface a human change-review recommendation.
10. Record explicit review decisions and re-run static QA.
11. Require individual approval of each stage, every acceptance criterion and the overall handover.
12. Verify the final isolated project is on track and the integration audit is healthy.

The fixture asserts that exactly three task rows and one project row exist in its temporary database. It never touches the live company.db.

## Read-only database hardening

New shared helper: `core/db_readonly.py`

- Opens an existing SQLite database with the SQLite-enforced `mode=ro` URI.
- Provides table-existence checks without schema changes.
- Read-only mode is now used for project execution, completion, workflow, QA, test-profile/history, change-intelligence and change-review overviews.
- Missing module tables return an empty/not-initialised result instead of being created by a dashboard read.
- Project health aggregates only those read-only reports.
- Explicit write operations (project registration, completion review, QA, test profiles/runs, change captures/reviews and workflow events) retain their existing dedicated write connections.

## Artifact path confinement

- Completion evidence inspection now resolves a reported path and verifies it remains inside the approved local roots before checking existence or opening/hashing file content.
- Symlink-resolved paths outside the allowed roots are rejected as `path_outside_scope`.
- Temporary test fixtures explicitly patch the approved root to their own isolated folder.

## Reliability audit coverage

Expanded `core/integration_reliability.py` expected schema to include:
- project completion reviews
- automatic change checkpoint events
- file-change snapshots

The report now counts these tables as well as the existing project, task, QA, workflow, test and memory records.

## New validation tests

- `tests/test_read_only_overviews.py`: proves all dashboard overviews leave an uninitialised SQLite schema unchanged; proves out-of-root artifact evidence is not opened or hashed.
- `tests/test_project_pilot_lifecycle.py`: isolated end-to-end lifecycle with QA, regression, change review, human acceptance and final handover.
- Existing completion tests now explicitly confine their temporary artifact roots.

## Validation result

- Full Clips Company suite: **290 tests passed**.
- Focused read-only/lifecycle/QA/regression/change-review tests passed.
- Python compilation passed for all modified project modules.
- No project was created in the live database.
- No real pilot was queued or dispatched.
- No existing live task was reset, deleted, restored, reassigned or modified.
- No Second Brain memory was silently edited or promoted.

## Changed files

- `core/db_readonly.py` (new)
- `core/project_execution.py`
- `core/project_completion.py`
- `core/project_workflow.py`
- `core/project_qa.py`
- `core/project_test_runner.py`
- `core/project_change_intelligence.py`
- `core/project_change_review.py`
- `core/integration_reliability.py`
- `tests/test_read_only_overviews.py` (new)
- `tests/test_project_pilot_lifecycle.py` (new)
- `tests/test_project_completion.py`
- `tests/test_integration_reliability.py`

## Approval boundary

The isolated lifecycle simulation is test evidence only. It is not a production pilot and does not authorize real work. The first live project still requires the user's explicit approval in Natrix Office.
