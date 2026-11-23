# Natrix — Team Decisions

### Honest task reporting
Do not invent progress percentages, specialist results, or completion states

- Project: Clips Company
- Confidence: verified
- Source: project-doc:MULTI_AGENT_WORKFLOW.md
- Tags: verification, progress, results
- Record ID: 9

### Multi-agent dependency order
Team dependencies are explicit: research precedes design, development consumes requested research and design, and security runs after development

- Project: Clips Company
- Confidence: verified
- Source: project-doc:MULTI_AGENT_WORKFLOW.md
- Tags: natrix, dependencies, workflow
- Record ID: 8

### NTFS junction safety
Check samefile before moving files across the engine downloads junction and vault

- Project: Clips Company
- Confidence: verified
- Source: project-doc:AGENTS.md
- Tags: windows, junction, files
- Record ID: 5

### Canonical output location
Edited clips must be saved to the configured Clips vault directory

- Project: Clips Company
- Confidence: verified
- Source: project-doc:AGENTS.md
- Tags: clips, artifacts
- Record ID: 4

### Publishing safety gate
Keep social publishing in dry-run until platform credentials are explicitly configured

- Project: Clips Company
- Confidence: verified
- Source: project-doc:AGENTS.md
- Tags: publishing, dry-run
- Record ID: 3

### Artifact completion gate
A task is only done when a real artifact exists and its path is recorded

- Project: Clips Company
- Confidence: verified
- Source: project-doc:AGENTS.md
- Tags: artifacts, verification
- Record ID: 2

### Task state semantics
Queued is not completed

- Project: Clips Company
- Confidence: verified
- Source: project-doc:AGENTS.md
- Tags: queue, status
- Record ID: 1
