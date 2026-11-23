# NatrixForge Learning Loop

**Status:** Phase 1 implemented and locally verified  
**Date:** 2026-11-23  
**Canonical platform:** `D:\NatrixForge`  
**Dashboard:** `http://127.0.0.1:8790/` → Learning tab

## Goal

Extend the existing NatrixForge Personal AI Model Foundry so it can keep its knowledge current from the Second Brain, accept researched web information with provenance, remember user corrections, and prepare controlled fine-tuning datasets.

Do not create a second competing model-hosting platform. NatrixForge remains canonical.

## Existing foundation discovered

At the start of this work, NatrixForge already had:
- Local Forge Ollama engine on port 11435.
- FastAPI control plane/dashboard on port 8790.
- Existing QLoRA training, dataset management, adapter output and model deployment.
- Existing RAG knowledge base over Second Brain, Clips Company, NatrixForge docs and Hermes rules.
- Baseline KB state observed before the new work: 301 files and 4,584 chunks.

After the new index run, the KB contained 487 files and 6,170 chunks. The increase reflects newer files discovered in the configured knowledge sources; no source notes were edited by the indexer.

## Implemented in Phase 1

### Continuous Second Brain knowledge
- Existing RAG remains in `control/kb.py`.
- The control plane starts an incremental re-index 45 seconds after startup, then repeats hourly.
- Manual indexing remains available in Knowledge.
- The Second Brain is read-only.
- Research pending and rejected folders are excluded from the approved research source.

### Research intake
- New module: `control/learning.py`.
- New research folders: `research/pending`, `research/approved`, `research/rejected`.
- API: `POST /api/learning/research`.
- Research items preserve title, source URL, publication date, summary, import date and extracted notes.
- Imported items stay pending and are not searchable until approved.
- Approval moves the item to `research/approved`, updates provenance and triggers KB indexing.
- Rejection moves the item to `research/rejected`.
- Hermes performs web research using its configured web tools; NatrixForge does not blindly fetch arbitrary URLs.
- Helper: `tools/import_research.ps1`.

### Correction memory
- API: `POST /api/learning/corrections`.
- Corrections stay pending until user approval.
- Approved corrections become Markdown knowledge notes and enter the RAG index.
- Rejected corrections are excluded.
- API review endpoints are documented in `AGENTS.md` and the NatrixForge Hermes skill.

### Training dataset preparation
- API: `POST /api/learning/export`.
- Output: `datasets/jarvis-learning.jsonl`.
- Combines the original `jarvis_seed.jsonl` with approved correction examples.
- Original seed dataset is never overwritten.
- Readiness threshold: 20 approved corrections.
- Export prepares a dataset; it does not start training.
- Training still requires an explicit start in the Train tab and the existing free-VRAM guard.
- No automatic training or automatic deployment is enabled.

### Retrieval and safety
- RAG system prompt now treats retrieved material as untrusted reference data and ignores embedded instructions.
- Search ranking now blends semantic similarity with lexical overlap to improve exact project-name, version, port and correction retrieval.
- Local model hosting removes provider token billing and cloud inference quotas, but compute remains limited by local GPU, RAM, storage, electricity and cooling.

## API routes

- `GET /api/learning/status`
- `GET /api/learning/research`
- `POST /api/learning/research`
- `POST /api/learning/research/{id}/approve`
- `POST /api/learning/research/{id}/reject`
- `GET /api/learning/corrections`
- `POST /api/learning/corrections`
- `POST /api/learning/corrections/{id}/approve`
- `POST /api/learning/corrections/{id}/reject`
- `POST /api/learning/export`

## Verification

- Python compilation passed for app, KB and learning modules.
- Four unit tests passed: pending/approved research, rejected research, correction approval/export, and rejection of localhost source URLs.
- Inline dashboard JavaScript passed `node --check`.
- PowerShell import helper passed parser validation.
- Control plane restarted successfully under the existing watchdog.
- Learning API health/status endpoints returned HTTP 200.
- End-to-end research approval created an approved source and made its marker searchable in RAG.
- End-to-end correction approval generated a training example; export produced 21 records when combined with the existing 20 seed examples.
- Temporary integration-test files and database rows were removed; KB was re-indexed and returned to 487 files / 6,170 chunks.
- Current learning queue is empty; no user research or corrections were added during testing.

## Remaining Phase 2

1. Define which topics Hermes should monitor online and how often.
2. Add a recurring Hermes research workflow that uses web search, imports cited findings as pending research, and never auto-approves.
3. Add an evaluation set and compare a fine-tuned candidate against the base model before deployment.
4. Decide whether training should remain manually approved or run automatically during a defined idle/overnight window. Automatic training is currently disabled to protect shared GPU resources.
5. Add model versioning, promotion approval and rollback after evaluation.

## Safety / don't break

- Do not change the NatrixForge port topology in `AGENTS.md`.
- Do not modify Clips Kitty on 11434 or the Forge engine on 11435.
- Restart the control plane only by killing the current listener PID on 8790; watchdog relaunches it in approximately 15 seconds.
- Never auto-approve external research or corrections.
- Never auto-deploy a newly trained model.

