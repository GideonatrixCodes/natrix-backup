

## Natrix Project Regression Intelligence v1 (2026-11-23)
- Per-project-stage passing test baselines are stored in local `company.db` (`project_test_baselines`). Runtime runs now retain version labels, parsed test case results, and regression comparisons.
- User explicitly promotes a successful run as a labelled baseline; failed or timed-out runs cannot be baselines. Baseline history is append-only and scoped to an approved project/stage.
- Individual test identifiers are parsed from verbose Python unittest/pytest output and Node built-in `--test --test-reporter=tap` output. Python profiles require `-v`/`--verbose`.
- Later runs compare with the latest promoted baseline and report `regressed`, `coverage_changed`, `clear`, `unmapped_failure`, or `not_compared`. New tests are tracked separately. Missing baseline tests are coverage changes, not automatically called code regressions.
- Office exposes explicit SET / UPDATE PASSING BASELINE after a successful run, version/commit labels per run, and comparison details.
- No automatic baseline promotion or test execution; existing user confirmations, local path confinement, shell=False, timeout/output bounds and separate task metadata remain. No task rows are modified.
- 16 focused tests and full 236-test suite passed; temporary fixture projects only, no production project tests or baselines created.
- Canonical note: `Development/Natrix Team Memory/Project Regression Intelligence v1.md`.


## Natrix Project Change Intelligence v1 (2026-11-23)
- Added append-only project checkpoint and per-file snapshot metadata to local Clips Company company.db.
- Capture is an explicit Office action. It hashes only absolute artifact paths reported by the exact tasks linked to approved project stages and confined to the two approved local roots; per-file hash limit is 20 MB.
- Snapshots retain current and previous SHA-256 values, file status, size, stage, specialist, task ID and capture time. First capture establishes the initial baseline; later captures classify unchanged/modified/newly reported files.
- Dependency links are conservative and limited to the current reported artifact set: Python AST imports (high confidence) and relative JS import/require pattern matching (medium confidence). This is not a complete runtime dependency graph.
- Changed source files can flag importing artifact stages for review. The Office identifies whether an approved test profile is enabled, but does not run tests or builds automatically.
- No task queue mutation, repair, retry, reassignment, broad filesystem scan or deliverable-file modification.
- 7 focused tests and full 243-test suite passed; all 3 non-empty Office inline JS blocks passed Node syntax validation. Only temporary fixtures were captured; no production checkpoint yet.
- Canonical note: Development/Natrix Team Memory/Project Change Intelligence v1.md.


## Natrix Automatic Change Capture v2 (2026-11-23)
- StateStore.update_task now invokes the project change capture hook after a real task transition to done, and only when that exact task ID is linked to an approved project_execution_stages row.
- Captures include only explicitly reported artifact paths from project stage tasks currently in done state. Pending, processing, failed and missing stages are excluded.
- A completion-triggered capture includes all completed stages in the project so later checkpoints compare earlier deliverables with current content.
- project_change_captures now records trigger_task_id, trigger_stage and capture_source. A partial unique index prevents duplicate automatic captures per task. project_change_auto_events records started/captured/failed state and errors.
- Existing v1 metadata migrates additively. Capture runs after the task result commit; capture failures do not change task status or interrupt worker completion. No queue mutation, tests, builds, repairs, retries or shell commands are performed.
- Manual checkpoints remain available. Office shows AUTOMATIC/MANUAL history and automatic event outcomes.
- Verification: 10 focused tests and 246 full suite tests passed. No production project was triggered or captured during testing.
- Canonical note: Development/Natrix Team Memory/Automatic Change Capture v2.md.
