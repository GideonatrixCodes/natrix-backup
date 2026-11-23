# Natrix Conversational Build Mode

**Status:** First implementation installed locally  
**Date:** 2026-11-23

## Goal
Allow a clear natural-language creation request in the existing Natrix chat to launch a tracked local project without requiring the user to open Project Planner or manually coordinate specialists.

## Implemented
- Added conservative build-intent recognition to the existing Office chat handler.
- Clear creation requests for websites, web apps, software, games, dashboards, APIs, automations, scripts, tools, platforms and prototypes enter Conversational Build Mode.
- Questions such as "How do I create a website?" remain normal chat and do not queue a build.
- Builds receive a structured project contract with deliverables and acceptance criteria.
- The existing project planner and launch-readiness checks are reused before any queue write.
- The existing team router plans a dependency-aware creative-to-development sequence (Ed -> Dexter for the acceptance example).
- A stable session/request hash provides queue idempotency.
- The existing project tracking record is created and only dependency-free first-stage work is dispatched. Natrix releases later stages using the existing workflow.
- Dexter's real build prompt now explicitly requires actual project files in its dedicated local Development folder, not only a plan/report.
- The chat UI reports project name, team, task ID and local-only/approval boundary.
- Existing non-build chat routing remains unchanged.

## Acceptance check
Input: "Create for me a 3D website that shows beautiful old school cars"

Dry-run result:
- Intent detection: pass
- Specialist route: Ed -> Dexter
- Multi-agent plan: pass
- Project readiness: pass (advisory forecast status: watch; no blockers)
- No task was queued by the dry-run.

## Validation
- Python compilation passed for Office server, Dexter and intent router.
- Existing unittest suite: 290 tests passed.
- New Conversational Build Mode tests: 4 passed.
- Live Office health endpoint returned ok.
- Updated chat UI was served by the local Office.
- Live task count remained 20; project pilot specs remained 0. No real user project was launched during implementation.

## Files changed
- C:\Users\GideoNatrix\jarvis-network\server.py
- C:\Users\GideoNatrix\jarvis-network\app.html
- C:\Users\GideoNatrix\clips-company\scripts\intent_router.py
- C:\Users\GideoNatrix\clips-company\bots\dexter.py
- C:\Users\GideoNatrix\clips-company\tests\test_conversational_build.py

Backup:
- C:\Users\GideoNatrix\jarvis-network\server.py.pre_conversational_build_20261123_144338.bak

## Boundaries / next work
- Local project creation is covered by the user's conversational build request.
- External publishing, paid services, purchases, destructive operations and production changes remain approval-gated.
- Next: run an actual user-requested local build from chat, verify artifact paths and preview delivery, then add live project progress updates and artifact/preview links in the same conversation.
