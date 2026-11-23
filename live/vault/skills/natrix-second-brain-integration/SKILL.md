

## Natrix Autonomous Testing & Repair v2 (2026-11-23)
- Runtime test profiles live in local `company.db` metadata (`project_test_profiles`, `project_test_runs`) and are implemented in `core/project_test_runner.py`.
- Profiles require explicit user approval and can attach only to approved tracked project stages. Exact project root, Python/Node test runner, argv and timeout are saved locally.
- Only Python `-m unittest` / `-m pytest` and Node `--test` are accepted. No shell execution, arbitrary specialist commands, inline-code flags, package scripts or build scripts. Test paths are confined to the approved project root.
- Each runtime run requires a separate user confirmation and shows the exact command, cwd and timeout. Uses `shell=False`, minimal environment, 1–300 second timeout and bounded output capture.
- Captured runtime results are separate from task rows. Only after a failed/timed-out test on a Dexter build stage may the user explicitly create a new, non-repeat-safe Dexter repair task. The next verification run is blocked until Dexter completes that repair.
- Never auto-run tests or auto-create repairs. Test code runs only after explicit user confirmation; the runner is bounded but not a security sandbox.
- Nine focused tests and the full 229-test suite passed; temporary fixture projects only. No live task rows changed.
- Canonical note: `Development/Natrix Team Memory/Autonomous Testing & Repair v2.md`.
