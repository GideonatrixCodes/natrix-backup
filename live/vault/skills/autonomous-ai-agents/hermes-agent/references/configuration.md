# Configuration, Toolsets & Voice

Edit with `hermes config edit` or `hermes config set section.key value`.
Full reference: https://hermes-agent.nousresearch.com/docs/user-guide/configuration

### Config Sections (most-used keys)

| Section | Key options |
|---------|-------------|
| `model` | `default`, `provider`, `base_url`, `api_key`, `context_length`, `aliases` |
| `agent` | `max_turns` (90), `tool_use_enforcement`, `service_tier`, `verify_on_stop` |
| `terminal` | `backend` (local/docker/ssh/modal/daytona/vercel_sandbox, or a plugin backend like singularity), `cwd`, `timeout` (180) |
| `compression` | `enabled`, `threshold` (0.50), `target_ratio` (0.20) |
| `auxiliary` | side-task routes: `vision`, `compression`, `title_generation`, `mcp`, `approval`, `review`, `triage_specifier`; each takes `provider` (auto/main/openrouter/nous/custom), `model`, `base_url`, `api_key`, `timeout`, `fallback_chain` |
| `display` | `skin`, `interface` (cli/tui), `language`, `show_reasoning`, `show_cost`, `pet` |
| `approvals` | `mode` (smart/manual/off), `timeout`, `cron_mode` |
| `stt` | `enabled`, `provider` (local/groq/openai/mistral/elevenlabs/deepinfra) |
| `tts` | `provider` (edge/elevenlabs/openai/minimax/mistral/neutts/gemini/piper/kittentts/deepinfra/xai) |
| `memory` | `memory_enabled`, `user_profile_enabled`, `provider`, `write_approval` |
| `security` | `redact_secrets`, `website_blocklist` |
| `browser` | `headed` (false), `engine` (auto/lightpanda), `executable_path` ("" = auto-detect Chromium), `user_data_dir` ("" = fresh ephemeral profile per session), `chromium_args` ([]), `command_timeout` (Chromium launch timeout floor), `cloud_provider`, `cdp_url`, `use_real_profile` |
| `delegation` | `model`, `provider`, `max_concurrent_children`, `max_iterations` (50), `max_spawn_depth` |
| `checkpoints` | `enabled`, `max_snapshots` (50) |
| `curator` | `enabled`, `consolidate` (false, opt-in aux-model consolidation), `interval_hours`, `stale_after_days` |

`hermes config check` reports sections missing from an older config.
`auxiliary.*` routes default to `auto` = ride the main provider/model, so a
rate-limited main model throttles every side task; see `references/troubleshooting.md`
for the diagnosis and the per-task route/fallback fix.

### Install locations & relocating them

Hub skill installs land in `$HERMES_HOME/skills`, agent/user plugins in `$HERMES_HOME/plugins`, desktop UI plugins in `$HERMES_HOME/desktop-plugins`. These roots are hardcoded — no config key moves them. `skills.create_dir` only redirects **agent-created** skills (skill_manage); hub installs (`hermes skills install`) still write to the local skills dir. To physically relocate installs (e.g. into a synced vault or second drive): move the existing contents first, then junction/symlink the Hermes dir to the new location — the hub lockfile `skills/.hub` must move with the skills or install provenance/update tracking breaks. Windows recipe and pitfalls: `references/windows-quirks.md` → Redirecting Hermes directories.

### Toolsets

Enable/disable via `hermes tools` (interactive) or `hermes tools enable/disable NAME`.
Full enumeration: `TOOLSETS` dict in `toolsets.py` (`_HERMES_CORE_TOOLS` is the default bundle most platforms inherit).

