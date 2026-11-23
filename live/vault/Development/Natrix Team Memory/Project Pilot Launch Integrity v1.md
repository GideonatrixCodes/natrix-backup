# Project Pilot Launch Integrity v1

Date: 2026-11-23

## Purpose

Add a deterministic preflight and review-integrity gate between Project Pilot Launcher preview and explicit queue approval. The goal is to ensure that the team, dependency graph, project contract and advisory risk context are the same information the user actually reviewed.

## New module

`core/project_pilot_readiness.py`

### Structural blockers

- Requires the existing multi-agent project route.
- Requires a project name, at least one deliverable and at least one acceptance criterion.
- Requires at least two stages.
- Limits the current queue mapping to supported team specialists: EDD, ED, Dexter and Friday.
- Rejects duplicate specialist assignments because the current queue/registration model supports one stage per specialist.
- Requires unique sequential stage numbers.
- Requires each stage to have a role and a specialist objective.
- Rejects unknown, duplicate, self-referential and forward dependencies. Dependencies must point to specialists queued in an earlier stage.
- Respects the existing planner's can_queue decision.

### Advisory warnings

- Missing three-sample specialist timing history is a warning, not a fabricated estimate or a hard block.
- Specialists without completed/failed historical outcomes are identified as low-evidence.
- Existing forecast bottleneck signals are surfaced for review.
- A plan with warnings can still be approved after the user reviews them; a plan with structural blockers cannot be queued.

## Exact reviewed-plan integrity

A SHA-256 review signature covers:
- Full enriched project brief and structured pilot contract.
- Route type and ordered specialist stages, including role, objective and dependencies.
- Forecast and queue-pressure evidence.
- Retrieved memories, similar archived projects, retrieval metadata and repeated risk patterns.
- Planner notes and queueability decision.

The Office preview returns this signature. The explicit queue action submits it. Before creating any tasks, the server regenerates the preview, re-runs preflight, recomputes the signature and compares the current live router's specialist sequence with the reviewed stage sequence. If the plan, forecast, memory/risk context or project contract changed, queueing is rejected and the user must generate and review a fresh preview.

Legacy requests without a pilot contract retain the existing routing behavior.

## Office UI

Project Planner now displays a LAUNCH INTEGRITY PREFLIGHT section with:
- Overall READY, WATCH or BLOCKED state.
- Passed checks.
- Blocking structural issues.
- Advisory warnings and their reasons.
- Explanation that warnings do not override the explicit approval step.

The Confirm & Queue action is disabled when the preflight blocks or a review signature is absent.

## Specialist brief readability

Corrected the enriched pilot brief so project name, deliverables and acceptance criteria are separated by actual line breaks rather than literal backslash-n text. Specialists receive a readable structured contract.

## Safety

- Preview remains read-only.
- Queueing still requires the explicit user confirmation.
- A stale or mismatched plan is rejected before the router can create tasks.
- No existing tasks were reset, deleted, restored, reassigned or modified.
- No active project or pilot was created during validation.
- No Second Brain memory was silently edited or promoted.
- Forecast/history warnings never invent durations or block otherwise valid plans.

## Validation

- New launch integrity unit tests: 9 passed.
- Project Pilot API tests: 5 passed.
- Full Clips Company suite: **287 passed**.
- Python compilation passed for the new module and Office server.
- All 3 inline Office JavaScript blocks passed Node syntax checks.
- Live Office HTTP 200: /health, /app.html, /team-memory/execution, /team-memory/completion, /team-memory/workflow, /team-memory/reliability and /command-centre.
- Live synthetic preview returned a 3-stage EDD → ED → Dexter plan, readiness WATCH, queueable true, stable review signature and 3 advisory history/forecast cautions.
- Live stale-signature queue attempt returned HTTP 400 with a clear re-preview message.
- Live company DB remained at 20 tasks and 0 projects before and after the stale-signature attempt.
- No real pilot was queued.

## Files

- `C:\Users\GideoNatrix\clips-company\core\project_pilot_readiness.py`
- `C:\Users\GideoNatrix\clips-company\tests\test_project_pilot_readiness.py`
- `C:\Users\GideoNatrix\jarvis-network\server.py`
- `C:\Users\GideoNatrix\jarvis-network\app.html`

