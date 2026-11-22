# Provisioning a second host machine over Remote Desktop

Use when a second Windows box (the laptop at `192.168.0.7`) must become a Hermes host, driven from this PC over RDP.

## 1. Recon before touching anything
- Port-scan the target: `for p in 22 3389 8642 9119 8765 8767 8768 11435; do timeout 3 bash -c "echo > /dev/tcp/<ip>/$p" 2>/dev/null && echo "OPEN $p" || echo "closed $p"; done`
- Identify hostname, account, Windows version, whether Hermes or `hermes serve` already runs.
- A target with only 3389 open needs OpenSSH Server (or a Remote-gateway bind) before it can be driven non-interactively.
- **Confirm the execution host first.** `hostname`, the LAN IP and the listening-port set say which box your tools run on. A remote Desktop app linked as a *remote-gateway* client mirrors this host's session, so identical chat and terminal content on the remote screen is not evidence the agent runs there — and that link is client -> host, so it never yields shell access to the remote box.

## 2. The RDP input ladder — verify the channel before you build on it
1. Mouse clicks into the session land: Start menu, window focus, launching apps all work.
2. Synthetic keyboard injection (background PostMessage or foreground SendInput) does **not** reliably reach the remote console. `focus_app(..., raise_window=true)` makes the RDP window foreground and still does not fix it.
3. **Probe with one character before planning anything.** If a single keystroke does not land, stop — do not retry the same injection in a loop and do not design a multi-step install on top of it.
4. Escalate to the user: their own physical keyboard through RDP works. Hand them short commands to type, or ask them to complete the UAC prompt.
5. UAC needs the user's admin credentials. Never type, echo, or accept a password — ask the user to finish the prompt themselves.

## 3. Getting a command onto the remote box
- A multi-line paste into a console mangles quotes and leaves a `>>` continuation prompt. Clear it with Ctrl+C.
- Package a script as one quote-free line: base64 of the UTF-16LE text, run as `powershell -EncodedCommand <b64>`.
  `$t=[IO.File]::ReadAllText($f); $b=[Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($t)); Set-Clipboard -Value "powershell -EncodedCommand $b"`
  Verify the round-trip locally (decode the clipboard and compare) before handing it over.
- RDP clipboard redirection is not dependable for long payloads. Treat a paste that "did nothing" as a channel failure, not a syntax error.

## 4. Verify remote state by effect, never by reading the screen
Reading remote pixels is unreliable for text. Prove outcomes instead:
- **Port probe** from this PC after enabling a service.
- **Call-back listener:** run a tiny HTTP server here and have the remote fetch a URL — a hit in the log proves both LAN reachability and that a command actually ran.
- **Detectable effects:** a command that opens a known window or writes a file you can observe.

## 5. Install Hermes on the second machine (Windows)
Official one-liner; no admin needed, installs to `%LOCALAPPDATA%\hermes\` and adds `hermes` to the user PATH:

```powershell
& ([scriptblock]::Create((irm https://hermes-agent.nousresearch.com/install.ps1))) -NonInteractive -Channel main
```

`-NonInteractive` skips the interactive model setup — deliberate when the real config is arriving from the backup restore. Then open a **new** terminal and check `hermes --version`.

## 6. Order of operations
1. Recon: ports, identity, internet access.
2. Install Hermes.
3. Get the backup repo onto the box (LAN transfer or clone) and restore, adapting `restore/restore.ps1` destinations first.
4. `hermes serve`, then register the box in the Desktop app here as an SSH or Remote-gateway connection.

## Pitfalls
- `hermes serve --insecure` is a no-op; a public bind always requires an auth provider. Prefer loopback + SSH tunnel.
- `restore/restore.ps1` hardcodes this machine's roots and junctions — adapt before running it elsewhere.
- `netsh advfirewall firewall add rule` needs elevation **on whichever box you run it on** — expect a UAC prompt for the user, since the agent's shell is not elevated. The controlling PC's firewall must also allow inbound (domain/private/public are ON by default) before a call-back listener can be reached from the target.
