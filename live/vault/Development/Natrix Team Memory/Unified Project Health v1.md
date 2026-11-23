# Unified Project Health v1

## Purpose
The Memory Room Project Health view combines existing project evidence into one read-only status page. It is a roll-up, not a new task orchestrator.

## Inputs
- Approved project execution: stage status, progress, measured blockers and delays, remaining-work estimate and estimate confidence.
- Project completion: reported artifact evidence, human-approved requirements and handover status.
- Static QA: latest saved result and findings per stage.
- Runtime test intelligence: latest bounded test run, regression comparison state, approved profile availability and baseline label.
- Project Change Intelligence: latest file state and checkpoint count.
- Change Review Intelligence: pending human decisions and recommendation count.

## Health states
- `attention`: a stage failed/cancelled/is missing, static QA failed, or a regression is explicitly marked `regressed`.
- `watch`: blockers or delays exist, QA requires manual review, regression comparison is incomplete/changed/unmapped, a test run lacks a comparable baseline, change reviews are pending, or handover is not approved.
- `on_track`: none of the above warning signals are currently recorded.

These labels summarize recorded evidence only. An in-progress project can be on track; a completed project can still be on watch if handover is not approved. Missing QA/test history is displayed as `not_run`, never treated as a pass.

## Interface
- Backend module: `core/project_health.py`
- GET endpoint: `/team-memory/health`
- Memory Room tab: `PROJECT HEALTH`

## Safety
- Calls existing read-oriented overview functions and joins their results in memory.
- Does not execute tests, builds, repairs, retries, deployments or shell commands.
- Does not update task statuses, queue rows, baselines, review decisions or project files.
- Does not retroactively register untracked tasks as projects.
- No health score is presented as a probability or guarantee.

## Validation
- Focused tests cover aggregation, critical QA/regression escalation and an empty project registry.
- Focused project-health tests: 3 passed.
- Full Clips Company suite: 252 passed.
- Python compilation passed for the health module and Office server.
- All 7 Office inline JavaScript blocks passed Node syntax checks.
- Live Office health, unified project-health and Command Centre endpoints are checked after restart.
- Current live registry contains 0 tracked projects; the view correctly displays an empty state without registering existing queue tasks.
