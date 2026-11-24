# Clips Pipeline Health Check — 2026-11-24

Checked: 2026-11-24, approximately 02:19–02:25 SAST
Scope: read-only diagnostics. No Clips Kitty settings, download jobs, source files, or publishing settings were changed.

## Service and model
- Clips Studio API: healthy, version 2.1.0.
- FFmpeg and FFprobe: available, version 9.0.2.
- Ollama: reachable; `qwen:latest` installed (Qwen2 4B, Q4_0, 32K context).
- Live inference test: passed; returned the exact test response. Cold request took approximately 57.1 seconds, so the first model call is slow.
- Hermes gateway health: healthy at the time of this check (0.23.3).

## GPU diagnostic discrepancy
- Windows NVIDIA driver: 617.42; `nvidia-smi` sees NVIDIA GeForce RTX 3060 12 GB.
- Clips Studio `/system/stats` also reports RTX 3060, approximately 4.1 GB VRAM in use and 37% GPU utilization during the check.
- However, `/health/preflight` reports “no CUDA GPU detected — running on CPU”.
- Conclusion: preflight GPU detection conflicts with the live system stats and NVIDIA driver. Do not assume CPU-only operation; confirm actual render/transcription acceleration in the first processing logs.

## Transcription and storage
- Preflight reports Whisper transcription weights are not bundled. It says the first video will pause to download approximately 1–2 GB of weights.
- C: approximately 72.5 GB free; Clips Studio reports approximately 77.9 GB free in its data volume check.
- D: approximately 403.4 GB free.
- Do not delete source VODs. Automation setting `delete_sources=false` is confirmed.

## VOD and queue verification
- Kai Day 1, video ID `VZqAPdUvqnQ`: source downloaded; 20,295,598,686 bytes; FFprobe confirms MP4 and duration 41,755.33 seconds (about 11h36m). A 12-second sample decode via FFmpeg passed.
- Day 1 processing job #31 remains queued; the video has zero generated clips so far.
- Kai Day 2, video ID `yX4DH_msPkI`: job #32 is running. Its partial download grew from about 4.92 GiB to about 7.45 GiB during the check, confirming active progress.
- No completed jobs or finished campaign drafts were confirmed during this check.
- Current automation: enabled, 15-minute interval, one channel watched. Kai Cenat Live is enabled; IShowSpeed remains disabled pending confirmed joined-campaign membership. Publishing remains in ask/manual mode.

## Outcome and next checks
1. Keep both source VODs and current jobs intact; do not add more VODs yet.
2. Let Day 2 finish downloading and observe Day 1/Day 2 processing transitions.
3. On first processing, confirm Whisper weights download and inspect logs for GPU/CUDA use.
4. Verify the first rendered MP4s with FFprobe and playback before counting any as completed drafts.
5. Keep auto-upload/submission disabled pending explicit user approval and verified campaign requirements.

## Separate Edd research status
- Task #7904 (editing-style research) was marked done, but its stored result says the operation was interrupted while waiting for a model response. No completed research deliverable was verified.
- Task #7916 (joined-campaign requirements audit) failed because its gateway connection was refused at the time. Hermes gateway health later returned OK. No audit deliverable was verified.
