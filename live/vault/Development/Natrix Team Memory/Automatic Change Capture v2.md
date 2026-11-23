# Natrix Automatic Change Capture v2

**Date:** 2026-11-23  
**Status:** Implemented and verified locally.

## Purpose

Project Change Intelligence v1 required a manual checkpoint. v2 adds an automatic capture hook at the task-state layer so approved specialist project stages are checkpointed when their exact linked task transitions into the done state.

## Trigger and scope

- StateStore.update_task commits the specialist's final status and result first.
- Only a real status transition into done is eligible.
- The task must match an exact project_execution_stages.task_id in an approved tracked project.
- Tasks outside approved project stages do not trigger project checkpoints.
- Captures include only absolute artifact paths explicitly reported by linked stage tasks whose current queue status is done.
- Pending, processing, failed or missing project stages are excluded.
- After a stage completes, the checkpoint includes all completed stages in that project, allowing later checkpoints to compare earlier outputs with current content.
- Each linked task can create at most one automatic checkpoint. A partial unique index enforces this at the database layer; an event table records captured/failed attempts.

## Data model changes

project_change_captures now includes:
- trigger_task_id
- trigger_stage
- capture_source (automatic_stage_completion or manual)

New project_change_auto_events stores:
- triggering task ID (primary key)
- project and stage
- event state (started, captured, failed)
- capture ID or bounded error text
- attempt timestamp

The original append-only file snapshots and SHA-256 comparisons remain unchanged. Existing v1 databases are migrated additively with ALTER TABLE; no existing capture history is overwritten.

## Reliability and safety

- Capture occurs after the task result has been committed. A capture failure cannot turn a successful specialist task into a failed task.
- The task status, result, attempts, assignments and queue rows are not altered by the capture hook.
- Duplicate completion notifications are idempotent.
- Automatic capture does not run tests, builds, shell commands, repairs, retries or deployments.
- Only specialist-reported artifact paths under the two existing approved local roots are hashed, with the existing 20 MB file limit.
- Static dependency mapping remains advisory and incomplete.
- Manual checkpoints remain available in Memory Room.

## Office

Memory Room → COMPLETION & HANDOVER → PROJECT CHANGE INTELLIGENCE now describes automatic stage capture, labels captures as AUTOMATIC or MANUAL, and displays automatic completion events and capture errors.

The existing /team-memory/changes API includes each project's automatic completion event history.

## Verification

- 10 focused change-intelligence tests passed, including:
  - automatic checkpoint after an exact linked task transitions to done
  - duplicate capture prevention
  - only completed stage artifacts included
  - manual capture compatibility
  - hash comparison and dependency analysis
  - path confinement
- Full Clips Company suite: 246 tests passed.
- Python compile checks passed for state.py, project_change_intelligence.py, and the focused tests.
- All 3 non-empty Office inline JavaScript blocks passed Node syntax validation. Live Office health, QA, completion and change APIs returned HTTP 200.
- No production project was triggered or captured during tests.

## Canonical storage

Code remains in C:\Users\GideoNatrix\clips-company. The canonical design note is stored in the D: Second Brain under Development/Natrix Team Memory.
