# Autonomous Project Workflow v1

Date: 2026-11-23

## Purpose

Turn the existing approved multi-specialist queue into an event-driven workflow with automatic artifact checkpointing, static QA and a quality gate between dependent project stages.

## Automatic completion flow

When the exact specialist task linked to an approved project stage transitions to `done`:

1. The task result is committed first. Workflow failures can never roll back or fail the specialist completion.
2. Natrix captures a checkpoint using only the file paths explicitly reported by that completed stage.
3. Natrix runs bounded static QA against those same reported artifact paths.
4. The result and next action are recorded in the append-only `project_workflow_events` table.
5. The Office workflow view reflects the stage, QA result, blockers, remaining stages and final handover gate.

The event is triggered from the existing StateStore completion hook. Duplicate event rows are prevented by a unique key. Re-completing a retried stage re-runs QA against its current reported artifact result.

## Quality gate

- A static QA result of `failed` holds dependent approved project stages in Natrix's existing prerequisite dispatcher.
- The dependent task remains `pending`; it is not failed, deleted, reset or retried.
- After the artifact is corrected, rerun static QA from Completion & Handover. A passing result releases the dependent stage on the next normal Natrix dispatch cycle.
- `review_required` is disclosed and counted, but does not hard-block the queue because unsupported or non-code deliverables may need human review rather than a code fix.
- Tasks that are not linked to an approved project stage retain their original dependency behavior.

## Explicit approval boundaries

Automation performs only local artifact hashing and bounded static parsers / syntax checks. It does not execute project code.

The following still require explicit user approval:
- Runtime test execution and test profile creation
- Test baseline promotion
- Repair task creation
- Builds, installers and deployment
- Requirement acceptance and final handover

No automatic repair, retry, reassignment, task creation or deletion is performed by the workflow engine.

## Office integration

- GET `/team-memory/workflow`
- Memory Room → Autonomous Workflow
- Displays automatic checkpoint state, static QA outcome, next action, dependency holds and final handover readiness.
- The existing Live Execution, Completion & Handover, Change Review and Project Health tabs remain available.

## Safety / preservation

- Workflow attaches only to exact task IDs created by the existing explicit Project Planner approval action.
- Existing queue task IDs and statuses are not rewritten by the workflow.
- The task completion is committed before automation begins; any automation exception is logged and does not undo completion.
- No projects are retroactively registered.
- The live queue remains the original company.db; D: Second Brain remains the canonical memory and documentation location.

## Validation

- 4 focused workflow tests passed: automatic checkpoint + QA, failed QA requiring review, idempotent event capture, and StateStore completion integration.
- 4 Natrix dependency tests passed, including the new failed-QA hold and release-after-pass test.
- Full Clips Company suite: 266 passed.
- Python compilation passed for workflow, state, Natrix and Office server.
- All 7 inline Office JavaScript blocks passed Node syntax checks.
- Live `workflow_overview` returned successfully with 0 tracked projects; live queue remained at 20 tasks. No projects were created or retroactively attached during validation.
- Backup copies of every modified runtime/UI file were created before deployment.

