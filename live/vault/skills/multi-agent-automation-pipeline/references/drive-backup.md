# Google Drive backup of the vault + dashboard (crash recovery)

Goal: auto-back up the Obsidian vault (`D:/mysecondbrain_gideonatrix/mysecondbrain`, ~57MB) and the
dashboard (`C:/Users/GideoNatrix/jarvis-network`, ~2MB) to the user's Google Drive on every change, so a
machine crash is recoverable. The user refuses API keys -> use **OAuth (their Google login)**, not a
service-account key.

## Tool choice
- Prefer **rclone**: scriptable, targets the exact account via OAuth, syncs only changed files.
- Google "Drive File Stream" may be installed but **not running/mounted** (no Drive letter, only a
  `content_cache` under %LOCALAPPDATA%/Google/DriveFS). Don't assume it syncs — check for a mounted Drive
  letter / running drive process first; if absent, use rclone.
- Install: `winget install --id Rclone.Rclone -e --accept-package-agreements --accept-source-agreements --silent`.
  The exe lands under `%LOCALAPPDATA%/Microsoft/WinGet/Packages/Rclone.Rclone_*/rclone-v*/rclone.exe` and is
  NOT on the current shell PATH — call it by full path.

## One-time OAuth (requires the user)
- `rclone.exe authorize "drive"` opens the default browser and listens on `127.0.0.1:53682`. The user signs
  into the TARGET account (match the `/u/N` index of the Drive URL they gave) and clicks Allow. An
  "unverified app" notice is normal for rclone's own OAuth client.
- If the browser doesn't open, hand the user the `http://127.0.0.1:53682/auth?state=...` link from the output.
- On success rclone prints a token JSON to stdout. Write it into the remote config
  (`rclone config create gdrive drive token '<json>'` or rclone.conf). **Never echo the token in chat.**

## Sync + verify (the gate)
- Mirror changed files into a Drive folder, e.g.
  `rclone sync <vault> gdrive:JarvisBackup/obsidian-brain` and
  `rclone sync <dashboard> gdrive:JarvisBackup/dashboard`.
  `sync` is a destructive mirror (deletes extras at the destination); use `copy` if destination deletions are
  unacceptable. Trigger from a short cron / change-watcher so edits upload near-real-time.
- **Never claim the backup works until `rclone lsf gdrive:JarvisBackup` shows the files actually in Drive.**
  A successful local sync command is not a verified cloud backup.

## Videos NEVER go to Drive (user rule, 2026-11-20)
- Eddy's VODs/clips live INSIDE the vault (`Clips/full vods/*.mp4`, `Clips/<id>/clip_*.mp4`, ~8 GB+) because
  engine downloads is junctioned there. The sync MUST exclude all video extensions
  (*.mp4 *.mkv *.webm *.mov *.avi *.m4v *.ts) AND `Clips/full vods/**`, in both `RCLONE_EXCLUDES` and the
  change-detection `SKIP_SUFFIX` of `jarvis-network/drive_backup_watchdog.py`. Videos stay on the PC only.
- Uploading multi-GB videos also triggers Google Drive `RATE_LIMIT_EXCEEDED`; on sync failure back off
  ~10 min instead of retrying every 45 s (implemented as `fail_backoff`).
- rclone launched from pythonw WITHOUT `creationflags=0x08000000` (CREATE_NO_WINDOW) pops a visible
  console window per invocation — with a 45 s change-check loop this spams the user's screen.
