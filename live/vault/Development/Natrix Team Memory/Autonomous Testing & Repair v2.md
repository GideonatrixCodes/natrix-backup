

# Natrix Autonomous Testing & Repair v2

Built 2026-11-23. This upgrade adds controlled runtime verification to the existing static QA system. It does not execute commands reported by specialists.

## Trusted test profiles

- Module: `C:\\Users\\GideoNatrix\\clips-company\\core\\project_test_runner.py`
- Local metadata tables: `project_test_profiles` and `project_test_runs` in `company.db`.
- A profile can be attached only to a stage already registered by explicit project approval.
- The user configures the exact project root, executable, argv, and timeout from Memory Room → COMPLETION & HANDOVER → CONFIGURE TEST PROFILE.
- Project roots must resolve inside `C:\\Users\\GideoNatrix` or `D:\\mysecondbrain_gideonatrix`.
- Only Python `-m unittest` / `-m pytest` and Node's built-in `--test` runner are accepted. Inline-code flags and arbitrary package/build commands are rejected. Test discovery paths must remain inside the approved project root.
- Each profile save requires explicit approval. Saving a profile does not run it.

## Runtime execution and verification loop

- RUN APPROVED TESTS shows the exact saved command, working folder, and timeout and requires a separate confirmation every run.
- Execution uses argv (not a shell), a minimal inherited environment, a 1–300 second hard timeout, and bounded stdout/stderr capture (64 KB each).
- Results record pass, fail, or timeout; exit code, duration, command, cwd, and captured logs are stored separately from task rows.
- Runs are allowed only after the linked specialist stage is complete. If a runtime repair is queued, verification is locked until that Dexter task is complete.
- A failed/timed-out test on a Dexter build stage can expose SEND TEST FAILURE TO DEXTER. The user confirms before one new build task is created with the captured failure logs and original build context. It is not a retry and is not repeat-safe.
- After Dexter completes the repair, the user can rerun the exact approved test profile. The new run becomes the verification evidence; a prior failure is never overwritten.

## Safety boundaries

- No automatic test runs, builds, installers, package scripts, shell commands, arbitrary specialist-supplied commands, or unattended repairs.
- No arbitrary executable is accepted; only Python/Node runners resolved from the local PATH or inside the approved local roots.
- The runner does not update specialist task statuses, attempts, results, or dependencies. Test history and profile state are separate QA metadata. Creating a repair task is the only deliberate queue mutation and requires confirmation.
- Test code itself executes when a user confirms a run. Use this only for projects and test suites you trust. A timeout bounds the main runner process; it is not a sandbox for hostile code.

## Endpoints and UI

- GET `/team-memory/qa` now includes static QA history plus test profiles and runtime test history.
- POST `/team-memory/qa/test-profile` saves a user-approved profile.
- POST `/team-memory/qa/test-run` runs the saved profile after user confirmation in the UI.
- POST `/team-memory/qa/test-repair` creates an explicit Dexter runtime repair task from the latest failed/timed-out run.
- Office UI: Memory Room → COMPLETION & HANDOVER → each approved stage.

## Verification

- Nine focused runtime-runner tests pass, including explicit profile approval, root confinement, rejection of inline code, no task-row mutation, completed-stage gating, runtime failure handoff, and verify-after-repair gating.
- Full Clips Company suite: 229 tests passed.
- Python compilation passed for the runner, server and tests. All three inline Office JavaScript blocks passed Node syntax validation.
- Runtime execution was tested only in isolated temporary fixture projects. No production project tests were run, no live queue task was created, and the existing task queue was not reset or modified.
