# Natrix Project Completion Intelligence v1

Built 2026-11-23. This layer extends Project Execution Intelligence without changing the task dispatcher or existing specialist workflows.

## Purpose

Distinguish reported task completion from deliverable evidence and human-approved project completion. A specialist's done status is not, by itself, proof that the requested work was delivered correctly.

## Evidence checks

For each approved project stage, Natrix reads the exact task result already stored in the live company database and collects only explicitly reported artifact paths (artifact_path, output_path, saved, path, report, and supported files entries).

For each absolute path it checks:
- whether the path exists;
- whether it is a file rather than merely a directory;
- whether the file is non-empty;
- its byte size;
- SHA-256 integrity hash for files up to 20 MB (larger files are existence/size checked without hashing).

Relative paths are not treated as verified. Natrix never guesses a deliverable path or scans arbitrary folders for a file that might look relevant.

## Requirement review and handover

Each specialist stage becomes a reviewable requirement using its approved stage objective/role. A separate overall requirement represents the original project brief and final handover.

The Memory Room → COMPLETION & HANDOVER tab separates:
- reported task completion percentage;
- verified completion percentage (requirements explicitly approved by the user);
- artifact evidence readiness;
- outstanding or rejected requirements;
- final handover status.

A requirement can be approved only when its task is done and at least one reported artifact file currently exists and is non-empty. The overall brief/handover requirement can be approved only when every stage has this evidence. Final handover is approved only after every stage requirement and the overall requirement receive explicit human approval.

Human approval means the user has inspected the deliverable and judged it to meet the requirement. The automated checks do not claim semantic correctness, functional quality, test coverage or requirement satisfaction from file existence alone. Review notes are retained locally. If evidence disappears after approval, the UI flags the review for renewed attention.

## Local integration

- Module: C:\Users\GideoNatrix\clips-company\core\project_completion.py
- API read: GET /team-memory/completion
- API review: POST /team-memory/completion/review
- Review metadata table: project_completion_reviews in the existing local company.db
- Office: Memory Room → COMPLETION & HANDOVER
- The D: Second Brain remains the canonical documentation/memory location.

## Safety boundaries

- Read-only access to task rows, payloads, statuses and results.
- Review decisions are stored in a separate metadata table; they do not modify task records.
- No queue creation, deletion, reset, retry, reassignment, status change or task restoration.
- No automatic execution of test commands from specialist output.
- No cloud service or paid API.
- An existing task reset can make a tracked stage appear missing; Natrix reports missing evidence instead of restoring old tasks.

## Tests

Five focused tests cover artifact presence vs human approval, explicit end-to-end handover approval, missing artifact refusal, rejected reviews, and proof that task rows remain unchanged. The full Clips Company suite passed with 212 tests.
