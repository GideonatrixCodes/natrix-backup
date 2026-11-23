# Natrix Project Regression Intelligence v1

Built 2026-11-23. Adds per-project-stage passing-test baselines and regression comparisons to the existing explicitly approved runtime test runner.

## Baselines and versions

- Module: `C:\Users\GideoNatrix\clips-company\core\project_test_runner.py`.
- New local SQLite metadata: `project_test_baselines`; extended `project_test_runs` with version label, extracted test-case outcomes, comparison details, and regression status.
- A baseline is created only when the user explicitly promotes a successful runtime test run from Memory Room. The user supplies a release/version/commit label.
- Failed or timed-out runs cannot become baselines. Baselines are append-only; setting a newer baseline does not erase previous baseline history.
- Baselines are scoped to an approved project ID and stage. The selected run must belong to that exact project/stage.

## Test identity and comparisons

- Python unittest and pytest profiles must include verbose output (`-v` / `--verbose`) so individual test identifiers can be recorded.
- Node uses its built-in `--test` runner with the explicit `--test-reporter=tap` option so individual test outcomes can be parsed reliably.
- Each run stores parsed test IDs and outcomes separately from stdout/stderr.
- Later runs compare against the most recently promoted baseline:
  - `regressed`: one or more previously passing test IDs now fail/error.
  - `coverage_changed`: one or more previously passing test IDs are no longer reported.
  - `clear`: no previously passing test ID regressed or disappeared.
  - `unmapped_failure`: the runner failed but no exact previously passing test ID could be matched.
  - `not_compared`: no baseline exists yet.
- New tests are recorded separately and do not alter the baseline automatically.
- A missing test is reported as a coverage change, not asserted to be a code regression. A test-suite failure without identifiable per-test output is not falsely labelled as a confirmed regression.

## Office workflow

Memory Room → COMPLETION & HANDOVER → approved project stage:
1. Configure an approved test profile if one does not exist.
2. Run the approved tests; provide an optional version/commit label.
3. After a fully passing run, choose SET / UPDATE PASSING BASELINE and confirm the baseline label.
4. On subsequent runs, Office displays the comparison status, baseline version, newly failing tests, and missing previous tests.
5. A passing run may be promoted as a newer baseline only by a separate explicit user action.

API:
- GET `/team-memory/qa` includes baseline history and per-run regression data.
- POST `/team-memory/qa/baseline` promotes a selected successful run after explicit user confirmation.
- POST `/team-memory/qa/test-run` accepts an optional `version_label` and records the comparison.

## Safety and data integrity

- No automatic baseline promotion. No automatic test execution, repair, task retry, task reset, or reassignment.
- Existing approved runner restrictions remain: Python unittest/pytest or Node built-in test runner with TAP reporting only, `shell=False`, confined project/test paths, bounded output and timeout, user confirmation for every run.
- Regression metadata is separate from specialist task rows. It does not modify attempts, status, result, dependencies or task history.
- Existing baseline records remain available after a new baseline is created.

## Verification

- 16 focused runtime/regression tests pass, including parser coverage for unittest, pytest and Node TAP, explicit baseline promotion, failed-run rejection, project/stage scoping, previously passing test regression detection, missing-test coverage-change detection, and repair gating.
- Full Clips Company suite: 236 tests passed.
- All three Office inline JavaScript blocks pass Node syntax validation.
- Regression behavior was tested using isolated temporary fixture projects. No production project test suite was executed, no production baseline was created, and no live queue task was added or reset.