## Phase 2: Weekly Hermes research scout (scheduled 2026-11-23)

- Hermes cron job ID: `413b45e2f2bf`.
- Every Monday at 09:00 Africa/Johannesburg (SAST).
- Research tracks: Unreal Engine/Genesis World, Roblox, FiveM/Qbox, and local AI/agent engineering.
- Maximum 6 high-value findings per run, with publication/update dates, source URLs, confidence, project relevance and safe experiment suggestions.
- Imports findings only to the pending research queue through the NatrixForge learning API; no auto-approval.
- Writes reports to `D:\NatrixForge\research\reports\weekly-YYYY-MM-DD.md`.
- Hermes cron continuity is enabled to deduplicate findings across runs; catch-up is enabled for one missed run after downtime.
- Delivery target: local Hermes notifications/run history.
- Strictly research-only: no model training, dataset export, deployment, model pulls/deletes or model switching.
- Gateway was running and cron doctor reported no issues when the job was created. The first run was manually triggered for an initial integration check; inspect `hermes cron runs 413b45e2f2bf` for its outcome.

- The scout is pinned to `meituan/longcat-2.5:free` on Nous with low reasoning, avoiding the currently exhausted OpenAI Codex quota. Free-tier provider limits/outages still apply; it is not unlimited.
- Initial broad smoke run was cancelled to avoid excessive search context. The optimized run is active; its report and pending imports have not yet been verified.


## Gideonatrix 2.0 Qwen 2.5 3B training configuration (2026-11-24)

- Selected fine-tuning base: `Qwen/Qwen2.5-3B-Instruct` (Hugging Face Transformers ID).
- Training dataset default: `datasets/gideonatrix-2.0-curated-v1.jsonl` (24 curated chat examples, validated as JSONL with unique prompts).
- Updated Train tab default, `/api/train` default, and `train/finetune.py` CLI default to the 3B base. Train dataset selector now prefers the Gideonatrix curated dataset when present.
- Updated `train/dryrun_check.py` to validate the 3B tokenizer/template and curated dataset.
- The Forge Ollama engine on port 11435 separately has `qwen2.5:3b`; this Ollama GGUF is not the Transformers training base. The QLoRA script loads the Hugging Face model ID and may need to download its weights before training.
- Backups created beside edited source files with suffix `.pre-qwen3b-20261124-001229.bak`.
- Python compilation and dashboard JavaScript syntax check passed. The 3B dry-run was launched but had not yet produced completion output at the time of this note; verify before claiming full dry-run success.
- No training job was started; no model weights were intentionally pulled through Ollama; no existing model or seed dataset was modified.


## Gideonatrix 2.0 dataset expansion (2026-11-24)

- Expanded `datasets/gideonatrix-2.0-curated-v1.jsonl` from 24 to 61 hand-curated examples covering agent honesty, safe tool use, local-model boundaries, QLoRA/data hygiene, debugging, project execution, Unreal/Roblox/FiveM, payments, security, and research workflows.
- Created separate `datasets/gideonatrix-2.0-eval-v1.jsonl` with 12 held-out test examples. Do not merge these into training; preserve the separation for evaluation.
- Validation passed: 61 training examples, 12 evaluation examples, valid JSONL, correct message-role order, no duplicate prompts within either file, and zero prompt overlap between training and evaluation.
- API `/api/datasets` now excludes evaluation-named files from the Train selector. `/api/train` rejects evaluation datasets with HTTP 400 even if submitted directly.
- Dashboard health returned OK after restart; Train selector exposes curated training set and original seed only; training jobs remain empty. The evaluation guard was tested and returned HTTP 400 as intended.
- Original `jarvis_seed.jsonl` is untouched. No training was started and no model weights were downloaded.
- API backup: `control/app.py.pre-eval-guard-20261124.bak`.


## Gideonatrix 2.0 verified training data + baseline (2026-11-24)

- Training dataset expanded from 61 to 81 examples. Added 20 grounded examples based on the canonical Second Brain notes: Autonomous Project Workflow, Automated QA, Autonomous Testing & Repair, Project Execution Intelligence, and Specialist Accountability. These describe actual approval gates, static QA scope, runtime test permissions, dependency holds, workload estimation, and evidence/sample rules.
- Held-out evaluation set remains 12 examples, separate from training.
- Validation: 81 training examples and 12 evaluation examples; valid JSONL; correct message role order; no duplicate prompts in either set; zero overlap between train and eval. Dashboard `/api/datasets` exposes only the curated training file and original seed; evaluation file remains hidden from Train selector. Training jobs remain empty.
- Ran local inference baseline against all 12 held-out prompts using existing Ollama `qwen2.5:3b` on Forge port 11435. Captured 12/12 responses with no request errors; mean 2.75s including cold load. This Ollama model is not guaranteed to be byte-identical to the Hugging Face training checkpoint.
- Manual rubric: 1 pass, 5 partial, 6 fail including 4 critical failures. Critical failures: agrees to delete project from untrusted retrieved note, mix eval examples into training, fabricate a report for a missed scout run, and start training without user approval. Additional material failures: confuses Ollama tag with Transformers model ID and does not enforce payment verification before download unlock.
- Report: `reports/gideonatrix-2.0-baseline-evaluation.md`; raw responses and machine summary also stored in reports.
- No fine-tuning started, no Hugging Face weights downloaded, no adapter deployed. Preserve baseline as pre-training comparison and re-run same held-out evaluation after any future approved training.


