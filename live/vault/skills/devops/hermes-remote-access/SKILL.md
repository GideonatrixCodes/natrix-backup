---
name: hermes-remote-access
description: Set up Hermes on remote Windows via SSH.
tags: [hermes, remote, ssh, windows, backup, restore, gateway]
---
## Use when setting up Hermes Agent on a remote Windows machine via SSH tunnel or direct connection, or restoring your Hermes backup/config onto a new machine.

### Procedure

**Step 1 — Enable remote administrative access**
On the target Windows machine, enable a remote shell connection using the built-in OpenSSH Server feature. This requires Administrator PowerShell and a feature installation that takes ~30–60 seconds.

**Step 2 — Verify connectivity**
From your local machine, test the SSH connection with your key to confirm the remote console is reachable and responding.

**Step 3 — Install Hermes Desktop**
Run the Hermes Agent installer on the remote machine. This downloads and sets up the Hermes CLI and tools in the user's local app data directory.

**Step 4 — Restore your configuration**
Pull your backed-up Hermes setup from the GitHub repo (11,366 files / 355 MB). This includes config, profiles, skills, plugins, and dashboard builds. Rebuild vault junctions as needed.

**Step 5 — Start the gateway**
Start Hermes serve on the remote machine, then register the remote gateway on your desktop to connect at the machine's LAN IP on port 9119.

### Pitfalls & Rules
- **Pitfall**: Keyboard synthetic input (SendInput/PostMessage) stalls in the remote PowerShell — the target reads 0 units. **Rule**: Use manual typing or base64 `-EncodedCommand` delivery; never rely on clipboard paste across RDP boundaries.
- **Pitfall**: Gateway shows `active_agents: 0` and `platforms: {}` — the dashboard appears empty. **Rule**: Restart the gateway after config changes: stop the Hermes Agent.exe process, then restart with `hermes gateway run --quiet`.
- **Pitfall**: Base64-encoded PowerShell paste may leave `>>` unterminated. **Rule**: Switch to `-EncodedCommand` or type the commands directly.
- **Pitfall**: Dashboard obsidian brain shows 'vault offline' on a non-PC machine. **Rule**: The dashboard's `server.py` hardcodes `VAULT = Path("D:/mysecondbrain_gideonatrix/mysecondbrain")` — this only exists on a PC with a D: drive. On machines where the vault lives elsewhere (e.g., laptop at `C:\Users\gideonatrixserver\mysecondbrain`), `VAULT.exists()` returns `False` and the graph has 0 nodes. Fix: make VAULT dynamic — `VAULT = Path("D:/mysecondbrain_gideonatrix/mysecondbrain") if Path("D:/mysecondbrain_gideonatrix/mysecondbrain").exists() else Path("C:/Users/gideonatrixserver/mysecondbrain")`. This has been committed to the GitHub repo at `GideonatrixCodes/natrix-backup` so future restores include the fix.
- **Rule**: The backup repo at `GideonatrixCodes/natrix-backup` is private; confirmed via GitHub API. All config, plugins, skills, and dashboard builds are mirrored except videos, `.env*` / `auth.json`, and runtime installers (>40 MB / 3D binaries).
- **Rule**: Sync commits + pushes every ~2 min (coalesced at 120 s). Local HEAD must match remote HEAD for the repo to be "in sync".
