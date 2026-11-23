# Project Execution Intelligence v1

Implemented 2026-11-23.

## Purpose
Track an approved Natrix multi-agent project from the existing Office Project Planner approval action. The system records the exact root orchestration task and specialist task IDs created by that approval. It does not create a second queue or duplicate specialist work.

## Persistent records
The live queue database remains:
`C:\Users\GideoNatrix\clips-company\data\company.db`

New metadata tables:
- `project_executions`: approved brief, queue key, root task ID, original stage plan and forecast, approval timestamp and derived project status.
- `project_execution_stages`: ordered specialist stage, actual task ID, role, resolved prerequisite task IDs and original per-specialist forecast.

Registration is idempotent by the approval queue key. Dependencies are persisted as the actual prerequisite task IDs, not just specialist names.

## Live intelligence
Office endpoint: `/team-memory/execution`

For each tracked project it reconciles the stage rows against the current `tasks` table and reports:
- completed, failed/missing, blocked and delayed stage counts;
- percentage of stages completed;
- per-stage live status, task ID, prerequisite blockers, errors, elapsed time and actual completion time;
- actual completed workload;
- expected remaining sequential workload.

A stage is blocked when it is pending and one or more prerequisite tasks have not completed. A pending stage with no unresolved prerequisite can be marked delayed if its queue wait exceeds a measured upper-observed duration (or twice its measured median when no upper value exists). A processing stage uses the same measured threshold. If no reliable duration baseline exists, the system does not invent a delay threshold.

Remaining workload is recalculated from the historical median durations of unfinished stages. Once at least one stage in the project completes with a measured baseline, the observed actual/forecast ratio is applied to the remaining workload. This is a workload estimate, not a calendar deadline.

## Safety boundaries
- A preview does not create a project record.
- Tracking begins only after the existing explicit CONFIRM & QUEUE action succeeds.
- The tracker attaches to the exact task IDs created by the existing router.
- Monitoring does not create, delete, retry, reassign, reset, restore or mutate task rows.
- A queue reset can make a tracked stage appear missing; the tracker reports that state rather than restoring old work.
- All tracking data stays in the local company database. No cloud service is used.

## Office UI
Memory Room → LIVE EXECUTION shows project progress, expected remaining workload, timing recalibration, stage statuses, blockers and task IDs. Refresh reads current task state.

## Verification
Automated tests cover approval-only registration, idempotency, dependency ID resolution, blocked-stage detection, progress calculation and remaining-workload recalibration.