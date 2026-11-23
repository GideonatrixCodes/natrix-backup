# Natrix Project Change Intelligence v1

**Date:** 2026-11-23  
**Status:** Implemented as the manual-checkpoint foundation. Automatic completion capture was added in v2; see Automatic Change Capture v2.md.

## Purpose

Track specialist-reported project files at explicit checkpoints, retain before/after SHA-256 evidence, infer limited dependencies between reported source files, and suggest which approved project-stage test profiles deserve review after changes.

## Storage

The feature adds two metadata tables to the existing local Clips Company database (C:\Users\GideoNatrix\clips-company\data\company.db):

- project_change_captures: append-only checkpoint records, with project, timestamp, artifact count and added/modified count.
- project_file_change_snapshots: append-only per-file observations with project/stage/task/specialist, exact path, current SHA-256, previous SHA-256, file state, size, change classification and timestamp.

No task table or existing queue row is modified.

## Evidence and scope

- Only absolute artifact paths explicitly reported in the exact task results already linked to an approved project stage are considered. Existing report-declared deliverables are resolved through the same bounded artifact-report parser used by static QA.
- Resolved paths must remain inside C:\Users\GideoNatrix or D:\mysecondbrain_gideonatrix.
- Hashing is bounded to 20 MB per file. Larger files are marked too_large; inaccessible/missing files are recorded without being opened outside the allowed roots.
- The user triggers each checkpoint from Memory Room → COMPLETION & HANDOVER → PROJECT CHANGE INTELLIGENCE.
- The first checkpoint establishes the initial hash baseline. Subsequent captures classify a reported file as unchanged or modified; newly observed paths are added.
- A changed hash proves only that file contents differ between two captures. It does not identify the editor or prove why the file changed.

## Dependency analysis

- Python imports are parsed with ast (source is never imported or executed).
- JavaScript relative import/require patterns are matched conservatively for .js, .mjs and .cjs.
- Dependency edges are emitted only when both the importing file and imported target are among the currently reported, in-scope artifact files.
- Python AST edges are labelled high confidence; JavaScript regex edges are medium confidence.
- This is incomplete static analysis. Dynamic imports, aliases, package resolution, generated code, runtime loading and dependencies not present in the reported artifact set may be missed.

## Test impact suggestions

- A stage with a newly added or modified reported artifact is flagged for review.
- If a changed artifact is imported by a reported artifact from another stage, that downstream stage is also flagged.
- A suggestion identifies whether an explicitly approved test profile is enabled for that stage.
- Suggestions are advisory only. Natrix does not infer test coverage, run tests, build projects, create repair tasks, retry specialists or mutate the queue.

## Office integration

- GET /team-memory/changes returns project checkpoint history, latest file states, dependency edges and suggested stage test reviews.
- POST /team-memory/changes/capture records a checkpoint for a specified tracked project.
- Memory Room loads change intelligence with the existing completion/QA data.
- The Completion & Handover panel shows checkpoint controls, latest file states, import relationships, test review suggestions and recent capture history.

## Verification

- 7 focused tests passed, covering first capture, unchanged capture, modified hash detection, path confinement, unknown-project rejection, Python AST dependency mapping and downstream-stage test suggestions.
- Full Clips Company test suite: 243 passed.
- Python compile checks passed for the new module and test module.
- All 3 non-empty inline Office JavaScript blocks passed node --check.
- Only temporary test fixtures were captured. No production project checkpoint was created.
- Live API and restart smoke checks are pending final deployment verification.

## Safety guarantees

No broad filesystem scan, no specialist-supplied shell commands, no file writes to project deliverables, no test execution, no automatic repair, no queue reset, no queue restore and no task reassignment.
