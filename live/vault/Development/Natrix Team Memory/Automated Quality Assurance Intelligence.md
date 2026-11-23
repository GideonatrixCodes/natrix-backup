# Natrix Automated Quality Assurance Intelligence v1

Built 2026-11-23. This extends Project Completion Intelligence with bounded static validation and an explicit, controlled repair handoff.

## What QA does

Memory Room → COMPLETION & HANDOVER exposes RUN STATIC QA for each tracked specialist stage. The runner reads the exact result JSON and inspects only absolute artifact paths explicitly reported by that task. It also extracts file paths only from an explicit Files created/changed, Deliverables, or Output files section in the specialist's saved report. It does not search the disk for possible outputs. Extracted paths are resolved and confined to the configured local roots before they are opened.

Configured local inspection roots:
- C:\Users\GideoNatrix
- D:\mysecondbrain_gideonatrix

Resolved paths outside these roots are not opened. Files are limited to 20 MB; text/source parsing is limited to 5 MB. Node syntax checking is limited to 8 seconds.

Supported static checks:
- Python: AST syntax parse; source is never imported or executed.
- JavaScript: Node --check syntax validation only; no source execution.
- JSON, .uproject, .uplugin: JSON parse.
- HTML: Python HTML parser.
- ZIP: CRC integrity check.
- CSS: basic brace-balance check only.
- PNG/JPEG/WebP: file-signature check.
- Markdown/text/log: non-empty/encoding check and unfinished-marker warnings; semantic review remains human.
- Other formats: explicitly marked for human review.

Statuses:
- passed: supported static validators ran and reported no failures or review-only checks.
- failed: a deterministic static check found a concrete failure.
- review_required: unsupported format, no artifact, unavailable validator, or evidence that cannot be safely evaluated automatically.

A pass is not a guarantee that a program runs, tests pass, the app builds, or the original requirements are satisfied. This first version does not execute project test suites, package scripts, build scripts, installers, shell commands, specialist-generated commands, or application code.

## Repair handoff

A failed Dexter dev_job in real build mode can expose SEND REPAIR TO DEXTER. The user must confirm before a new task is created. The repair task:
- clones the original Dexter build context;
- includes exact static-check failures and paths;
- asks Dexter to fix only those issues and report changed paths;
- is a new task, not a retry or overwrite of the original;
- is not marked repeat-safe and is not automatically retried.

Automatic repair task creation is deliberately restricted to Dexter build-mode tasks. Other specialists' failures remain visible as evidence for manual handoff. No automatic repairs occur just because QA detects an issue.

## Local implementation

- Module: C:\Users\GideoNatrix\clips-company\core\project_qa.py
- GET /team-memory/qa
- POST /team-memory/qa/run
- POST /team-memory/qa/repair
- Separate metadata table: project_qa_runs in local company.db
- Office: Memory Room → COMPLETION & HANDOVER → each specialist stage → RUN STATIC QA

QA runs only write to the separate QA metadata table. They do not mutate existing task rows. A repair task is the only queue mutation in this feature and requires a deliberate user confirmation.

## Verification

Eight focused tests cover Python syntax success/failure, explicit report-declared source path inspection, manual-review-only output, queue immutability, explicit Dexter repair creation, repair suppression for review-only results, and QA history. Full Clips Company suite: 220 tests passed. Python compilation passed. All 7 inline Office JavaScript blocks passed Node syntax checks.
