# Tracking a dispatched project in Natrix Office

Use when the user asks for a build with named specialists (Designer / Developer / QA ...) and wants the project, assignments, stages, progress and completion visible in Natrix Office.

Office tables: `project_executions` (one row per approved project), `project_execution_stages` (one row per specialist stage, joined to `tasks`), `project_pilot_specs` (name / objective / deliverables / acceptance criteria). Read-only surfaces on the hub: `127.0.0.1:8768/team-memory/{workflow,execution,completion,qa}`.

## 1. Check for an existing workstream first

```sql
SELECT id,bot,kind,status,created_at,substr(error,1,160)
FROM tasks WHERE payload LIKE '%<distinctive phrase>%' ORDER BY id DESC;
```

Chat briefs are auto-routed, and a previous routing can be live, stale, or already have partial output on disk. List the target folder as well before creating anything.

A routed workstream can be dead while it still looks alive: a stage task claimed `processing` by a crashed dispatch never finishes, its dependent stages stay `pending` forever, and the parent `orchestration` row goes `failed` with a stale-worker error. Read the last `task_events` row per candidate task (plus `tasks.error`) before adopting it — only adopt a workstream that has a real deliverable on disk or a terminal status.

## 2. Create the stage tasks, then claim them

```python
import sys; sys.path.insert(0, r"C:/Users/GideoNatrix/clips-company")
from core.state import StateStore
store = StateStore(r"C:/Users/GideoNatrix/clips-company/data/company.db")  # ABSOLUTE path
tid = store.add_task("natrix", "design_job",
                     {"name": ..., "role": "Designer", "objective": ..., "artifacts": [...]})
store.claim_task(tid, "natrix")   # -> processing; no other dispatcher can take it
```

- There is no dependency column: rewrite the payload JSON after insert —
  `UPDATE tasks SET payload=json_set(payload,'$.depends_on',?) WHERE id=?` with the previous stage's task id.
- Claim each stage task right after creating it. A `pending` stage task is visible to every dispatcher polling `take_task`.
- Put the specialist label in the payload (`role`: Designer / Developer / QA) and in the stage `role` column. Attribute a stage to a crew bot only when that bot actually ran it — specialist accountability reads these rows per bot.

## 3. Register the project

`core.project_execution.register_approved_project(db, brief=, queue_key=, result=, preview=, pilot_spec=)` cannot represent several stages executed by ONE bot: it keys stages by bot name (`{bot: task_id}`) and requires that map's size to equal the stage count. For a single-executor project, insert the rows directly:

```sql
INSERT INTO project_executions(project_id,brief,root_task_id,queue_key,approved_at,
  plan_json,forecast_json,status,created_at,updated_at)
VALUES(?,?,?,?,?,?,?,'in_progress',?,?);

INSERT INTO project_pilot_specs(project_id,project_name,objective,
  deliverables_json,acceptance_criteria_json,created_at) VALUES(?,?,?,?,?,?);

INSERT INTO project_execution_stages(project_id,stage,bot,task_id,role,
  depends_on_json,forecast_json) VALUES(?,?,?,?,?,?,?);
```

- `project_id` is the primary key; `queue_key` is UNIQUE — reuse one stable key per project so re-registering is idempotent.
- `project_execution_stages` PK is `(project_id, stage)` and `(project_id, task_id)` is UNIQUE; `depends_on_json` carries TASK IDS, not role names.
- Mirror `register_approved_project`'s column shapes so the read-only overview renders identically.

## 4. Complete each stage

`store.complete_task(tid, result={...})`. A transition to `done` on a task linked in `project_execution_stages` fires the automatic artifact checkpoint + bounded static QA hook; a hook failure never changes task status.

`result` must carry ABSOLUTE artifact paths under the QA roots (`C:\Users\GideoNatrix`, `D:\mysecondbrain_gideonatrix`), and only under keys the collector reads: `files` (list of strings) or a string in `artifact_path` / `output_path` / `saved` / `path` / `report`. A list under `artifacts` / `deliverables` is silently ignored — QA then reports `no_reported_artifact` and the checkpoint raises "No allowed, explicitly reported artifact paths exist for this project". Relative paths are recorded as `relative_path_not_verified` and never hashed.

The hook runs once per task (a partial unique index on `trigger_task_id`). If you repair the `result` AFTER it already fired, re-run both by hand:

```python
from core.project_qa import run_static_qa
from core.project_change_intelligence import capture_project_changes
run_static_qa(DB, project_id, stage)                       # upserts project_qa_runs(project_id, stage)
capture_project_changes(DB, project_id, trigger_task_id=tid, source="manual")
```

A markdown deliverable legitimately returns `review_required` (`text_manual_review`, plus `placeholder_marker` when the prose contains the word "placeholder") — a review note, not a failure; do not chase it to `passed`.

## 5. Verify, then report

```bash
curl -s http://127.0.0.1:8768/team-memory/workflow   # projects[].stages[] with status / qa / next_action + totals
curl -s http://127.0.0.1:8768/team-memory/execution
```

In-process fallback: `from core.project_workflow import workflow_overview; workflow_overview(DB)`.
