# GPU contention triage (shared card)

Use when a local engine or TTS looks broken but its health check is green, or
when the box is sluggish and more than one engine is running. On this machine
several engines share one 12 GB card.

## Symptoms

- `/health` 200 and `/api/tags` 200, but `/api/generate` 500s with
  `llama-server process has terminated: exit status 1`.
- A TTS call returns `AcceleratorError: CUDA error: out of memory`.
- The queue burns ~45 s per attempt, then the job dies.

## Attribution

- `nvidia-smi --query-gpu=memory.total,memory.used,memory.free --format=csv`
  gives the card total only.
- On Windows WDDM, `nvidia-smi --query-compute-apps=pid,used_memory` returns
  `N/A` for every PID - there is NO per-process GPU memory. Never report a
  per-process number you did not measure; give a candidate list instead.
- Build the candidate list from the `nvidia-smi` process table (types C / C+G)
  plus the known always-on engines. Browsers with HW acceleration and the
  desktop compositor hold graphics memory too.
- Process of elimination is the only reliable attribution: stop one candidate
  at a time (never a service you do not own) and re-read used/free.

## Rules

- A 200 health check does not mean the model is resident. Probe the actual
  generate/tts call - a dead backend answers 200 on health and 500 on use.
- Free the card before blaming the client: the model that cannot allocate
  VRAM is a symptom, not the cause.
- Repointing a client at another engine frees nothing if that engine has no
  model loaded. Check `/api/ps` on every candidate before proposing a repoint.
- Health-probed endpoints that are DARK during a long init make a watchdog
  spawn duplicates; the duplicates then compete for the same card. Fix the
  probe/init ordering before adding capacity.
