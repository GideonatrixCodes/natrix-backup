# Natrix multi-agent workflow

Implemented locally on 2026-11-23. This is a deterministic first version, not an LLM-generated plan.

## When a team is created

The intent router only creates a team when a request names at least two supported capability domains and includes a combined-work signal (for example: "and", "then", "alongside", "end-to-end", or "from scratch"). Ordinary requests continue through the existing single-specialist route.

Supported team members:
- Edd: generic project research using Hermes `web_search`; returns actual source URLs and descriptions. If the tool returns no results, the task fails honestly.
- Ed: creative direction and artwork/design deliverables through the existing art bot.
- Dexter: software/game implementation through the existing build worker.
- Friday: configured defensive checks plus secret-pattern scanning of the completed Dexter project folder when one is supplied by the dependency result.

Eddy and Didi are not auto-added to general project teams. Their existing video-editing and publishing contracts have workflow-specific artifact gates; multi-agent planning must not bypass those gates or publish content automatically.

## Dependency order

1. Edd research runs first when requested.
2. Ed design waits for Edd when both are requested and receives Edd's real task result.
3. Dexter waits for requested research/design tasks and receives their results in its build brief.
4. Friday waits for Dexter when both are requested and scans the generated Development project folder in addition to the existing company/dashboard Python secret scan.

Independent first-stage tasks can be started together. The Natrix dispatcher only claims tasks whose `depends_on` IDs all completed successfully. Failed prerequisites fail downstream tasks rather than allowing a misleading partial build.

## Parent task and final result

Each team has one Natrix `orchestration` parent row and one child task per specialist. All rows share a `route_key`; child rows also include `parent_task_id`. Natrix closes the parent only after every child reaches a terminal state. The parent result contains each child's actual result, saved artifact path, status and error. The Office shows the active handoff chain and the Natrix TASK LOG displays the combined child results.

The planner does not invent progress percentages or results. A parent with any failed child is marked failed and retains the partial results for review.

## Dispatch and safety

The running `intent_watchdog_v2.py` is the local queue coordinator on this PC; there is no resident Natrix daemon process. It polls every 30 seconds, starts ready pending tasks one at a time per specialist, and invokes Natrix sync/recovery. Dashboard routing starts the first ready stage immediately. Exact task IDs prevent a dashboard request from accidentally dispatching an older unrelated queue item.

All task writes are the normal company queue operations. The Office reads task state only. No task is automatically retried by the planner beyond the existing Natrix recovery rules. No user data or live company tasks are changed by the isolated QA tests.

## Current limitations

- Planning is keyword/rule based. It does not yet ask an LLM to invent arbitrary subtasks or decide whether to add a specialist outside the explicit supported rules.
- Edd's generic research requires Hermes web-search availability.
- Dexter's build worker may take a long time; parent completion waits for the worker's actual terminal task state.
- Friday's targeted scan checks for common hard-coded credential patterns in supported source/config file types. It is not a complete application security audit or penetration test.
- Final aggregation is a structured combination of actual specialist outputs, not an LLM-written synthesis.


## Live end-to-end verification (2026-11-23)
- A controlled read-only security request was routed through the live intent router, claimed by Natrix, dispatched to Friday, completed, and saved to the task result. Friday's report: `D:/mysecondbrain_gideonatrix/mysecondbrain/Security/friday_report_20261123_084444.json`.
- Agent Security Guard integrity check passed (8,283 records; zero unchained); Defender and all three firewall profiles were enabled. No possible hard-coded secret patterns were found in the Python source scan. Targeted output-path scan count was 0.
- QA caught a negative-publishing wording edge case. The first test request was routed to Didi because the old matcher treated a negated `publish` keyword as positive. Didi's safety gate held it because no clip artifact existed; the scheduling result was dry-run and all publishing platforms remained locked. No post was published. This QA trace is retained in the task history.
- The intent router now uses whole-word/phrase matching and ignores nearby negated intent keywords. Regression tests cover both false-positive cases and positive publishing requests.
- Full test suite after the fix: 168 tests passed.
