Clips engine queue is PAUSED by design; resume/pause via :8768 /ckx?path=queue/resume|pause.
§
Jarvis voice: OmniVoice (127.0.0.1:8767, RTX 3060). Hermes provider=omnivoice, voice=hype (speed 1.12). Switch: 'hermes config set tts.providers.omnivoice.voice <name> --force'. Watchdog 8770 restarts server unless D:/OmniVoice/VOICE_OFF exists; 8768 /voice-toggle toggles. Only watchdog spawns server. No emotion tags.
§
NatrixForge (D:/NatrixForge): private Ollama 11435, dashboard 8790, watchdog 8791; alias 'forge'. Shared install %LOCALAPPDATA%\Programs\Ollama (OLLAMA_HOST picks 11434 Clips Kitty / 11435 Forge). 2026-11-21: backend DLLs vanished -> llama-server 'no backends are loaded'; fixed via silent reinstall of OllamaSetup.exe (models in ~/.ollama survive). Model qwen:latest. See 'natrixforge' skill & AGENTS.md.
§
2026-11-21: OmniRoute (npm global, port 20128) disabled per user — Hermes default now nous/qwen4-max:free, providers.local removed. Package still installed; relaunch with `omniroute` and re-point config to revive.
§
Clips Kitty upstream = github.com/ColinGPT9/clips-studio (AGPL-3.0): Electron+React ui/ app over engine :8765; web/ is a separate OpenRouter Next.js tier. Snapshot clips-studio-src matches except local cropper.py debug hook + api.py outro default flip.
§
jarvis-network proxies to :8765: GET /ck?path= and POST /ckx?path= (JSON body) — re-register after server.py edits; path guard must stay r"^[A-Za-z0-9_\-/.]+$" (patch tool double-escapes backslashes). Hub restart: kill its pythonw pid, relaunch server.py with pythoncore-3.12-64/pythonw.exe.
§
Clips intake/review UI = app.html ?dock=clips, also embedded in Hermes via desktop-plugins/jarvis-os sidebar routes /office and /clips: link→POST /jobs{url}, file→POST /videos/local{WIN path}; per-clip watch /media/preview/{id}, publish /clips/{id}/publish, auto-upload flags in localStorage ckauto.v1.
§
Obsidian vault (D:\mysecondbrain_gideonatrix\mysecondbrain) holds skills/plugins via NTFS junctions in %LOCALAPPDATA%\hermes. Exception: \plugins is REVERSED (vault->hermes) to dodge installer errors; never re-point hermes\plugins, re-junction if updates break them.