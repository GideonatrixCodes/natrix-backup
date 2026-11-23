# Project Pilot Launcher v1

Date: 2026-11-23

## Purpose

Upgrade the existing Office Project Planner into a structured, approval-gated Project Pilot Launcher. It reuses the existing Natrix multi-specialist planner, local team-memory retrieval, specialist performance signals, workload forecasts, dependency queue, autonomous stage workflow, QA, and final handover system.

## Pilot brief contract

The Office planner now captures:
- Project name (required, max 120 characters)
- Objective (required, max 6,000 characters)
- Deliverables (1–20, each max 300 characters)
- Acceptance criteria (1–20, each max 400 characters; combined deliverable + criterion text max 2,400 characters)

The plan preview sends the objective and complete pilot contract to the existing project planner. Resulting specialist tasks receive the full enriched brief so deliverables and acceptance criteria are visible to the team.

A tracked pilot requires a multi-specialist plan. Single-specialist/direct routes remain available through the existing normal router but cannot masquerade as a tracked team pilot.

## Persistence and handover

The project execution module creates the additive project_pilot_specs table only when its existing project-registration connection is opened. It stores project name, objective, deliverables, acceptance criteria and creation timestamp, keyed to the tracked project ID.

Approved project registration stores this metadata only after the existing queue approval has created an orchestrated team and the exact approved specialist task IDs match the reviewed stages. It does not create or alter tasks itself.

Project completion adds each acceptance criterion as its own requirement, using IDs of the form project_id:criterion:number. A criterion becomes reviewable only after every approved stage is reported done and each stage has at least one explicitly reported nonempty artifact. Artifact presence is not proof that a criterion is met; each criterion still requires explicit human approval. Final handover also remains a separate explicit approval.

Office completion cards show the project name, objective, deliverables and individual acceptance criteria. Live Execution shows the project name. Integration & Reliability now expects and counts project_pilot_specs.

## API

- POST /team-memory/plan accepts {brief, pilot_spec} and returns the existing memory-aware team plan plus the validated pilot contract.
- POST /team-memory/queue accepts {brief, pilot_spec, queue_key}. It revalidates the contract, regenerates the plan, requires a multi-agent plan, then calls the existing router only after the user's explicit confirmation.
- Existing legacy planner requests without pilot_spec remain compatible.

## Safety boundaries

- Generating or editing a preview creates no task rows.
- Only the explicit Confirm & Queue action creates the approved specialist tasks.
- No current tasks are reset, deleted, restored, reassigned or overwritten.
- No active project is automatically created during deployment or testing.
- No Second Brain memory is silently promoted, edited or deleted.
- No automatic project approval, runtime test execution, repair, deployment or handover acceptance.
- Acceptance criteria are review gates, not auto-passing checks.
- All pilot metadata is stored locally in company.db; no cloud service or paid API is required.
- Existing project execution, workflow, QA, regression and reliability systems are reused.

## Validation

- New pilot API contract tests: 4 passed.
- New persistence and criterion-gate tests: 2 passed.
- Full Clips Company suite: 277 passed.
- Python compilation passed for project execution, completion, reliability and Office server modules.
- All 7 Office inline JavaScript blocks passed Node syntax checks.
- Validation used temporary SQLite fixtures; no real pilot was queued.
- Live task queue and project registry are to be checked after the guarded Office server restart.

## Next action

Open Office → Memory Room → Project Planner. Enter a project name, objective, deliverables and acceptance criteria, generate the team preview, review all specialist stages and then explicitly confirm queueing when ready. No project will start until that final confirmation.

## Live deployment verification

- Office server restarted through its watchdog; only the verified listener for C:\\Users\\GideoNatrix\\jarvis-network\\server.py was stopped. The watchdog remained running.
- HTTP 200: /health, /app.html, /team-memory/execution, /team-memory/completion and /team-memory/reliability.
- Reliability status: healthy; project_pilot_specs present and counted; no missing module tables.
- POST /team-memory/plan returned a valid three-stage multi-agent preview (EDD → ED → Dexter) for a synthetic pilot contract.
- Preview-only check left the live queue at 20 tasks and project registry at 0. No project was queued and no pilot metadata record was created.
