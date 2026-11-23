# Natrix — Semantic Memory Search

Local semantic retrieval uses the Ollama embedding model nomic-embed-text at http://127.0.0.1:11434/api/embed. Memory and archived project text is embedded and stored in this vault's SQLite database. Only changed documents are re-embedded. Query text is processed locally; no cloud API is used.

- Indexed documents: 14
- Retrieval: semantic similarity blended with keyword relevance
- Semantic-only matches require at least 0.65 cosine similarity; keyword overlap can still qualify
- Fallback: keyword retrieval remains active if the local embedding service is unavailable
- Pending lesson proposals are not embedded or retrieved as approved knowledge
- Rebuild the index: python -m core.team_memory semantic-reindex
- Check status: python -m core.team_memory semantic-status
