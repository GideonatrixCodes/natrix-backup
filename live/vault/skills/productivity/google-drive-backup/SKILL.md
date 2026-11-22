---
name: google-drive-backup
description: Back up folders to Google Drive via the rclone watchdog.
version: 1.0.0
author: GideoNatrix
license: MIT
hermes:
  tags: [backup, google-drive, rclone, watchdog]
  related_skills: [app-ui-curation, natrix-os-backup]
---

# google-drive-backup

## When to Use
- "Save / back up <folder> on the Google Drive", "add X to the Drive backup".
- A Drive sync is failing, or the backup watchdog looks dead.

## Always-on rules
- The backup is a hidden rclone watchdog: `jarvis-network/drive_backup_watchdog.py`, launched by the Startup vbs `JarvisDriveBackup.vbs` with `D:\OmniVoice\.venv\Scripts\pythonw.exe`. Single instance via lock port 8771; it syncs on change every 45s and backs off 10 min after a failure. The rclone binary path is the `RCLONE` constant in that file.
- Remote layout: `gdrive:JarvisBackup/{obsidian-brain, dashboard, holo, hermes}` <- `D:\mysecondbrain_gideonatrix\mysecondbrain`, `C:\Users\GideoNatrix\jarvis-network`, `C:\Users\GideoNatrix\holo`, `C:\Users\GideoNatrix\AppData\Local\hermes`. The dashboard tree includes `starnet-office/` and the `dock/` icon assets.
- Excludes are deliberate: logs, pyc, `__pycache__`, video, 3D/ML binaries (glb/gltf/wasm/onnx/...), `vendor/`, `props/`, any single file over 40 MB, and — for the `hermes` tree — `.env*`, `auth.json`, `*.lock`, `*.db*`, `cache/`, `browser-profile/`, `tools/`, `runtimes/`, `state/`, `models/`, `node_modules/`. Do not "fix" a skip without asking the user.
- The `hermes` tree is walked through the `PRUNE` dir set (same noise dirs as the excludes) so `signature()` stays ~6 s instead of walking 3.6 GB of cache. Keep `PRUNE`, `signature()` roots and the `sync()` pairs in step.
- rclone credentials already exist in the rclone config; never print, move, or commit them. Secrets stay in .env.

## Procedure
1. Read `drive_backup_watchdog.py`: the folder constants, `signature()` roots, the `sync()` (src, dst) pairs, and `RCLONE_EXCLUDES`.
2. Add the folder: new `Path` constant + add it to BOTH `signature()` roots and the `sync()` pairs. Missing either means it never triggers a sync or never uploads.
3. Restart the watchdog: find and kill the PID holding port 8771, then spawn `pythonw.exe` on the script with `creationflags=CREATE_NO_WINDOW`. Verify the port is held again and the log shows `drive backup watchdog started`.
4. Force the upload now: `rclone sync <src> gdrive:JarvisBackup/<dst>` with the same excludes and `--max-size 40M`.
5. Verify with `rclone lsf gdrive:JarvisBackup/<dst>` and `rclone size gdrive:JarvisBackup/<dst>`; report object and byte counts.

## Pitfalls
- MSYS mangles `//`-style flags on native Windows binaries (`taskkill //PID`, `tasklist //FI`) — kill via `python -c` with `subprocess.run(["taskkill","/F","/PID",pid])`, never a bare shell line. Same for spawning: `subprocess.Popen([pythonw, script], creationflags=0x08000000)`. Run `tasklist` unfiltered and grep rather than passing `//FI`.
- Exclude sets rot silently. Before trusting one, dry-run the real command and grep the file list for what must never leave the machine: `rclone sync <src> gdrive:JarvisBackup/<dst> --dry-run`, then grep for `.env`, `auth.json`, video suffixes. An exclude for `.env` does not cover `.env.bak-*` — use `.env*`.
- A second watchdog instance exits silently when the lock port is taken. Port free + no sync = the process died: respawn it and read `drive_backup.log`.
- Google returns `RATE_LIMIT_EXCEEDED` on rclone's shared client id — transient. One folder may sync while the rest fail; retry later and re-verify rather than declaring the backup broken. rclone also prints a client_id retirement NOTICE — that is not an error.
- Judge success by `rclone lsf`/`size` output, not by a sync exit code you did not read.
- **A big first upload is partial by design, and slow progress is not a stall.** Google's `RATE_LIMIT_EXCEEDED` aborts a tree mid-flight and the next run re-lists from the top, so `rclone size <dst>` climbs in bursts while the log shows only `SYNC FAIL`. Compare the object/byte count between two checks — a rising count means it is working.