# Natrix OS Backup

Private, auto-syncing backup of GideoNatrix's whole Hermes Agent setup — profile config,
skills, plugins, desktop plugins, per-bot profiles, the Jarvis dashboard and the Obsidian
brain's text trees.

**Repo:** https://github.com/GideonatrixCodes/natrix-backup (private)
**Local mirror:** `C:\Users\GideoNatrix\natrix-backup`
**Sync cadence:** every 60 s, commits + pushes on change (see *Auto-sync* below)

> Videos are deliberately **never** backed up. Secrets (`.env`, `auth.json`) are deliberately
> **never** committed. Everything else that makes the setup *work* is in here.

---

## What's inside

|Repo path|Real location|Contains|
|---|---|---|
|`live/hermes/`|`%LOCALAPPDATA%\hermes`|config.yaml, SOUL.md, cron, skins, pets, plugins, hooks, scripts, memories, sessions, ui-preferences|
|`live/profiles/`|`%LOCALAPPDATA%\hermes\profiles`|one folder per bot (ed, dexter, eddy, edd, didi, friday, jarvis): config, cron, hooks, home, plugins, memories|
|`live/vault/`|`D:\mysecondbrain_gideonatrix\mysecondbrain`|skills, desktop-plugins, Security, Development, brain notes, **Clips campaign metadata only**|
|`live/dashboard/`|`C:\Users\GideoNatrix\jarvis-network`|server.py, app.html, starnet-office (incl. assets), dock, studio, fonts|
|`tools/natrix_backup_sync.py`|—|the sync watchdog (this is what does the uploading)|
|`restore/`|—|restore scripts for a new machine|
|`MANIFEST.md`|—|exact include/exclude rules|
|`SECRETS.md`|—|which keys you must re-enter after a restore|

## What is NOT backed up (and why)

|Excluded|Why|
|.env, auth.json|secrets — never in git. Re-enter after restore (SECRETS.md)|
|Clips/full vods, all video files|you said no videos; campaign JSON/MD *is* kept|
|`cache/`, `browser-profile/`, `audio_cache/`, `image_cache/`|regenerable, huge, churns constantly|
|`state.db*`, `*.db`, `kanban.db*`, `projects.db`|live runtime state, 100 MB+, changes every second|
|`logs/`, `*.log`|noise|
|`tools/python-*`, `tools/node-*`, `tools/npm-*`|bundled runtimes; Hermes re-downloads them|
|`holo/`|3D scans / ML binaries, 77 MB of assets — covered by the Google Drive watchdog|

---

## Auto-sync (how the uploading works)

`tools/natrix_backup_sync.py` runs hidden (`pythonw.exe`), one instance at a time
(lock port **8772**):

1. every 60 s it mirrors the live trees into `live/` (incremental — only changed files are copied);
2. if anything changed, it `git add -A` → `git commit` → `git push origin HEAD`;
3. pushes are coalesced to at most one every 120 s, so a burst of edits becomes one commit;
4. if the network is down it logs `push deferred: …` and retries on the next change.

Log: `C:\Users\GideoNatrix\natrix-backup\backup_sync.log`
Force a sync now: `python tools/natrix_backup_sync.py` (or just wait ≤ 60 s).

Google Drive is a **separate** watchdog (`C:\Users\GideoNatrix\jarvis-network\drive_backup_watchdog.py`,
lock port 8771) that mirrors the raw live folders to `gdrive:JarvisBackup/…` every 45 s — including the Hermes profile itself at `gdrive:JarvisBackup/hermes` (same secret / cache / runtime excludes; videos still never uploaded).

---

## Restore onto a NEW PC

### 1. Install Hermes Agent (Windows)

Download the Windows build from **https://hermes-agent.nousresearch.com** (MSIX / Microsoft Store).
The package id on this machine is `NousResearchInc.HermesAgent_2026.7749.2279.0_x64__sznbd6dv1j3v4`.
Run it once so it creates `%LOCALAPPDATA%\hermes`, then close it.

### 2. Get the repo

```powershell
git clone https://github.com/GideonatrixCodes/natrix-backup.git C:\Users\GideoNatrix\natrix-backup
```

### 3. Run the restore

```powershell
cd C:\Users\GideoNatrix\natrix-backup
powershell -ExecutionPolicy Bypass -File .\restore\restore.ps1
```

It copies `live/hermes`, `live/profiles`, `live/vault`, `live/dashboard` into place and rebuilds
the three directory junctions. Safe to re-run; it never deletes anything that isn't in the backup.

### 4. Re-enter your secrets

`SECRETS.md` (repo root) lists every key. Copy them into `%LOCALAPPDATA%\hermes\.env`
(and each profile's `.env` if you use one), then sign back in:

```powershell
hermes auth login          # Nous Portal OAuth
hermes model                # pick your default model/provider
```

`auth.json` is not backed up, so expect to re-authenticate every provider once.

### 5. Start the auto-sync

```powershell
# one-time: put the watchdog in Startup
copy C:\Users\GideoNatrix\natrix-backup\tools\natrix_backup_sync.py "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\"
```
Better: use the provided `restore\start_sync.vbs` (see below) so it launches hidden via `pythonw`.

### 6. Verify

```powershell
hermes doctor
hermes config get model.default
```
Then open the dashboard (`http://127.0.0.1:8765` if the clips engine is running) and check that
your skills, plugins and bots are all listed.

---

## Repair on THIS PC

```powershell
git -C C:\Users\GideoNatrix\natrix-backup pull
powershell -ExecutionPolicy Bypass -File C:\Users\GideoNatrix\natrix-backup\restore\restore.ps1
```

---

## Adding a new folder to the backup

Edit `tools/natrix_backup_sync.py`:

* add the `Path` to the relevant tree (`HERMES_DIRS`, `PROFILE_DIRS`, `VAULT_DIRS`, `DASH_DIRS`), or
* add a new `mirror(...)` call in `sync_all()`.

Restart the watchdog (kill the process holding port 8772, re-run the script). Nothing else is needed.

---

## Verifying the backup is actually good

```powershell
# last 10 sync results
Get-Content C:\Users\GideoNatrix\natrix-backup\backup_sync.log -Tail 10
# what GitHub has
git -C C:\Users\GideoNatrix\natrix-backup log --oneline -5
git -C C:\Users\GideoNatrix\natrix-backup ls-remote origin HEAD
# what Drive has
rclone lsf gdrive:JarvisBackup
```

A green backup = the log ends in `pushed: backup <timestamp>` and `ls-remote` shows the same SHA
as `git rev-parse HEAD`.
