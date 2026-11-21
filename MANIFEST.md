# MANIFEST — exact backup rules

Source of truth: `tools/natrix_backup_sync.py`. This file is the human-readable version.
If the two disagree, the script wins.

## Trees

|#|Source|Destination in repo|
|---|---|---|
|1|`%LOCALAPPDATA%\hermes`|`live/hermes`|
|2|`%LOCALAPPDATA%\hermes\profiles\<bot>`|`live/profiles\<bot>`|
|3|`D:\mysecondbrain_gideonatrix\mysecondbrain`|`live/vault`|
|4|`C:\Users\GideoNatrix\jarvis-network`|`live/dashboard`|

## 1. `live/hermes`

Top-level **files** kept: `config.yaml`, `profile.yaml`, `ui-preferences.json`, `SOUL.md`, `install_id`.

Top-level **dirs** kept: `cron`, `skins`, `pets`, `plugins`, `plugin-data`, `hooks`, `scripts`,
`memories`, `assets`, `bin`, `webapp`, `vault`, `state`, `models`, `sessions`, `pending`,
`pending_messages`, `hosted-room-attachments`, `bot_relay`, `gateway`.

Special case: `tools/facts.json` only (the bundled `python-*`, `node-*`, `npm-*` runtimes are
excluded — Hermes re-downloads them).

## 2. `live/profiles\<bot>`

Files: `config.yaml`, `profile.yaml`.
Dirs: `cron`, `hooks`, `home`, `plugins`, `skins`, `pets`, `memories`, `assets`, `plans`,
`pairing`, `platforms`, `plugin-data`, `sessions`, `workspace`.

## 3. `live/vault`

Dirs: `skills`, `desktop-plugins`, `Security`, `Development`, `hermes agent second brain`.
`Clips/` is copied **metadata-only**: `*.json`, `*.md`, `*.txt`; `Clips/full vods/` is skipped.
`plugins/` is a junction back into `live/hermes/plugins` and is not copied twice.

## 4. `live/dashboard`

Everything, except logs / `__pycache__` / `*.pyc` / video / audio captures.

## Global excludes (every tree)

* **Never:** `.env`, `.env.*`, `auth.json`, `auth.lock`, `*.lock`, `*.pid`, `*.log`, `*.pyc`,
  `*.tmp`, `*.bak`, `__pycache__/`, `node_modules/`, `.git/`
* **Never:** any video (`.mp4 .mkv .webm .mov .avi .m4v .ts .wmv .flv .mpg .mpeg`)
* **Never:** 3D / ML binaries (`.glb .gltf .wasm .onnx .pb .h5 .safetensors .gguf .pt .pth .ckpt .obj .fbx`)
* **Never:** any single file over **40 MB** (GitHub rejects >100 MB; 40 MB keeps us safe)
* **Pruned dirs:** `cache`, `browser-profile`, `audio_cache`, `image_cache`, `logs`,
  `.curator_backups`, `plugin-update-checks`, `backups`, `telemetry`, `runtime`, `runtimes`,
  `lsp`, `installs`, `full vods`

## Junctions (rebuilt by the restore script)

|Link|Target|
|---|---|
|`%LOCALAPPDATA%\hermes\skills`|`D:\mysecondbrain_gideonatrix\mysecondbrain\skills`|
|`%LOCALAPPDATA%\hermes\desktop-plugins`|`D:\mysecondbrain_gideonatrix\mysecondbrain\desktop-plugins`|
|`D:\mysecondbrain_gideonatrix\mysecondbrain\plugins`|`%LOCALAPPDATA%\hermes\plugins`|

These are links, so they are never followed or copied — otherwise the vault's 58 MB of skills
would be stored twice.

## Behaviour

* **Incremental:** a file is copied only when size or mtime changed.
* **Mirror:** files deleted from the source disappear from `live/` too.
* **Coalesced:** pushes at most one per 120 s; the rest of a burst folds into the next commit.
* **Single instance:** lock port 8772. A second launch exits silently.
