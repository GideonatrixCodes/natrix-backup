# Natrix Change Review Intelligence v3

## Purpose
Change Review Intelligence turns captured file-change evidence into a human-reviewed inbox. It groups recommendations by approved project and stage, explains whether the trigger is a direct changed artifact or a static dependency hint, and shows the specialist task and exact artifact path that support the recommendation.

## Implementation
- Module: `core/project_change_review.py`
- Database table: `project_change_reviews`
- Office GET endpoint: `/team-memory/change-review`
- Office POST endpoint: `/team-memory/change-review/decision`
- Memory Room tab: `CHANGE REVIEW`

## Review decisions
Each recommendation can be:
- `approved` — user approves the recommendation to consider the stage's test coverage.
- `dismissed` — user dismisses the recommendation.
- `reviewed` — user records that the recommendation was reviewed without approving it.

Every decision is appended as a new row. The newest decision is displayed as the current state; prior decisions remain in history. Optional notes are limited to 2,000 characters.

## Evidence and confidence
- Only latest captured snapshots of explicitly reported project artifacts are considered.
- Direct changed files are high-confidence evidence for the source stage.
- Downstream impact based on static dependency edges is medium confidence.
- Python dependency links use AST import analysis; JavaScript uses relative import pattern matching. These are incomplete static hints, not runtime guarantees.
- Test-profile status is displayed, but a review recommendation never executes a test.

## Safety
- No tests, builds, repairs, retries, deployments, or shell commands are started by this feature.
- No task status, queue record, project file, checkpoint, or regression baseline is modified.
- Review decisions are append-only.
- Recommendations disappear from the active inbox if their evidence is no longer part of the current captured change set; historical decision rows remain stored.

## Validation
- 3 focused tests cover downstream dependency review, append-only decisions, and rejection of invalid or stale recommendations.
- Office inline JavaScript syntax checked with Node.
- Focused review tests: 3 passed.
- Full Clips Company suite: 249 passed.
- Python compilation passed for the new module and Office server.
- All 7 Office inline JavaScript blocks passed Node syntax checks.
- Live Office `/health`, `/team-memory/change-review`, and `/command-centre` endpoints responded successfully after restart.
- Live database remains at 20 task rows, 0 tracked projects, and 0 human review records. The new review table exists and is ready; real-project behavior awaits the next approved project.
