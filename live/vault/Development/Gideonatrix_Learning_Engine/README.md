# Gideonatrix Learning Engine

A local-first learning and retrieval service for Hermes Agent and Natrix Office. It is deliberately separate from the live Natrix Office and Hermes runtime during the first build stage.

## Phase 1 (implemented in this starter)
- Read-only indexing of Markdown notes from the configured Second Brain.
- Local embeddings through Ollama `nomic-embed-text`.
- SQLite storage and semantic search, with keyword fallback.
- Local question answering through Ollama `qwen:latest`, grounded in retrieved notes.
- Correction capture with pending/approved states.
- Export of approved corrections as a JSONL fine-tuning dataset.
- Local-only HTTP binding on 127.0.0.1.

## Important safety rules
- The Second Brain is read-only. The engine never edits or deletes source notes.
- Only Markdown files are indexed in Phase 1.
- Hidden folders, security reports, runtime data, databases, logs, and model files are excluded.
- New corrections are pending until approved.
- Training data export includes approved corrections only.
- No automatic model training, automatic policy changes, or automatic publication.
- The service is local-only; do not expose port 8791 to the public internet.

## Requirements
- Windows 10/11
- Python 3.10+
- Ollama running at http://127.0.0.1:11434
- Models: `nomic-embed-text` and `qwen:latest` (or change `config.json`)

## Start
Run `start.bat`, then open http://127.0.0.1:8791.

Or run:
```powershell
python server.py
```

## API
- `GET /api/status`
- `POST /api/ingest`
- `GET /api/search?q=...`
- `POST /api/ask` with JSON `{"question":"..."}`
- `GET /api/corrections`
- `POST /api/corrections` with JSON `{"question":"...","original_answer":"...","corrected_answer":"...","notes":"..."}`
- `POST /api/corrections/approve` with JSON `{"id":1}`
- `POST /api/export-training`

## Roadmap
1. Knowledge ingestion and grounded local Q&A.
2. Web research intake with source URLs, dates, provenance, and approval before indexing.
3. Correction review, evaluation sets, and regression tests.
4. LoRA/QLoRA training preparation and controlled training runs.
5. Model evaluation, adapter versioning, rollback, and Hermes provider integration.
6. Scheduled maintenance and optional public-facing API only after explicit security review.

## No "unlimited AI" promise
Local inference avoids per-token provider charges, but remains limited by hardware, electricity, disk, network access, and model capability. Cloud research providers may have quotas or costs.
