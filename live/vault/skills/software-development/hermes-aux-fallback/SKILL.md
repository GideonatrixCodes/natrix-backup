---
name: hermes-aux-fallback
description: Wire local fallback routes for Hermes aux tasks.
version: "1.0.0"
author: Natrix
license: MIT
metadata:
  hermes:
    tags: [hermes, auxiliary, fallback, vision, rate-limit]
    related_skills: [hermes-agent, local-llm-engines]
---

# Hermes aux-task fallback routing

## When to Use
- `vision_analyze` / compression / title generation fails with HTTP 429 or is skipped as
  "main provider unavailable".
- You want a local model to act as a rescue route when the free cloud quota is exhausted.
- Diagnosing why a configured fallback chain appears to be ignored.

Aux tasks (`vision_analyze`, compression, title generation) call the LLM through
`agent/auxiliary_client.py`. Their failure/failover behaviour is subtle; these are the
verified facts (Hermes build 2026.7749, checked in source + live logs).

## The real limiter
Free providers (Nous `:free`) return HTTP 429 "fair-share rate limit" with a
`retry_after` of minutes. No config makes a free tier unlimited. Vision is throttled
because `auxiliary.vision.provider: auto` (default) rides the **main** model — same
bucket as chat.

## Which chain actually gets walked
- Per-task chain: `auxiliary.<task>.fallback_chain` — read directly from raw config by
  `_get_auxiliary_task_config(task)`.
- Top-level `fallback_providers`: only consulted while the route label is still `auto`.
  Once the runtime resolves a concrete provider (e.g. `nous`), `is_auto` is False and the
  ladder goes: task chain -> `_try_main_agent_model_fallback`. So for an `auto` aux task,
  **put the rescue route in the per-task chain**, not only in `fallback_providers`.
- Keep both if you also want the main chat model to benefit.

## Writing the per-task chain
`fallback_chain` is NOT in `DEFAULT_CONFIG`, so `hermes config set` prints
"not a recognized config key". That warning is cosmetic — the runtime reads the key.
Pass `--force` to silence it.

```bash
hermes config set auxiliary.vision.fallback_chain \
  '[{"provider":"custom","model":"<model>","base_url":"http://127.0.0.1:11435/v1","key_env":"AUXILIARY_VISION_API_KEY"}]' --force
hermes config set auxiliary.vision.timeout 300   # cold local load can exceed 120s
```

Use `key_env` (resolved via `agent.secret_scope.get_secret`) — never inline `api_key`
for anything real; a dummy like `ollama` for a keyless local endpoint is fine.

## Pitfalls (each one cost real debugging time)
- **Quarantine**: a fallback candidate that fails is hidden process-wide — 60 s for
  transient errors, **600 s for a timeout**. Log line:
  `marking local/custom unhealthy for 600s ... skip it until HH:MM:SS`. During that
  window the chain looks "broken" but is merely quarantined. Wait it out or restart.
- Label normalisation: bare `custom` health keys normalise to `local/custom`; the key is
  endpoint-scoped only when an explicit base_url resolves, otherwise provider-wide.
- A too-small `auxiliary.vision.timeout` makes the local candidate time out and then
  quarantines it — the opposite of what you wanted.

## Verifying failover (deterministic, no guesswork)
Force the primary to fail with a stub instead of waiting for a real 429:

1. Serve 429s on a spare port (see `scripts/stub_429.py`).
2. Temporarily point the task at it: `auxiliary.vision.provider custom`,
   `model fake-429-model`, `base_url http://127.0.0.1:<port>/v1`, with the real route in
   `fallback_chain`.
3. Call `vision_analyze` and grep `agent.log` for
   `configured fallback to fallback_chain[0](custom)`.
4. Revert provider/model/base_url and kill the stub.

`hermes fallback check --live` proves each top-level entry is usable (latency included).

## Local vision model costs (RTX 3060 12 GB)
`qwen2.5vl:7b` from Ollama is ~8.9 GB resident at ctx 65536 and ~85 s cold load; Ollama's
default keep-alive holds it ~5 min afterwards, which is enough to make the desktop lag.
Free it immediately with `OLLAMA_HOST=<host> ollama stop <model>`. Prefer a smaller VL
(`qwen2.5vl:3b`) for a pure rescue route, and/or lower `OLLAMA_KEEP_ALIVE` at the server.

## Checklist
- [ ] Rescue route lives in `auxiliary.<task>.fallback_chain` (per-task), not just top-level.
- [ ] Timeout raised (300) so a cold local load fits.
- [ ] Key referenced by env var, value in `.env`.
- [ ] Verified by forcing a primary failure, not by assuming.
- [ ] Local model unloaded / keep-alive bounded so it cannot idle on the GPU.
