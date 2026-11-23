# Hermes Sessions as Natrix Control Gateway

Updated: 2026-11-23

## Goal
Hermes Agent GUI Sessions are the user's primary conversational entry point. Natrix Office remains the orchestration and visibility layer. A local Hermes session must not silently bypass Natrix's project planning, specialist selection, project pilot checks, or execution tracking for clear build requests.

## Implemented bridge
- Natrix Office server: `C:\Users\GideoNatrix\jarvis-network\server.py`
- Hermes watchdog: `C:\Users\GideoNatrix\clips-company\scripts\intent_watchdog_v2.py`
- Loopback endpoint: `POST http://127.0.0.1:8768/hermes-session-intake`
- Endpoint accepts `message`, `session_id`, and `message_key` (the Hermes message timestamp).
- Clear creation requests are sent through the same `_conversational_build_project` handler used by Office chat.
- This reuses Natrix's project plan preview, readiness checks, specialist team routing, project execution tracking, and first-stage dispatch.
- It does not create a second chat reply or a second Hermes session.
- Non-build messages return `handled:false` and continue through the existing Hermes intent router.
- Office chat continues to use its existing route.

## Duplicate protection
- Hermes message timestamps are included in the project queue key. Repeated watchdog polls of the same message resolve to the same project rather than enqueueing duplicate work.
- The watchdog records `last_message_timestamp` in `data\dispatch_state.json` and skips already-processed messages.
- Before enabling the updated watchdog, the currently active classic-car request timestamp was seeded as already processed. This prevents the completed website request from being re-queued as a second build.

## Validation performed
- Python compilation passed for the updated Office server and watchdog.
- Four focused Conversational Build tests passed.
- Loopback intake smoke test for a normal non-build message returned `{"ok":true,"handled":false,"ignored":true}`.
- Office health returned `ok`.
- Classic-car preview returned HTTP 200 after the Office restart.
- Natrix DB remained unchanged during integration validation: 20 tasks, 0 project executions, 0 project stages.
- Existing website files were not modified.

## Backups
- `jarvis-network\server.py.pre_hermes_session_orchestration_20261123.bak`
- `clips-company\scripts\intent_watchdog_v2.py.pre_hermes_session_orchestration_20261123.bak`

## Operational notes
- Office server and watchdog were restarted to load the updated code.
- The current old Hermes website request was intentionally not replayed.
- Future clear build requests typed in a local Hermes Agent Session should create a tracked Natrix specialist project. Validate the next genuine request end-to-end before treating all edge cases as proven.

## Follow-up reliability fix — 2026-11-23
- Root cause: `intent_router.get_latest_user_message()` selected the latest active `role='user'` message across every Hermes session. Hermes stores delegated child prompts and async delegation completion notices as user-role messages, so the watchdog incorrectly routed internal worker traffic as new owner requests.
- Fixed the query to accept only `local-%` owner chat sessions and exclude async delegation completion/failure notices and `@url:` context wrappers. Internal child sessions such as timestamp-named worker sessions and `api_*` sessions are no longer eligible for watchdog intake.
- Verified the helper now selects the latest real local chat message ("doesnt open", timestamp 1795444472.472965), not the async batch completion notice or delegated developer prompt.
- Archived the false duplicate project execution rooted at task 7789 with status `superseded_duplicate`; its task rows and history were retained. `execution_overview` now excludes that archived duplicate from the active project list.
- The real Mini Portfolio Test project is `npx-mini-portfolio-test-20261123`, linked to specialist tasks 7780 (Designer), 7781 (Developer), and 7782 (QA).
- Added `C:\Users\GideoNatrix\mini-portfolio-test\qa-report.json` and attached it as the QA task's explicit artifact. QA static validation passed (JSON parse); the report clearly distinguishes the developer-reported browser verification at 390/768/1440 px from checks independently run by QA.
- Verified project execution overview reports 3/3 stages completed (100%) and QA stage passed. The duplicate execution remains preserved in the DB but is hidden from the active execution overview.
- Restarted only the Natrix Office server and intent watchdog. Office health returned `ok`; watchdog restarted and skipped the already-processed latest owner message without rerouting it.
- Backups: `intent_router.py.pre_internal_message_filter_20261123.bak`, `intent_watchdog_v2.py.pre_internal_message_filter_20261123.bak`, `project_execution.py.pre_duplicate_archive_20261123.bak`, and `server.py.pre_internal_message_filter_20261123.bak`.
