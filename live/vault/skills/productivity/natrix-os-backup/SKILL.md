---
name: natrix-os-backup
description: Back up and restore the Natrix OS Hermes setup.
version: 1.0.0
author: GideoNatrix
license: MIT
hermes:
  tags: [backup, github, restore, sync, natrix-os]
  related_skills: [google-drive-backup, hermes-agent]
---

# natrix-os-backup

## When to Use
- "Back up my Hermes setup", "sync my config/skills/plugins to GitHub", "restore on a new PC".
- The GitHub sync watchdog looks dead, or the repo is behind the local machine.
- You are adding a folder to the backup, or rebuilding the backup from scratch.

## The setup (do not rebuild it)
- **Private repo:** `https://github.com/GideonatrixCodes/natrix-backup` (default branch `main`).
- **Local mirror = the repo itself:** `C:\Users\GideoNatrix\natrix-backup` (`live/` holds the mirror, `tools/` the watchdog, `restore/` the restore scripts, `README.md` the install guide).
- **Watchdog:** `tools/natrix_backup_sync.py`, hidden via `pythonw`, lock port **8772**, checks every 60 s, pushes at most one commit per 120 s. Launched by `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\NatrixBackup.vbs`.
- **Log:** `C:\Users\GideoNatrix\natrix-backup\backup_sync.log`.
- **Google Drive** is a separate watchdog (`jarvis-network/drive_backup_watchdog.py`, port 8771) — see the `google-drive-backup` skill. The two do not overlap: Drive gets the raw trees, GitHub gets the curated mirror. Drive also mirrors the Hermes profile itself (`gdrive:JarvisBackup/hermes`, 45 s cadence) with the same secret/cache/runtime excludes; videos are still never uploaded.
- **Second machine — the laptop:** `192.168.0.7`, driven from this PC over Remote Desktop. Hermes is installed there but it is **not** this setup — it runs its own fresh profile (no Natrix profiles, skills, plugins or dashboard config) until the repo is restored onto it. OpenSSH Server is not enabled, so the box is RDP-only. Hosting the agent there = install Hermes, restore from this repo, then `hermes serve`. Install one-liner: `& ([scriptblock]::Create((irm https://hermes-agent.nousresearch.com/install.ps1))) -NonInteractive -Channel main`. Driving that box is its own playbook — see `references/remote-host-provisioning.md`; the OpenSSH Server recipe lives in the `computer-use` skill's remote-RDP-hosts reference.

## Always-on rules
- **Videos are never backed up.** No `.mp4/.mkv/.webm/.mov/.avi/.m4v/.ts` anywhere; `Clips/` is copied metadata-only (`*.json`, `*.md`, `*.txt`), never `Clips/full vods/`.
- **The repo stays private.** It is a complete map of the machine — paths, plugins, bot roster, config. Never flip it to public and never add a collaborator without the user asking.
- **Secrets are never backed up.** `.env*` and `auth.json` are excluded from both GitHub and Drive. Restore means re-entering keys (`SECRETS.md`) and re-running `hermes auth login`.
- **No file over 40 MB** is mirrored (GitHub rejects >100 MB).
- Bundled runtimes (`tools/python-*`, `tools/node-*`, `tools/npm-*`), caches, browser profiles, `state.db*` and logs are never mirrored — Hermes re-downloads the runtimes.
- Never hand-edit `config.yaml`; use `hermes config set`.
- **Prove which machine your tools actually run on before trusting a topology claim.** `hostname`, the LAN IP and the listening-port set identify the execution host. A remote Desktop app linked as a *remote gateway* mirrors this host's session, so identical chat and terminal content on the remote screen is not evidence the agent runs there — and that link is client -> host, so it never gives this agent shell access to the remote box.

## Procedure — verify the backup is alive
1. `tail -5 C:/Users/GideoNatrix/natrix-backup/backup_sync.log` — should end in `pushed: backup <timestamp>`.
2. `git -C C:/Users/GideoNatrix/natrix-backup log --oneline -3` and `git -C ... rev-parse HEAD`.
3. `git -C C:/Users/GideoNatrix/natrix-backup ls-remote origin HEAD` — must equal the local SHA.
4. Port check: `netstat -ano | grep 8772` shows LISTENING.

