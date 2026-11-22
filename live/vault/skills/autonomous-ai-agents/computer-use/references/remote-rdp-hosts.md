# Driving a remote Windows host you can only see over RDP

Use when the target machine is reachable only through an RDP session (`mstsc`) and you
need to install software or run commands on it. The controlling machine is where the
agent runs; the remote host is the one inside the RDP window.

## Rule: open a shell channel, do not fight the GUI

- Mouse clicks into the session land; **keystrokes do not** — they never arrive in a
  remote console, and the on-screen keyboard is not a workaround (same blocked path).
- Admin elevation on the remote host needs an admin username/password.
- So: enable OpenSSH Server on the remote host, authenticate with a public key, and do
  the real work over SSH/`scp` from the controlling machine. Treat RDP as a way to perform
  the one or two steps the agent cannot, not as the control channel.

## Credential boundary

- Never type, echo, or ask for the remote admin password. Hand the user the single step
  that needs it — "click Yes on the UAC prompt", "click in the console and press Ctrl+V,
  then Enter" — and let them perform it.
- Key-based SSH removes passwords from the loop: generate the keypair on the controlling
  machine and install only the PUBLIC key on the remote host.

## Provisioning recipe (remote Windows host)

In an Administrator PowerShell on the remote host, enable and start the SSH service and
open the port:

```powershell
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Start-Service sshd
Set-Service sshd -StartupType Automatic
netsh advfirewall firewall add rule name=sshd dir=in action=allow protocol=TCP localport=22
```

Then install the agent's PUBLIC key for the account you will log in as:

- **Admin account:** Windows OpenSSH only honours the machine-level authorized-keys file
  under `C:\ProgramData\ssh\` for administrators — the per-user file is ignored. Put the
  key there and restrict that file's ACL to Administrators and SYSTEM; a permissive ACL
  makes `sshd` reject the key.
- **Non-admin account:** the per-user authorized-keys file under `%USERPROFILE%\.ssh\`
  is honoured directly.

From the controlling machine: `ssh <user>@<host>`, `scp <file> <user>@<host>:...`.

Notes:
- `Add-WindowsCapability` needs the exact capability name; if it errors, enable
  "OpenSSH Server" via Settings → System → Optional features and rerun the rest.
- Confirm success from the controlling machine by probing the port
  (`timeout 3 bash -c "echo > /dev/tcp/<host>/22"`), not by reading the remote screen.

## Handing a command to the user (clipboard bridge)

When the agent cannot type, put the payload on the CONTROLLING machine's clipboard and
let the user paste it into the remote session — RDP clipboard redirection carries it both
ways. Write the payload to a file first, then:

```bash
powershell -NoProfile -Command 'Set-Clipboard -Value (Get-Content -Raw "<script path>")'
```

- Windows PowerShell 5.1 has no `Set-Clipboard -Raw`; use `-Value`.
- Reading the file with `Get-Content -Raw` avoids the bash layer eating `$variables` in an
  inline `powershell -Command "..."` string.
- Then ask the user to click the remote console and press Ctrl+V, Enter.

## Verifying without reading the remote screen

Remote console text is small and OCR of it is unreliable (a prompt like
`PS C:\Windows\system32>` gets misread repeatedly). Verify outcomes from the controlling
machine instead — port probes, files landing, services answering — and never build a
workflow on transcribing remote console output.

### Looking vs. verifying

For a *look* (what is open, what is missing, which window has focus), capture the RDP
window itself rather than the whole virtual screen — a windowed session grab is
low-resolution and unreadable. `scripts/capture_window.ps1` next to this reference uses
user32 `PrintWindow` to dump the window handle 1:1:

```bash
powershell -NoProfile -ExecutionPolicy Bypass -File <skill_dir>/scripts/capture_window.ps1 `
  -ProcessName mstsc -Out <path.png>
```

Read the PNG with vision. This is for looking only — confirmation still comes from
port probes, files landing and services answering.
