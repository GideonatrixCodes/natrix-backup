# Remote hosting — run Hermes on one machine, use it from another

Use when the user wants the agent hosted on machine A (laptop, homelab, VPS) but
driven from machine B's desktop app, or wants to reach a host over SSH.

## The pieces
- **Host backend:** `hermes serve` — the JSON-RPC/WebSocket gateway the desktop app and
  remote clients dial. Headless; never opens a browser. Default `127.0.0.1:9119`
  (`--port`, `--host`; also `--status`, `--stop`, `--isolated`, `--ssh-session-token-file`).
- **Client registry:** the desktop app's Settings → Gateways page holds every backend —
  Local, Remote gateway (HTTP(S)), SSH, Hermes Cloud. Registered gateways stay connected
  and appear as collapsible sections in the Sessions sidebar, grouped by gateway then profile.

## Choosing a connection kind
| Kind | Use | Auth |
|---|---|---|
| SSH | Default. LAN or internet, no ports opened, works through NAT | SSH key; the app adopts a dashboard token over the tunnel |
| Remote gateway | Same LAN / Tailscale, always-on, lowest latency | Session token, or OAuth via Nous Portal |
| Hermes Cloud | Hosted instance | Portal sign-in |

Add one via Settings → Gateways → Add connection (or the plug button at the right end of the
sidebar profile rail, or Cmd/Ctrl+K → "Gateways"). **Test** probes both the HTTP and
WebSocket legs — a pass means chat really works, not just that the host pinged.

## Host prep — Windows: get a shell before anything else
Driving an RDP session with GUI automation is unreliable (mouse clicks land, synthetic
keyboard input does not reliably reach the remote console — see
`references/remote-host-provisioning.md` in the `natrix-os-backup` skill), so make
the host reachable by SSH first. In an **Administrator PowerShell** on the host, install the
OpenSSH Server optional capability, start it, and open its firewall port:

```powershell
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Start-Service sshd
Set-Service -Name sshd -StartupType Automatic
New-NetFirewallRule -Name sshd -DisplayName 'OpenSSH Server (sshd)' -Enabled True -Direction Inbound -Protocol TCP -Action Allow -LocalPort 22 -ErrorAction SilentlyContinue
```

If the capability name errors, use Settings → System → Optional features → Add a feature →
**OpenSSH Server**. Configure the server for key-based logon with a client-generated ed25519
public key (administrator accounts read it from the authorized-keys file under `ProgramData\ssh`,
whose ACL must grant only Administrators and SYSTEM; other accounts use their profile's `.ssh`
directory). Confirm the port answers with a TCP probe before copying anything, then move the
backup repo over `scp`/`sftp` instead of driving the GUI.

## Procedure — SSH host (recommended)
1. Host: install Hermes, restore the profile, run `hermes serve`. The desktop app's SSH mode
   can also start it for you (`hermes gateway attach --start --json`).
2. Client: Add connection → SSH → `user@host[:port]`, plus the optional remote `hermes` path.
   Save, then Test.
3. Host-side check: `hermes gateway tickets --probe --json` reports the ticket purposes;
   `--serve --json` is the long-lived channel a client uses.

## Procedure — Remote gateway (LAN / Tailscale)
1. Host: `hermes serve --host <lan-ip> --port 9119`.
2. Client: Add connection → Remote gateway → `http://host:9119`, auth = session token or OAuth.

## Pitfalls
- **Never expose a bare public bind.** `--insecure` is deprecated and a no-op: a non-loopback
  bind always requires an auth provider (password or OAuth). Loopback + SSH tunnel (or
  Tailscale) is the safe pattern.
- **Host-local services stay on the host.** TTS (e.g. OmniVoice on `127.0.0.1:8767`), local
  LLM runtimes (Ollama on `:11435`) and any dashboard on `:8765` are loopback on the host —
  audio plays there unless those ports are tunneled too.
- **Tools act on the host's filesystem.** A remote session's file paths, MCP servers and
  plugins resolve on the host, not the client.
- **Verify host state by effect, not by reading the screen.** A TCP probe for the port you
  just opened, or a tiny HTTP listener on the controlling PC that the host fetches, proves a
  command actually ran — reading remote pixels is unreliable.
- **The host must be awake.** If it sleeps or shuts down, the client's agent goes with it.
- **Restoring a host is cheap:** clone the backup repo and run `restore/restore.ps1` (see the
  `natrix-os-backup` skill) — a new machine becomes a working clone.
