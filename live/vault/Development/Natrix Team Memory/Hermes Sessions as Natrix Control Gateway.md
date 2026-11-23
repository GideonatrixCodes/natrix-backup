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


## Beatstore intake acknowledgement repair (2026-11-23)
- Root cause confirmed from the exact Hermes message: "Build me a simple homepage for a beatstore with cyberpunk neon." The conversational build detector accepted action words such as build/create but its target list omitted homepage/beatstore/storefront/landing-page terms. The request fell through to the legacy router, which returned a direct Natrix response with no queued task; the watchdog advanced `last_message_timestamp` merely because no error was present.
- `jarvis-network/server.py`: expanded build targets to include homepage, home page, landing page, online store, e-commerce, beatstore, storefront, shop page, webpage and site. Added `_hermes_intake_confirmed`; the bridge only reports `accepted: true` when the router queued or deduplicated an orchestrated task AND `register_approved_project` confirms `tracked: true` with a project ID. Unconfirmed intake returns HTTP 503.
- `clips-company/scripts/intent_watchdog_v2.py`: added `hermes_intake_accepted`; handled build messages are acknowledged only on explicit positive bridge acceptance. Transport failures and untracked/rejected responses are not acknowledged and are retried; no legacy fallback is used for a handled build. Ordinary non-build chat retains the prior specialist-routing behavior.
- Regression tests added to `clips-company/tests/test_conversational_build.py`: beatstore homepage detection; tracked-project requirement; duplicate tracking recovery; explicit watchdog acknowledgement and rejected/unavailable response behavior. Focused suite: 8/8 passed; all three changed Python files compile.
- Recovered the exact already-processed Hermes message by replaying it with its original session ID and timestamp, preserving the deterministic idempotency key. Bridge returned `accepted: true`, `queued: true`, tracked project `npx-7a0d4b9153df7ec13f607f05e0db5c36ec8d017877ee0041472f11919b33cf23`, root task 7796, Designer task 7797, Developer task 7798. The live execution API showed exactly one Beatstore project (2 stages). Designer was processing and Developer was correctly dependency-blocked pending Designer. Historical specialist reliability cautions were surfaced by preflight (recent task failure history); no completion is claimed.
- Replayed the same message through the actual watchdog after temporarily rewinding only its dispatch cursor. It received the duplicate/tracked acknowledgement and logged `acknowledged ... queued=False duplicate=True`; this verified the watchdog retry path without creating a second project. The cursor was advanced to the original message timestamp.
- Services restarted: Natrix Office server and intent watchdog only. Hermes Agent and the generated homepage were not modified. Backups: `server.py.pre_20261123_beatstore_intake_fix.bak`, `intent_watchdog_v2.py.pre_20261123_beatstore_intake_fix.bak`, `test_conversational_build.py.pre_20261123_beatstore_intake_fix.bak`, plus `intent_watchdog_v2.py.pre_ack_unit_test_20261123.bak` and `test_conversational_build.py.pre_ack_unit_test_20261123.bak`.


### Follow-up correction after specialist dispatch (2026-11-23)
- A later live reconciliation showed that the Beatstore's Designer task 7797 failed during specialist execution, not intake: the Natrix dispatch record captured `gateway_chat failed after 3 attempts: HTTP Error 400: Bad Request`. Developer task 7798 was then failed by its explicit dependency on Designer. Root orchestration task 7796 was also marked stale by Natrix recovery. Therefore the Beatstore is correctly tracked but is NOT complete, and no successful specialist deliverable is claimed.
- This is a separate downstream specialist gateway/runtime issue from the repaired Hermes intake. No automatic retry was performed because the task recovery policy explicitly withheld retries without repeat-safety approval. Existing task and failure evidence were preserved for diagnosis.
- Full Clips Company test suite after the intake fix: 298 tests passed. Natrix Office health remained `ok`; watchdog log confirmed the duplicate replay was acknowledged and the dispatch cursor stayed on the original timestamp.
