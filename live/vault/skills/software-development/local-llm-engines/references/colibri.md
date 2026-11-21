# colibri — hierarchical MoE inference engine

Pure-C engine, one file per model family. Dense weights in RAM, hot experts in
VRAM (CUDA/Vulkan), cold experts streamed from disk. Serves an OpenAI-compatible
API (`/v1/chat/completions`, `/v1/models`, streaming, logprobs), an
Anthropic-compatible `/v1/messages`, and `coli mcp` for MCP clients. Native tool
calling exists on the Qwen3.6, GLM, DeepSeek V4, Kimi K3 and MiMo engines — NOT on
OLMoE or Inkling (they answer HTTP 400 when tools are offered).

## Install (Windows, no compiler needed)

1. Fetch the release assets: the Windows archive plus, for an NVIDIA card of
   compute capability >= 8.0, the `-cuda.zip` overlay.
2. Verify both against the release's `SHA256SUMS.txt`.
3. Unpack the main archive, then unpack the CUDA archive OVER it — it replaces
   `colibri.exe` / `qwen36.exe` / `kimi_k3.exe` and adds `coli_cuda.dll`.
4. Launcher is `py -3 coli <cmd>` from the install dir; the release layout is flat
   (there is no `c/` subdir, and the `.exe` files are engines, not the launcher).

## Model install

```
py -3 coli setup --yes --model <id> --dir <path> --no-start
py -3 coli status --json        # install.phase: build -> download -> ready
```

- Resumable: rerun the same command after any interruption.
- Run detached (background) and poll; a 19-23 GB download takes tens of minutes.
- `coli setup --list --json` gives the fit verdict per model for THIS machine
  (`status`, `fits`, `reason`) — trust it over the published table.
- `--dir` decides which disk the model lands on; pass it explicitly.

## Start and verify

```
py -3 coli start --background --no-browser
py -3 coli status --json        # server.state, server.model_id, server.urls
```

- The API `model` value MUST be `server.model_id` (e.g.
  `qwen3-coder-30b-a3b-colibri`), which differs from the `--model` install id.
- Verify with a streaming completion and count what actually came back;
  `/health` is not evidence of usable speed.
- `--ctx N` is a SETUP flag kept for `coli start` (0 = automatic, sized from free
  memory). Rerun `py -3 coli setup --yes --model <id> --dir <path> --ctx 65536
  --no-start` on a finished setup to change it — the download is reused.
- Automatic context lands near 8192, which Hermes rejects outright (it requires
  >= 64,000). Set 65536 explicitly.
- KV cache costs ~96 KB/token in float16, so 65536 positions is ~6 GiB. Budget
  it like any other fast memory, not as a free lunch.

## Placement and tuning

`py -3 coli plan --model <dir>` prints the intended split: RAM budget / dense /
runtime / warm experts, VRAM hot tier, cold experts on disk, projected residency.

- Residency well under ~60% with cold experts on an HDD means unusable decode.
- A VRAM tier at 100% of the card means expert promote/evict churn: the GPU reads
  busy while tokens crawl.
- Read the placement arithmetic, not just the summary: total experts =
  `n_experts` x layers (128 x 48 = 6144 for Qwen3.6), and the log prints
  "RAM holds N of 128 experts a layer" plus "budget X GB for experts (~N
  experts)". Whatever is in neither tier is cold on disk.
- Attribute the slowness before blaming the disk: sample `psutil` `io_counters()`
  on the engine process over ~20 s DURING a generation. Zero read bytes means the
  bottleneck is compute/VRAM churn, not storage.
- `coli tune --model <dir>` measures real settings but runs a full workload — on
  a slow box it can exceed 10 minutes.
- The fix for both is more fast memory (RAM first), never more disk.

## Pitfalls

- Renamed archives break `sha256sum -c` (it looks up the published filename) —
  compute the digest and compare it by hand.
- MSYS path conversion rewrites `$_` into a PATH in PowerShell one-liners;
  prefix `MSYS2_ARG_CONV_EXCL='*'` and escape `$`.
- A client that disconnects mid-generation leaves the slot stuck (the log says
  "the slot frees when the engine stops") — keep `max_tokens` small and restart
  the server after a cancelled request.
- Text-only engines load no vision tower and answer 400 for images; check the
  `input modalities` line in the serve log before promising vision.
- The planner sizes itself against RAM free AT PLAN TIME; re-run it after closing
  memory hogs or the placement stays conservative.
