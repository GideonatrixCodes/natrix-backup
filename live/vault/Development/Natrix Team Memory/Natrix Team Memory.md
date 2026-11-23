# Natrix Team Memory

This is the Obsidian-facing knowledge view for Natrix. The canonical structured database is team_memory.db in this folder.

## Knowledge
- [[Decisions]]
- [[Lessons]]
- [[Project Archive]]
- [[Specialist Performance]]
- [[Team Learning Loop]]
- [[Project Intelligence]]
- [[Recurring Patterns]]
- [[Lesson Proposals]]
- [[Semantic Search]]
- [[Office Development]]

## Integration
- Hermes skills and desktop plugins remain in their existing D: vault folders and junctions.
- The live Clips Company task queue remains at C:\Users\GideoNatrix\clips-company\data\company.db; it is not moved or modified by this memory integration.
- Natrix retrieves decisions, approved lessons, similar project records and real specialist outcomes from the database before routing work.
- Obsidian notes are generated views; use Office → Memory Room or python -m core.team_memory to edit structured records.

Last synchronized: 2026-11-23T14:15:37+02:00


## Project Pilot Launch Integrity v1

See [[Project Pilot Launch Integrity v1]] for the launch preflight, dependency validation, advisory warnings and exact reviewed-plan signature gate.


## Project Pilot Lifecycle Verification & Read-Only Hardening v1
- Added isolated end-to-end pilot lifecycle simulation: EDD/Dexter task completion, automatic checkpoints and static QA, approved local test profile, regression fail/restore, dependency change review, explicit stage/criterion/overall handover approvals, project health and integration reliability.
- New `core/db_readonly.py`; project execution/completion/workflow/QA/test-history/change-intelligence/change-review dashboard reads now use SQLite `mode=ro`. Missing tables return empty/uninitialised state rather than being created by a GET.
- Completion artifact evidence resolves and confines paths to approved local roots before opening/hashing; outside-root and symlink-escaped paths are not read.
- Integration reliability now checks completion-review, automatic change-event and file-snapshot tables too.
- Full suite: 290 passed. The full lifecycle test uses only TemporaryDirectory and does not touch live queue, Hermes or Second Brain data.
- No real project launched; live queue remains protected pending explicit user approval.
- Full record: [[Project Pilot Lifecycle Verification & Read-Only Hardening v1]].