`scripts/verify_backup.sh` runs all four checks in one shot and prints local vs remote SHA, watchdog port state and the last log lines.

## Procedure — audit who changed a dashboard file
The mirror includes `live/dashboard/**` and the watchdog commits every few minutes, so the repo doubles as a change log (useful when an external coding agent edits files alongside you):
1. `git -C C:/Users/GideoNatrix/natrix-backup log --oneline -- live/dashboard/<path>` — one commit per snapshot, newest first.
2. `git -C C:/Users/GideoNatrix/natrix-backup show <sha> -- live/dashboard/<path>` — the exact diff of that snapshot; `--stat` first to see which files moved.
3. Diff two SHAs (`show <newer> -- <path>` after reading the older one) to attribute a change to a specific editing session rather than guessing from mtimes.
4. Reconstruct history from the mirrored copy in `live/` — it is the committed source of truth, while the working tree may be ahead or locally edited.

**A matching SHA is necessary, not sufficient.** GitHub's repo `size` field stays `0` long after a real push, so `size: 0` is not evidence the push failed — prove content with the trees API instead: `GET /repos/OWNER/REPO/git/trees/SHA?recursive=1` and count the `path` entries, plus `GET /repos/OWNER/REPO/contents/PATH` for the key files. Treat `size` as a lower bound only once it is non-zero.

**Privacy proof (standing user requirement):** authenticated `GET /repos/OWNER/REPO` must return `private: true` and `visibility: private`, and the same URL unauthenticated must return **404**. An unauthenticated 200 means the repo is public.

## Procedure — force a sync now
```bash
python C:/Users/GideoNatrix/natrix-backup/tools/natrix_backup_sync.py   # or wait <= 60 s
```

## Procedure — add a folder to the backup
1. Edit `tools/natrix_backup_sync.py`: add the dir name to `HERMES_DIRS`, `PROFILE_DIRS`, `VAULT_DIRS` or `DASH_DIRS` (or add a `mirror(...)` call in `sync_all()`).
2. Restart the watchdog: kill the PID holding port 8772 (`MSYS_NO_PATHCONV=1 cmd /c "taskkill /F /PID <pid>"`), then relaunch the Startup launcher — `MSYS_NO_PATHCONV=1 /c/Windows/System32/wscript.exe "C:/Users/GideoNatrix/AppData/Roaming/Microsoft/Windows/Start Menu/Programs/Startup/NatrixBackup.vbs"` — and confirm port 8772 is LISTENING again under a new PID. The launcher selects `pythonw` itself; do not hand-spawn it.
3. Wait one cycle and confirm a `pushed:` line in the log.

