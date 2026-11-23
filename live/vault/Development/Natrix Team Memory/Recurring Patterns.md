# Natrix — Recurring Failure Patterns

Advisory only. A pattern requires matching failures from at least two distinct archived projects.

## Approved / Automatic / Because / Child
- Distinct projects: 4
- Specialists: dexter, ed
- Task IDs: 7784, 7787, 7794, 7796
- ed / CONTEXT: Project: Mini Portfolio Test — a personal portfolio website for GideoNatrix (GTA 6 / reacti: dispatch rc=1 (child crashed/timed out); automatic retry withheld because repeat-safety was not explicitly approved. Human review required: inspect partial side effects and worker logs.
- ed / [ASYNC DELEGATION BATCH COMPLETE — deleg_5d2e3d73] A background fan-out unit you dispatched earlier : dispatch rc=1 (child crashed/timed out); automatic retry withheld because repeat-safety was not explicitly approved. Human review required: inspect partial side effects and worker logs.
- ed / [ASYNC DELEGATION BATCH COMPLETE — deleg_1f403812] A background fan-out unit you dispatched earlier : dispatch rc=1 (child crashed/timed out); automatic retry withheld because repeat-safety was not explicitly approved. Human review required: inspect partial side effects and worker logs.
- dexter / Build me a simple homepage for a beatstore with cyberpunk neon: dependency failed: required task 7797 (ed/art_job) ended failed: dispatch rc=1 (child crashed/timed out); automatic retry withheld because repeat-safety was not explicitly approved. Human review required: inspect partial side effects and worker logs.