| Toolset | What it provides |
|---------|-----------------|
| `web` / `search` | Web search + extraction / search-only subset |
| `browser` | `browser_exec` (Python CDP helpers), `browser_cdp`, `browser_dialog`, `browser_vault` — local Chromium, a cloud provider, or `/browser connect`. Disable this toolset to turn browsing off |
| `terminal` | Shell commands and process management |
| `file` | File read/write/search/patch |
| `code_execution` | Sandboxed Python execution |
| `coding` | Code-editing helpers (LSP-backed) |
| `computer_use` | Desktop GUI control (cua-driver) |
| `vision` | Image analysis |
| `image_gen` | Image generation and image-to-image editing |
| `video` / `video_gen` | Video analysis / video generation |
| `x_search` | X (Twitter) search (X OAuth or API key) |
| `tts` | Text-to-speech |
| `skills` | Skill browsing and management |
| `memory` | Persistent cross-session memory |
| `session_search` | Search past conversations |
| `context_engine` | Pluggable context-engine hooks |
| `project` | Named multi-folder workspace tools |
| `delegation` | Subagent task delegation |
| `cronjob` | Scheduled task management |
| `clarify` | Ask user clarifying questions |
| `todo` | In-session task planning |
| `kanban` | Multi-agent work-queue tools (gated to workers) |
| `debugging` | Extra introspection tools (off by default) |
| `safe` | Minimal low-risk toolset for locked-down sessions |
| `discord`, `discord_admin`, `feishu_doc`, `feishu_drive` | Service integrations (gated on their credentials). `homeassistant` (`ha_*` tools), `spotify` (`spotify_*` tools) and `yuanbao` (`yb_*` tools) are not built in: they come from the `homeassistant` / `spotify` / `yuanbao` catalog plugins (`hermes plugins install <name>`) |

Camofox is no longer built in: `hermes plugins install camofox` adds it as the `camofox` toolset with its own browser tools. Existing Camofox setups are migrated automatically on `hermes update`.

Tool changes take effect on `/reset` (new session) — never mid-conversation, to preserve prompt caching.

## Voice

### STT (Voice → Text)

Voice messages from messaging platforms are auto-transcribed.

```yaml
stt:
  enabled: true
  provider: local   # local (faster-whisper, free) | groq | openai | mistral | elevenlabs | deepinfra
  local:
    model: base     # tiny, base, small, medium, large-v3, turbo
```

Auto-detect priority: local faster-whisper (`python -c "import pm; pm.sync_venv(['stt-whisper'], explicit=True)"`) → Groq (`GROQ_API_KEY`, free tier) → OpenAI (`VOICE_TOOLS_OPENAI_KEY`) → Mistral Voxtral (`MISTRAL_API_KEY`).

### TTS (Text → Voice)

| Provider | Env var | Free? |
|----------|---------|-------|
| Edge TTS (default) | None | Yes |
| ElevenLabs | `ELEVENLABS_API_KEY` | Free tier |
| OpenAI | `VOICE_TOOLS_OPENAI_KEY` | Paid |
| MiniMax | `MINIMAX_API_KEY` | Paid |
| Mistral | `MISTRAL_API_KEY` | Paid |
| Gemini | `GOOGLE_API_KEY` | Free tier |
| NeuTTS / Piper / KittenTTS (local) | None | Free |

Voice commands: `/voice on` (voice-to-voice), `/voice tts` (always voice), `/voice off`.

### Wake word (hands-free assistant)

`wake_word.enabled: true` starts an on-device listener (CLI/TUI/desktop); saying the
phrase opens a fresh voice session and records one utterance. Detection is local —
no audio leaves the machine until a command is spoken. Keys: `wake_word.provider`
(auto tries openWakeWord → sherpa → Porcupine), `phrase`, `sensitivity`,
`input_device`, `capture` (auto/local/client — the desktop uses client capture when
the backend has no mic). Off by default; `/wake on` / `/wake off` toggle it.

- To wake on a CUSTOM word like "jarvis": use Porcupine — `wake_word.provider:
  porcupine`, `wake_word.porcupine.keyword: jarvis` (a built-in keyword) — with a
  free `PORCUPINE_ACCESS_KEY` from console.picovoice.ai. openWakeWord's `phrase` is
  only a display label: changing it does NOT change what is detected; a custom
  openWakeWord phrase needs a trained custom model.
- Free / no-key default: openWakeWord with the bundled `hey_hermes` model.
- Set values with `hermes config set wake_word.enabled true` etc. (never hand-edit
  config.yaml). Voice/wake/persona changes load on a NEW session or app restart,
  never mid-chat.

### Verify voice, don't assume it

- Prove TTS by generating real audio with the `text_to_speech` tool and delivering
  the file — a config value alone is not proof the voice works. Pick the voice via
  `tts.edge.voice` (e.g. `en-GB-RyanNeural` for a British male).
- With a text-only main model, multimodal input still works via routing: images
  through `auxiliary.vision`, audio through STT, video via the video toolset — not
  one native multimodal model. Say so plainly rather than overclaiming.
