

## Natrix Autonomous Testing & Repair v2 (2026-11-23)
- Added `core/project_test_runner.py` with separate `project_test_profiles` and `project_test_runs` metadata in the live company DB.
- Profiles are user-approved per tracked project stage and bind an explicit local project root, Python/Node executable, exact argv, and 1–300 second timeout. Only Python unittest/pytest or Node built-in `--test` runners are accepted; shell/package/build commands and inline code flags are rejected.
- User must separately confirm every run after seeing the exact command, working directory, and timeout. Execution uses `shell=False`, bounded output, a minimal environment, and confined project/test paths.
- Captures exit code, duration, pass/fail/timeout, stdout/stderr and full command context. Task rows are not modified by a test run.
- Failed/timed-out Dexter build tests can be handed to Dexter as a new, non-repeat-safe repair task only after user confirmation. The saved profile blocks reruns until that repair task completes; a new run then verifies the repaired project.
- No automatic test runs, repairs, arbitrary specialist-supplied commands, or production test execution. Test code executes only after explicit user confirmation; this is not a sandbox for hostile code.
- Nine focused runtime tests passed; full suite: 229 passed. All 3 Office inline JavaScript blocks passed Node syntax checks. Isolated temporary fixture tests only; no live queue task was created, reset, or modified.
- Canonical D: note: `Development/Natrix Team Memory/Autonomous Testing & Repair v2.md`.
