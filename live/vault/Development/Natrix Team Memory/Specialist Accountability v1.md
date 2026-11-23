# Specialist Accountability v1

Date: 2026-11-23

## Purpose

Provide an evidence-based, read-only accountability profile for every specialist with recorded task or archived project outcomes. This extends the existing Memory Room Specialist Performance tab; it does not create a separate ranking or assignment system.

## Data sources

- Live specialist task rows in `C:\Users\GideoNatrix\clips-company\data\company.db`.
- Archived specialist outcomes in the canonical Second Brain database: `team_memory.db` in this folder.
- Natrix orchestration and dispatch tasks are excluded from specialist task metrics.
- Live and archived records are deliberately reported separately. The same task may appear in both sources, so they are never added together into one success rate.

## Live metrics

Per specialist:
- Total live records, completed, failed, cancelled, queued/active and explicitly blocked.
- Measured success rate across done + failed outcomes; cancellations and active work are excluded.
- Retry-task count, additional recorded attempts and retry rate from the task attempt counter.
- Median completion time from valid created/updated timestamps on completed tasks.
- Completed tasks whose reported artifact/output path currently exists as a file.
- Per-task-kind outcome counts, success rate, artifact evidence and sample label.
- A small set of concrete recorded failure examples.

## Archived evidence

Archived project outcomes are displayed in a separate section per specialist:
- Done, failed and cancelled counts.
- Existing artifact paths verified at report time.
- Task-kind breakdown and failure examples.
- Archived outcomes do not inflate live task metrics.

## Evidence and confidence rules

- Fewer than 5 terminal outcomes: `insufficient_sample`.
- 5–9 terminal outcomes: `early_signal`.
- 10 or more terminal outcomes: `established_sample`.
- These labels describe sample volume only, not a quality grade or a guarantee.
- A success rate is omitted when there are no done/failed outcomes.
- A missing artifact path is not treated as proof of delivery.
- Median time is omitted when there are no valid completed-task timestamps.
- Explicit blocked counts use the recorded `blocked` status. Dependency wait/blocker impact is attributed only from declared `depends_on`, `dependency_task_ids`, `depends_on_task_id` or `dependency_task_id` references. Missing/invalid references are disclosed separately and never guessed.

## Office integration

- GET `/team-memory/accountability`.
- Memory Room → Specialist Accountability.
- The panel displays live metrics, archived evidence, task-type history, retry data, sample confidence, failure details, explicit dependency waits, blocking dependents and failed-prerequisite impact.
- Refresh reloads local records from the read-only report.

## Safety guarantees

- Both SQLite databases are opened in read-only mode.
- No schema changes or new tables.
- No task creation, deletion, reset, reassignment, retry, status change, test, build, repair or deployment.
- No automatic ranking, specialist policy update or memory promotion.
- Existing Specialist Performance and Team Learning Loop data remain intact.

## Validation

- 9 focused tests passed, including explicit dependency waits, blocker attribution and failed-prerequisite impact, alongside live outcome accounting, retries, sample thresholds, artifact verification, median duration, archive separation, internal-task exclusion, missing DB handling and read-only behavior.
- Full Clips Company test suite: 261 passed.
- All 7 inline Office JavaScript blocks passed `node --check`.
- Python compilation passed for the new module and Office server.
- Live endpoint `/team-memory/accountability` returned HTTP 200 after the Office restart; `/health`, `/team-memory/health` and `/command-centre` also returned HTTP 200.
- Live sample: 3 specialists, 12 terminal live specialist tasks, 2 archived outcomes. Edd had 10 terminal live tasks (established sample); Didi and Friday had 1 each (insufficient sample). Overall coverage remains `early` because the sample is not established for every specialist. No ranking is inferred.
- Live task queue preserved at 20 rows after restart (20 before deployment, 20 after).
