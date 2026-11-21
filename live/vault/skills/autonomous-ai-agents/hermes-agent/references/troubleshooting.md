# Troubleshooting

### Voice not working
1. Check `stt.enabled: true` in config.yaml
2. Verify provider: `python -c "import pm; pm.sync_venv(['stt-whisper'], explicit=True)"` or set API key
3. In gateway: `/restart`. In CLI: exit and relaunch.

### Tool not available
1. `hermes tools` — check if toolset is enabled for your platform
2. Some tools need env vars (check `.env`)
3. `/reset` after enabling tools

### Model/provider issues
1. `hermes doctor` — check config and dependencies
2. `hermes auth` — re-authenticate OAuth providers (or `hermes auth add <provider>`)
3. Check `.env` has the right API key
4. **GitHub Copilot** (`copilot` / `copilot-acp`) lives in the `github-copilot` labs plugin (`hermes plugins install github-copilot`); sign in with `hermes auth add copilot` — `gh` CLI logins are not read.

### Changes not taking effect
- **Tools/skills:** `/reset` starts a new session with updated toolset
- **Config changes:** In gateway: `/restart`. In CLI: exit and relaunch.
- **Code changes:** Restart the CLI or gateway process

### web_extract shows a stale page (result caching)
`web_search`/`web_extract` cache results for 20 minutes (PR #94618) — a
repeat fetch of the same URL within the TTL is served from cache, which
can look like "my website changes aren't showing up."

Automatic carveouts (always fetched live, never cached):
- localhost / 127.0.0.1 / `*.local` / `*.localhost` / single-label LAN
  hostnames / private + link-local IP ranges (dev servers, hot-reload
  builds, chat-GUI artifact previews)
- URLs matched by `security.website_blocklist`
- failed responses and keyless-rescue-served responses

Developing a site tested over the PUBLIC internet (Vercel/Netlify
preview, ngrok/cloudflared tunnel, staging domain)? Public DNS isn't
auto-carved-out — list the host in config.yaml:

```yaml
web:
  cache_exempt_hosts:      # always fetched live; effective immediately
    - mysite.vercel.app
    - "*.ngrok-free.app"
    - mysite.dev           # suffix match: also covers preview.mysite.dev
```

Blunt instruments: `web.cache_ttl_minutes: 1` (min) or
`web.cache_enabled: false` disables both caches entirely.

### Skills not showing
1. `hermes skills list` — verify installed
2. `hermes skills config` — check platform enablement
3. Load explicitly: `hermes -s name` (or the skill's own `/<name>` slash command)

### Gateway issues
Check logs first:
```bash
grep -i "failed to send\|error" ~/.hermes/logs/gateway.log | tail -20
```

Common gateway problems:
- **Gateway dies on SSH logout**: Enable linger: `sudo loginctl enable-linger $USER`
- **Gateway dies on WSL2 close**: WSL2 requires `systemd=true` in `/etc/wsl.conf` for systemd services to work. Without it, gateway falls back to `nohup` (dies when session closes).
- **Gateway crash loop**: Reset the failed state: `systemctl --user reset-failed hermes-gateway`

### Platform-specific issues
- **Discord bot silent**: Must enable **Message Content Intent** in Bot → Privileged Gateway Intents.
- **Slack bot only works in DMs**: Must subscribe to `message.channels` event. Without it, the bot ignores public channels.
- **Windows-specific issues** (`Alt+Enter` newline, WinError 10106, UTF-8 BOM config, line endings): see `references/windows-quirks.md`.

### Auxiliary tasks failing / throttling (vision, compression, title generation)

`auxiliary.<task>.provider: auto` (the default) sends the side task to the **main**
provider + main model, not to an independent backend. When the main model is a
free-tier endpoint, its fair-share 429 bench takes the aux task down with it and
the task is skipped with a warning — which looks like "vision is broken" rather
than "the main model is rate-limited".

Diagnose from logs, then reproduce live:
```bash
grep -i "429\|auxiliary" ~/.hermes/logs/errors.log | tail -30
```
A successful call once does not clear the diagnosis: free-tier throttles open and
close with capacity. Prove the current state with a real tool call (e.g.
`vision_analyze` on a generated image) instead of trusting an old log window.

Fix by moving the task off the throttled pool — give it a route you control:
```bash
# Local OpenAI-compatible server (no per-call quota; the only truly unlimited route)
hermes config set auxiliary.vision.provider custom
hermes config set auxiliary.vision.model <local-model>
hermes config set auxiliary.vision.base_url http://127.0.0.1:11434/v1
hermes config set auxiliary.vision.api_key ollama        # placeholder for local servers
hermes config set auxiliary.vision.timeout 300          # local inference can beat the 120s default
```
Or declare a cross-provider chain so the task fails over instead of dying:
```yaml
auxiliary:
  vision:
    provider: auto
    fallback_chain:
      - provider: openrouter
        model: <vision-model>
```

Pitfalls:
- **Never build a fallback chain from the same provider/SKU that just failed.**
  Same-provider free entries are skipped, so the chain resolves to nothing and the
  "no fallback_chain / fallback_providers is configured" warning still fires even
  though top-level `fallback_providers` is present. Verify what the chain resolves
  to with `hermes fallback check --live` before relying on it.
- **`hermes config set <section>.<key>.api_key <value>` writes the secret to `.env`**
  under an env-var name derived from the key path and leaves a `${...}` reference
  in config.yaml. Use it; never paste a literal key into config.yaml.
- Per-task settings load at call time, so they apply without a restart; the main
  chat model stays on its own (possibly throttled) route.

### "Reset permissions" / auto-approving everything
See `references/security-privacy.md` — wipe the "Always allow" stores, don't touch yolo mode.

