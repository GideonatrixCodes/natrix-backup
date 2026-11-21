---
name: local-llm-engines
description: "Use when serving local LLM engines into Hermes Agent."
version: 1.0.0
author: Natrix
license: MIT
platforms: [windows]
metadata:
  hermes:
    tags: [llm, colibri, ollama, local-ai, hermes, providers, capacity-planning]
---

# Local LLM engines → Hermes Agent

## When to Use

Installing, sizing, serving or wiring a local LLM inference engine into Hermes
(colibri, Ollama outside NatrixForge, llama.cpp, a CUDA/Vulkan runtime), and any
"the PC freezes / the model is too slow" complaint about local inference.

The NatrixForge foundry itself (Ollama 11435, control plane 8790) belongs to the
`natrixforge` skill; this one covers the *other* engines on the same machine.

## Topology of this machine (never violate)

- **colibri**: `D:\colibri`, OpenAI-compatible API on `127.0.0.1:8000/v1`,
  models in `D:\colibri-models`, engines `qwen36.exe` / `colibri.exe` / `kimi_k3.exe`.
- **NatrixForge**: Ollama 11435 + control plane 8790 (see `natrixforge`).
- **Clips Kitty owns port 11434** and its models — NEVER kill its processes, bind
  its port, or modify its models.
- Only ONE heavy engine at a time: they share the same 12 GB VRAM and 24 GB RAM.

## Hard rules

- **A new provider endpoint goes into EVERY Hermes profile**, not just the
  default. The clips-company bots each run under their own profile, so an alias
  that exists only in the default config is invisible to them. Roll out with
  `hermes -p <profile> config set …` and read each config back afterwards.
- **Verify with a real completion, never a health check.** `/health` and
  `/v1/models` answer 200 while decode is unusably slow. Count actual output over
  a measured time before claiming a model works.
- **Size before you install.** A model whose experts stream from disk is only as
  fast as that disk; on a 5400 rpm HDD it is a demo, not a tool, however good the
  GPU is. Survey the box and read the engine's placement plan first.
- **Hermes refuses any model whose context window is under 64,000 tokens.** Local
  engines default small and the agent errors out before the first token, so the
  context must be set explicitly at start time.
- Keep `max_tokens` small when probing a new engine — a client that disconnects
  mid-generation can leave the engine's slot stuck.

## Procedure

1. **Survey** the box: GPU, RAM, swap, disk media type, free space
   (`references/hardware-sizing.md`).
2. **Size**: choose a model that fits the *free* fast memory, not the total.
3. **Install the engine**: release archive(s), checksum-verified, CUDA overlay
   for NVIDIA cards (`references/colibri.md`).
4. **Install the model**: resumable, run detached, poll status until `ready`.
5. **Start** the server and wait for `ready`, with an explicit context of at
   least 64K (`coli setup --ctx 65536`) — Hermes rejects anything smaller.
6. **Verify**: streaming completion against `server.model_id`; measure tok/s.
7. **Wire into Hermes**: alias in the default config and in every profile.

## Pitfalls

- The API `model` value is the engine's own model id (`server.model_id`), which is
  NOT the `--model` id used at install time; the short name fails.
- Budget free RAM/VRAM, not total: the OS, the desktop compositor and the
  always-on services (Ollama, OmniVoice, bots) take their share first.
- MSYS mangles `$_` in PowerShell one-liners — prefix `MSYS2_ARG_CONV_EXCL='*'`.
- `hermes -p <profile> config set` takes ~20-30 s per call; use a generous timeout
  and loop over profiles rather than setting keys one call at a time.
- A profile directory can exist without being a registered profile — `hermes -p X`
  then errors "does not exist"; skip it, do not create it.

## References

- `references/hardware-sizing.md` — survey and size a model to the free fast
  memory before installing.
- `references/gpu-contention-triage.md` — a green health check with a failing
  generate/tts call: attributing load on a shared card (WDDM gives no
  per-process GPU memory) and the elimination order.
- `references/colibri.md` — the colibri engine's install/setup/verify recipe.