## Procedure — restore on a new PC
1. Install Hermes Agent (Windows) from https://hermes-agent.nousresearch.com and run it once.
2. `git clone https://github.com/GideonatrixCodes/natrix-backup.git`
3. **Dynamic VAULT path fix** — the repo's `live/dashboard/server.py` now includes auto-detection:
   `VAULT = Path("D:/mysecondbrain_gideonatrix/mysecondbrain") if Path("D:/mysecondbrain_gideonatrix/mysecondbrain").exists() else Path("C:/Users/gideonatrixserver/mysecondbrain")
   - On PC: the D: path exists → uses the original vault location.
   - On laptop: D: not found → falls back to `C:/Users/gideonatrixserver/mysecondbrain`.
   This fixes the obsidian brain not loading on the laptop.
4. `powershell -ExecutionPolicy Bypass -File .\restore\restore.ps1` — copies `live/*` into place and rebuilds the three junctions (`hermes\skills`, `hermes\desktop-plugins` -> vault; `vault\plugins` -> `hermes\plugins`).
5. Re-enter keys per `SECRETS.md`, then `hermes auth login` / `hermes model`.
6. Install `restore\start_sync.vbs` into the Startup folder; verify `hermes doctor`.

## Procedure — provision a second host over Remote Desktop
Full playbook in `references/remote-host-provisioning.md`: recon, the RDP input ladder, command packaging, effect-based verification.

1. Port-scan the target; identify hostname, account, OS, and whether Hermes already runs.
2. **Install Hermes** using the one-liner (no admin needed):
   `
& ([scriptblock]::Create((irm https://hermes-agent.nousresearch.com/install.ps1))) -NonInteractive -Channel main
`
   `-NonInteractive` skips the interactive model setup — deliberate when the real config is arriving from the backup restore. Then open a **new** terminal and check `hermes --version`.
3. Get the backup repo onto the box (clone from GitHub or LAN transfer) and restore, adapting `restore/restore.ps1` destinations first.
4. **App source trees** — the repo now mirrors app sources under `live/apps/`: clips-studio, clips-company, omnivoice, colibri, jarvis-network. These contain code/config only (large binaries/excluded). The installer or user can fetch missing models/runtime as needed.
5. `hermes serve`, then register the box in the Desktop app here as an SSH or Remote-gateway connection.

**Do not build a remote install on synthetic keyboard input into an RDP session.** Probe the channel with a single keystroke first — mouse clicks land, keyboard does not reliably. If the probe fails, stop retrying and hand the user short commands to type; their own keyboard through RDP works, and UAC prompts need their credentials (never handle a password).

**Verify remote state by effect, not by reading the screen.** Port probes from this PC and a local call-back HTTP listener beat reading remote pixels.

## Pitfalls
- **GCM hangs without a tty.** `git credential fill` blocks on `/dev/tty` and never returns. Always use `git -c credential.helper= -c credential.helper="manager --no-ui" credential fill`. The repo sets `credential.helper "manager --no-ui"` locally for the same reason — keep it.
- `git push` from the watchdog must not prompt: `GIT_TERMINAL_PROMPT=0` is set in `git_run()`.
- A push that fails leaves the commit local; it retries on the next change. Check the log, don't assume.
- **`changes mirrored (N), push coalesced` is not a failure.** Inside `MIN_PUSH_GAP` the watchdog mirrors files but defers commit+push to a later cycle; the line means *deferred*, not *unsynced*. Wait for a `pushed:` line before reporting status.
- mtime-only edits produce no git change — `commit_and_push()` re-checks `git status --porcelain` after `git add`, so it logs `clean` instead of failing.
- **A watchdog's `git` calls fail with `WinError 5: Access is denied`.** The Hermes-bundled python resolves `git` to the WindowsApps execution alias, which `CreateProcess` refuses — `git_exe()` in the sync script pins `C:\Program Files\Git\cmd\git.exe` and rejects any `WindowsApps` candidate. See the `hermes-agent` skill's Windows-quirks reference.
- **Multi-line paste into a remote console mangles quotes** and leaves a `>>` continuation prompt (clear it with Ctrl+C). Package a remote script as one quote-free line — `$b=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes([IO.File]::ReadAllText($f))); Set-Clipboard -Value "powershell -EncodedCommand $b"` — and verify the round-trip locally before handing it over.
- **RDP clipboard delivers nothing** — a paste that renders no text, produces no `>>` prompt, and returns no error is a channel failure, not a syntax or encoding issue. Do not attempt corrections or retries. Stop and have the user enter commands through their physical keyboard through RDP. Synthetic keyboard injection (SendInput/PostMessage) does not reliably reach the remote console. Probe with a single keystroke first; if it doesn't land, escalate to manual entry.
- MSYS mangles `//`-style flags on native Windows binaries (`taskkill //PID`, `tasklist //FI`) — kill via `python -c` with `subprocess.run(["taskkill","/F","/PID",pid])`, and run `tasklist` unfiltered then grep.
- The mirror is a **mirror**: deleting a live file deletes it from `live/`. Never point `LIVE` at a directory you can't afford to lose.
- **Bare `git` from bash can hang on credentials and fake an empty remote.** The Hermes-bundled `git` earlier on PATH resolves a credential helper that blocks, so `git ls-remote origin HEAD` times out and looks like nothing was pushed. Pin `C:/Program Files/Git/cmd/git.exe` for ad-hoc verification, or put that directory first on PATH.
- **`restore/restore.ps1` targets THIS machine.** It copies `live/*` into the Hermes home and rebuilds the three junctions against the vault, so its destination roots are this machine's. On a host with a different username, a different `%LOCALAPPDATA%\hermes`, or no `D:` drive, the copies land in the wrong place and the junction steps fail or point at the wrong tree — read the script and adapt the destination root and vault path before running it, never verbatim on a new box.
- **SSH must be verified by port probe before proceeding.** After running `Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0`, wait for the optional feature installation to complete (30–90 s), then confirm port 22 is responding with `for i in $(seq 1 8); do if timeout 3 bash -c "echo > /dev/tcp/<ip>/22" 2>/dev/null; then echo READY; break; else echo pending; sleep 15; fi; done`. Do not proceed with repo restore, junction rebuild, or `hermes serve` until the port answers — the capability download and `Start-Service sshd` can take up to two minutes and may not produce visible symptoms beyond the port opening.
- **Dynamic VAULT path** — `server.py` uses `if exists()` detection. On first restore to a new machine, verify the vault resolves correctly before assuming obsidian/graph will load. If the D: path doesn't exist, the fallback C: path is used automatically.

## Pitfalls
- **GCM hangs without a tty.** `git credential fill` blocks on `/dev/tty` and never returns. Always use `git -c credential.helper= -c credential.helper="manager --no-ui" credential fill`. The repo sets `credential.helper "manager --no-ui"` locally for the same reason — keep it.
- `git push` from the watchdog must not prompt: `GIT_TERMINAL_PROMPT=0` is set in `git_run()`.
- A push that fails leaves the commit local; it retries on the next change. Check the log, don't assume.
- **`changes mirrored (N), push coalesced` is not a failure.** Inside `MIN_PUSH_GAP` the watchdog mirrors files but defers commit+push to a later cycle; the line means *deferred*, not *unsynced*. Wait for a `pushed:` line before reporting status.
- mtime-only edits produce no git change — `commit_and_push()` re-checks `git status --porcelain` after `git add`, so it logs `clean` instead of failing.
- **A watchdog's `git` calls fail with `WinError 5: Access is denied`.** The Hermes-bundled python resolves `git` to the WindowsApps execution alias, which `CreateProcess` refuses — `git_exe()` in the sync script pins `C:\Program Files\Git\cmd\git.exe` and rejects any `WindowsApps` candidate. See the `hermes-agent` skill's Windows-quirks reference.
- **Multi-line paste into a remote console mangles quotes** and leaves a `>>` continuation prompt (clear it with Ctrl+C). Package a remote script as one quote-free line — `$b=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes([IO.File]::ReadAllText($f))); Set-Clipboard -Value "powershell -EncodedCommand $b"` — and verify the round-trip locally before handing it over.

- **RDP clipboard delivers nothing** — a paste that renders no text, produces no `>>` prompt, and returns no error is a channel failure, not a syntax or encoding issue. Do not attempt corrections or retries. Stop and have the user enter commands through their physical keyboard through RDP. Synthetic keyboard injection (SendInput/PostMessage) does not reliably reach the remote console. Probe with a single keystroke first; if it doesn't land, escalate to manual entry.
- MSYS mangles `//`-style flags on native Windows binaries (`taskkill //PID`, `tasklist //FI`) — kill via `python -c` with `subprocess.run(["taskkill","/F","/PID",pid])`, and run `tasklist` unfiltered then grep.
- The mirror is a **mirror**: deleting a live file deletes it from `live/`. Never point `LIVE` at a directory you can't afford to lose.
- **Bare `git` from bash can hang on credentials and fake an empty remote.** The Hermes-bundled `git` earlier on PATH resolves a credential helper that blocks, so `git ls-remote origin HEAD` times out and looks like nothing was pushed. Pin `C:/Program Files/Git/cmd/git.exe` for ad-hoc verification, or put that directory first on PATH.
- **`restore/restore.ps1` targets THIS machine.** It copies `live/*` into the Hermes home and rebuilds the three junctions against the vault, so its destination roots are this machine's. On a host with a different username, a different `%LOCALAPPDATA%\hermes`, or no `D:` drive, the copies land in the wrong place and the junction steps fail or point at the wrong tree — read the script and adapt the destination root and vault path before running it, never verbatim on a new box.

- **SSH must be verified by port probe before proceeding.** After running `Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0`, wait for the optional feature installation to complete (30–90 s), then confirm port 22 is responding with `for i in $(seq 1 8); do if timeout 3 bash -c "echo > /dev/tcp/<ip>/22" 2>/dev/null; then echo READY; break; else echo pending; sleep 15; fi; done`. Do not proceed with repo restore, junction rebuild, or `hermes serve` until the port answers — the capability download and `Start-Service sshd` can take up to two minutes and may not produce visible symptoms beyond the port opening.
