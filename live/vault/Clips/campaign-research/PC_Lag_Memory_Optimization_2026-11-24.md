# PC Lag — Qwen Memory Optimization
Date: 2026-11-24

## Verified before changes
- After the previous Qwen session expired/unloaded, RAM use fell to 13.7 GB / 25.7 GB (53.2%).
- RTX 3060 use fell to 1,548 MiB / 12,288 MiB (18% GPU, 56°C in that sample).
- This confirms that the prior Qwen allocation was a major contributor to the lag.

## Changes made
- Preserved the original Ollama model `qwen:latest`.
- Created a separate alias `qwen:clips-8k` from the same local model weights.
- Alias parameters verified with `ollama show`: `num_ctx=8192`, `num_batch=256`.
- Updated Clips Kitty's local settings file to select `qwen:clips-8k`; existing `llm.num_ctx=8192` retained.
- Updated Clips Company daemon config to select `qwen:clips-8k`.
- No model weights were re-downloaded; Ollama reused existing layers.

## Backups
- `C:\Users\GideoNatrix\AppData\Local\Clips Studio\settings.yaml.pre_qwen_8k_20261124_023331.bak`
- `C:\Users\GideoNatrix\clips-company\config\clipskitty-serve.yaml.pre_qwen_8k_20261124_023213.bak`
- Model recipe: `C:\Users\GideoNatrix\clips-company\config\Modelfile.qwen-clips-8k`

## Important rollout note
- Clips Studio API accepted the model-setting PATCH but continued reporting the old in-memory value (`qwen:latest`). Its response explicitly said to restart `serve` to apply pipeline-level changes.
- The active VOD job #32 was running at verification time, so the service was NOT restarted. This avoids interrupting production.
- The new model selection is staged in the config files and will take effect after a safe Clips Studio service restart. The active job is left untouched.
- Job #32 (Kai Cenat Day 2) remains running. Job #31 (Kai Cenat Day 1) is queued. No downloads or source files were deleted.
- Publishing remains disabled/manual. No uploads or submissions were made.

## Post-change resource sample
- GPU: 8,073 MiB / 12,288 MiB, 17% utilization, 45°C.
- `ollama ps` showed no loaded model at that moment.
- This sample was taken while VOD job #32 was active; GPU memory is still shared with video processing and desktop apps.

## Next safe step
Wait for active job #32 to finish (or reach a safe pause), then restart Clips Studio `serve`, verify `GET /settings` reports `qwen:clips-8k`, run a short model inference, and check RAM/VRAM. If the new alias causes quality regressions, restore the backed-up settings or switch back to `qwen:latest`.
