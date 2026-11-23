Clips engine queue is PAUSED by design; toggle via :8768 /ckx?path=queue/resume|pause.
§
Jarvis voice: OmniVoice (127.0.0.1:8767, RTX 3060); Hermes provider=omnivoice, voice=hype (1.12). Switch: 'hermes config set tts.providers.omnivoice.voice <name> --force'. Watchdog 8770 restarts the server unless D:/OmniVoice/VOICE_OFF exists; 8768 /voice-toggle toggles.
§
NatrixForge (D:/NatrixForge): private Ollama 11435, dashboard 8790, watchdog 8791; alias 'forge'. Shared Ollama install %LOCALAPPDATA%\Programs\Ollama (OLLAMA_HOST picks 11434 Clips Kitty / 11435 Forge). Model qwen:latest. See 'natrixforge' skill & AGENTS.md.
§
OmniRoute (npm global, port 20128) disabled per user; Hermes default nous/qwen4-max:free. Package installed — relaunch `omniroute` and re-point config to revive.
§
Clips Kitty upstream = github.com/ColinGPT9/clips-studio (AGPL-3.0): Electron+React ui/ app over engine :8765; web/ is a separate OpenRouter Next.js tier. Snapshot clips-studio-src matches except local cropper.py debug hook + api.py outro default flip.
§
jarvis-network proxies to :8765: GET /ck?path=, POST /ckx?path= (JSON body) — re-register after server.py edits; keep the path-guard regex (patch tool double-escapes backslashes). Hub restart: kill its pythonw pid, relaunch server.py with pythoncore-3.12-64/pythonw.exe.
§
Clips intake/review UI = app.html ?dock=clips, also in Hermes via desktop-plugins/jarvis-os routes /office and /clips: link→POST /jobs{url}, file→POST /videos/local{WIN path}; watch /media/preview/{id}, publish /clips/{id}/publish, flags in localStorage ckauto.v1.
§
Obsidian vault (D:\mysecondbrain_gideonatrix\mysecondbrain) holds skills/plugins via NTFS junctions in %LOCALAPPDATA%\hermes. Exception: \plugins is REVERSED (vault->hermes); never re-point hermes\plugins, re-junction if updates break them.
§
Natrix OS backup: private repo GideonatrixCodes/natrix-backup; local mirror C:\Users\GideoNatrix\natrix-backup (live/=mirror). Watchdog tools/natrix_backup_sync.py lock 8772 (60s commit+push); Startup vbs NatrixBackup.vbs. Restore: restore/restore.ps1 (rebuilds junctions). Videos + .env/auth.json excluded. Drive watchdog 8771 covers hermes. See 'natrix-os-backup' skill.
§
Natrix Team Memory is canonical in the existing Obsidian vault: D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Natrix Team Memory/team_memory.db. Its Obsidian notes are generated views; structured memory is edited through Hermes Office → Memory Room / clips-company core.team_memory. Live Clips Company task queue remains C:/Users/GideoNatrix/clips-company/data/company.db. Preserve existing D: skills and desktop-plugins junctions; D:/.../plugins is a reverse junction to Hermes and must not be repointed.
