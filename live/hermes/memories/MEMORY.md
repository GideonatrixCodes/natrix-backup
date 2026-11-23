Clips Kitty upstream = github.com/ColinGPT9/clips-studio (AGPL-3.0): Electron+React ui/ app over engine :8765; web/ is a separate OpenRouter Next.js tier. Snapshot clips-studio-src matches except local cropper.py debug hook + api.py outro default flip.
§
Clips: queue PAUSED by design; toggle :8768 /ckx?path=queue/resume|pause. Intake/review UI = app.html?dock=clips + Hermes desktop-plugins /office /clips; submit POST /jobs{url} or /videos/local{WIN path}; publish /clips/{id}/publish.
§
Voice: OmniVoice 127.0.0.1:8767; Hermes provider=omnivoice, voice=hype; switch 'hermes config set tts.providers.omnivoice.voice <name> --force'; watchdog 8770 (stop via D:/OmniVoice/VOICE_OFF); 8768 /voice-toggle.
§
NatrixForge (D:/NatrixForge): Ollama 11435, dash 8790, watchdog 8791, alias 'forge'; shared Ollama %LOCALAPPDATA%\Programs\Ollama (11434 Kitty/11435 Forge). See 'natrixforge' skill.
§
OmniRoute (npm global, :20128) disabled per user; Hermes default nous/qwen4-max:free. Installed — relaunch 'omniroute' + re-point config to revive.
§
jarvis-network proxies :8765 (GET /ck?path=, POST /ckx?path= JSON); re-register after server.py edits; keep path-guard regex. Hub restart: kill pythonw pid, relaunch via pythoncore-3.12-64/pythonw.exe.
§
Obsidian vault D:\mysecondbrain_gideonatrix\mysecondbrain junctions skills/plugins into %LOCALAPPDATA%\hermes; exception \plugins is REVERSED (vault->hermes) — never repoint hermes\plugins.
§
Natrix OS backup: repo GideonatrixCodes/natrix-backup, mirror ~/natrix-backup; sync lock 8772 commit+push; Startup NatrixBackup.vbs; restore restore/restore.ps1; videos/.env excluded; watchdog 8771. See 'natrix-os-backup' skill.
§
Team Memory canonical: D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory/team_memory.db; Obsidian notes generated from it — edit via Hermes Office Memory Room. Task queue: C:/Users/GideoNatrix/clips-company/data/company.db.
§
Local Chromium testing: ES-module imports fail on 127.0.0.1 — bundle web apps with esbuild --format=iife; occluded tabs pause rAF; vision_analyze has no transcript — verify renders via PIL ASCII maps. Classic-car showroom: ~/classic-cars-3d (:8799).