# SECRETS — what you must re-enter after a restore

Nothing in this file is committed. `.env` and `auth.json` are **never** backed up, by design.

## 1. `%LOCALAPPDATA%\hermes\.env`

API keys for the providers you use. Only the ones you actually need — Hermes reads them lazily.

```bash
# example — fill in your own values, never commit this file
NVIDIA_API_KEY=...
OPENROUTER_API_KEY=...
ANTHROPIC_API_KEY=...
ZAI_API_KEY=...
KIMI_API_KEY=...
MINIMAX_API_KEY=...
```

Check which keys your current install uses (names only):

```powershell
Select-String -Path "$env:LOCALAPPDATA\hermes\.env" -Pattern '^[A-Z0-9_]+=' |
  ForEach-Object { ($_ -split '=')[0] }
```

## 2. OAuth logins (`auth.json` — not backed up)

```powershell
hermes auth login        # Nous Portal
hermes model             # re-pick default model + provider
```

## 3. Per-profile `.env` files

`profiles\<bot>\.env` exist for some bots. Re-create them the same way if you use those keys.

## 4. Third-party credentials that live outside Hermes

|Service|Where it lives|How to restore|
|---|---|---|
|GitHub|Windows Credential Manager (`git-credential-manager`)|`git-credential-manager github login`|
|Google Drive (rclone)|`%APPDATA%\rclone\rclone.conf`|**not** in this repo — copy it from the old machine or run `rclone config` again|
|OmniVoice / NatrixForge|local to those projects|not part of the Hermes backup|

> rclone's config holds your Drive OAuth token. It is deliberately excluded from the repo.
> On a new machine: `rclone config` → new remote `gdrive` → same folder `JarvisBackup`.
