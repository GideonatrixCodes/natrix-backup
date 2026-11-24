# PC Lag Diagnostics — 2026-11-24

Checked remotely on DESKTOP-R21KLUE at approximately 02:25–02:27 SAST. Diagnostics only; no processes were terminated and no settings were changed.

## Current resource snapshot
- Installed RAM: 25.7 GB; used 20.3 GB (78.8–79.1%); available 5.4 GB.
- CPU: 41.1% during a 2-second sample.
- RTX 3060: 11,326 MiB / 12,288 MiB VRAM in use (about 92%); GPU utilization 23%; temperature 50°C.
- C: 77.9 GB free (84.8% used); D: 426.4 GB free (57.4% used).
- GPU temperature is not concerning in this snapshot; storage has substantial free space.

## Main identified contributors
1. Ollama `qwen:latest` (Qwen2 4B Q4_0) was loaded with a 32,768-token context. `ollama ps` reported 35% CPU / 65% GPU placement and 10.6 GB VRAM allocation. Its llama-server process used about 6.49 GB system RAM. This is the largest identifiable source of GPU memory pressure.
2. Clips Studio had an FFmpeg process scanning the 20.3 GB Kai Day 1 VOD at 2 frames/second, scaling to 160x90 grayscale for analysis. That FFmpeg process used about 55% of one logical CPU core in the sample. This is active production work, not an orphan process.
3. The Gideonatrix OS dashboard `server.py` used about 2.23 GB RAM.
4. Hermes gateway used about 0.84 GB RAM.
5. Clips Studio service, Natrix watchdog, Brave, ChatGPT desktop, Hermes desktop, and other helper processes added further RAM/CPU usage.
6. Windows Defender `MsMpEng.exe` was active (about 42% of one logical CPU core in the short sample), potentially scanning the large VOD or related files; this is a snapshot, not proof of a sustained scan.

## Interpretation
The likely cause of the noticeable lag is combined memory and GPU-memory pressure from the 32K-context local Qwen model plus Clips Studio's VOD analysis, alongside multiple agents, browser and desktop apps. CPU was also moderately busy. C: is fairly full but not critically low; D: has ample free space. No evidence in this short check proves a failing drive or thermal throttling.

## Safe next steps
- Let Ollama's idle timeout unload Qwen naturally when no agent needs it, then compare RAM/VRAM and responsiveness.
- Avoid opening another local model or adding more VODs while current jobs run.
- Keep the current source VODs, FFmpeg work, and production queue intact.
- If lag persists after Qwen unloads, inspect sustained CPU/disk activity and then consider scheduling video analysis when the PC is idle.
- Do not disable Defender or kill agent processes without user approval.