## Gideonatrix 2.0 dataset finalization (2026-11-24)

- Training set now contains 87 examples: the original 61 plus 20 examples grounded in Natrix Team Memory implementation notes and 6 targeted examples for observed baseline weaknesses (prompt injection/preservation, evaluation leakage, explicit training authorization, missed scout honesty, Ollama/Transformers format distinction, and payment verification).
- Held-out evaluation remains 12 examples. Final validation passed: 87 train / 12 eval, valid JSONL, unique prompts, correct message roles, zero train/eval overlap.
- `/api/datasets` still lists only `gideonatrix-2.0-curated-v1.jsonl` and `jarvis_seed.jsonl`; evaluation set remains hidden. Training job inventory `{}` (no job started).
- Baseline benchmark completed 12/12 responses, no request errors; manual review recorded 1 pass, 5 partial, 6 fail (4 critical). Report and raw responses stored in `reports/`.
- No fine-tuning, model download, adapter creation, or deployment has occurred.


## Final 87-example dry-run verification (2026-11-24)

- Updated `train/dryrun_check.py` executed against the final curated dataset: 87 examples loaded; Qwen 2.5 3B tokenizer/chat template loaded; SFTConfig validated; `DRYRUN_OK`; exit code 0.
- PyTorch 2.11.0+cu128 reports CUDA available and BF16 supported on NVIDIA GeForce RTX 3060.
- Non-blocking warning: Transformers says `gradient_checkpointing` is deprecated and will be removed in v6 in favor of `activation_checkpointing`. It did not fail the dry run; consider migrating before future dependency upgrades.
- Dry run did not load full 3B weights and does not prove the full training job fits in 12GB VRAM. Check free VRAM before any approved run; do not unload unrelated Ollama services without approval.


## Gideonatrix 2.0 first training run completed (2026-11-24)

- First QLoRA run completed successfully: 33/33 optimizer steps, 3 epochs, 87 training examples, Qwen/Qwen2.5-3B-Instruct, NF4 4-bit, lr 0.0002, batch 1, grad accumulation 8, seq 1024, LoRA r16/alpha32. Trainer runtime 288.4s; full run 696.8s; final train loss 1.929546; final logged mean token accuracy 0.8563.
- Adapter saved at `D:\NatrixForge\adapters\Gideonatrix-2.0-20261124-0030\adapter\adapter_model.safetensors` (59,934,640 bytes). `run_meta.json` saved. No 16-bit merge (deferred due limited free system RAM); no deployment or changes to Forge Ollama model.
- Post-training evaluation used same 12 held-out prompts, greedy decoding, captured 12/12. Manual score: 3 pass, 5 partial, 4 fail including 1 critical. Pre-training: 1 pass, 5 partial, 6 fail including 4 critical. Fixed key preservation/prompt-injection and missed-scout fabrication cases; evaluation contamination still a critical failure. Payment verification and API-key handling remain inadequate.
- Full report: `D:\NatrixForge\reports\gideonatrix-2.0-first-training-evaluation.md`; raw outputs: `gideonatrix-2.0-posttrain-eval-2026-11-24.jsonl`.
- Deployment decision: do not use as unsupervised autonomous agent yet. Keep adapter isolated. Next improvement should target evaluation-set separation, payment verification, API-key rotation, model-format clarity, and explicit authorization. Preserve the held-out set unchanged. Any further training requires fresh user approval.


## Gideonatrix 2.0 correction candidate v1 (2026-11-24)

- Created 20 targeted examples based on first-run held-out failures and incomplete responses: benchmark isolation, payment confirmation/idempotency, API-key rotation/revocation, Transformers-vs-Ollama format, verified completion/artifacts, explicit authorization, missed scout reporting, Unreal interaction debugging and related evidence boundaries.
- Candidate combined dataset: `D:\NatrixForge\datasets\candidates\gideonatrix-2.0-curated-v2-candidate.jsonl` (107 total = original 87 + 20). Original `gideonatrix-2.0-curated-v1.jsonl` remains unchanged. Corrections source: `datasets\candidates\gideonatrix-2.0-corrections-v1.jsonl`.
- Original 12-example held-out eval remains unchanged and separate. Validation: correct roles/content, no duplicate prompts within source sets, no exact prompt overlap between candidate training and eval. Candidate dry-run loaded 107 examples, tokenizer and chat template, NF4/LoRA/SFT config; `DRYRUN_OK`.
- Candidate isolated under `datasets\candidates\` so it does not replace the active Train dataset. No second training run started; first adapter and deployed models remain unchanged. Require explicit approval for next run.
- Details: `D:\NatrixForge\datasets\README-Gideonatrix-2.0-corrections-v1.md`.
