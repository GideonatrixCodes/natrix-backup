# Voice / multimodal assistant setup (Jarvis-style)

Procedure for turning Hermes into a speak-to-it build partner, and for wiring a
local GPU TTS model in as the voice. Config keys live in `configuration.md`;
this file is the workflow + the pitfalls that cost time. All voice/config
changes load on a **new session / app restart**, never mid-chat.

## 1. Voice pipeline config (in order)

1. **Accuracy first.** `stt.provider=local`, `stt.local.model=turbo`. The default
   `base` Whisper is too small and mishears accents/fast speech — upgrade before
   debugging anything else. Local Whisper runs on the GPU (free).
2. **Let the user see their words.** `voice.submit_mode=draft` puts the transcript
   in the composer to read/edit before Enter; `direct` (default) fires it blind.
3. **Live speech out.** `voice.auto_tts=true` (mode `all`). With speech output on,
   the desktop streams the reply text over the chat socket AND synthesizes audio
   locally per-sentence, so text+audio run together. `auto_tts=false` is why a
   reply reads only after the full text lands.
4. **Hands-free wake.** `wake_word.enabled=true`. Engine `openwakeword` is free
   (default phrase "hey hermes"); `porcupine` has a built-in `jarvis` keyword but
   needs a free `PORCUPINE_ACCESS_KEY`. For openwakeword, `phrase` is a display
   label only — changing the detected phrase needs a custom model or Porcupine.
5. **Persona** goes in `SOUL.md` (see `project-context-files.md`).

Verify by generating audio (`text_to_speech`) and reading the returned `provider`
field — don't assume the config took effect.

## 2. Streaming facts — don't overpromise

- **Live word-by-word STT** (`stt.streaming=true`, partial text in the CLI/TUI
  placeholder + Desktop dictation pill) needs a *streaming-capable* provider
  (e.g. OpenAI live-transcribe). Local Whisper / Groq / Mistral / DeepInfra use
  the file path and transcribe only after you stop.
- **`voice_chat_mode`**: `chained` (default STT→turn→TTS; still supports streaming
  TTS) or `gpt-live` (one full-duplex realtime session, needs OpenAI gpt-live).
- **Streaming TTS** speaks after the first clause (`tts.streaming.min_len`), not
  after full generation. Providers without a chunked API still get per-sentence
  playback, so a batch provider is still conversational.

## 3. Wire a local GPU TTS model as a provider (e.g. OmniVoice)

The model usually lives in its own venv and can't be imported into Hermes's
signed payload. A naive command provider reloads the multi-GB model **per
sentence** — unusable. Use a **persistent server + thin client**:

1. **Server** (run with the model's venv python, background process): load the
   model once at startup; serialize `generate` behind a lock (not thread-safe);
   `POST /tts {text,voice}` → WAV bytes; `GET /health`. Bind `127.0.0.1:<port>`.
2. **Client** (stdlib only, no model load): read the `{input_path}` text file,
   POST to the server, write returned bytes to `{output_path}`.
3. **Config:** `tts.provider=<name>`; then
   `tts.providers.<name>.{type=command, command, voice=<preset>, format=wav,
   voice_compatible=true, timeout=120}`. Command template:
   `"<venv python>" "<client>" --text_path {input_path} --output {output_path} --voice {voice} --format {format}`.
4. **Verify end-to-end:** start server → poll `/health` → run the client once →
   call `text_to_speech` and confirm `provider=<name>`.

## 4. Change or add a voice preset (OmniVoice server)

Voice-design `instruct` accepts ONLY gender, age, pitch, style (whisper), and
accent — there are no emotion/energy attributes. Perceived energy comes from
young age + high pitch + a faster `speed` factor + punchy written text (short
sentences, exclamations, comic timing). Write the reply itself with energy too;
the timbre alone cannot carry humor.

1. Edit the server's `VOICE_PRESETS` (preset name → instruct string). For pace,
   add a `VOICE_SPEED` map and pass `speed=VOICE_SPEED.get(voice, 1.0)` into
   `model.generate` — doing it server-side keeps the client and the config
   command template unchanged.
2. Restart the actual listening process (find the PID by port, not by wrapper).
   If a health-polling watchdog is running, killing the server is enough — it
   relaunches within its poll interval; expect ~1 min for the model reload.
3. Poll `GET /health` until the NEW preset name appears in `voices` — proof the
   new code is loaded, not just that the port answers.
4. `hermes config set tts.providers.<name>.voice <preset> --force`, read the
   config back, then run the client once with `--voice <preset>` (text file and
   output on explicit native scratch paths) and confirm a non-trivial WAV.

Standing preference: this user wants high-energy, humorous, positive,
inspiring delivery — favor bright/fast presets over flat narration. Be plain
that you cannot hear the generated audio yourself; the user's ears are the
final judge, and offer to tune pitch/pace rather than claiming it sounds right.

## Pitfalls

- `hermes config set tts.providers.*` is a custom key → add `--force`. The CLI
  warns "not a recognized config key" but the runtime reads `tts.providers.<name>`.
  Ignore its "Did you mean" suggestion — it can point at a DIFFERENT section
  (e.g. top-level `providers.*` for LLM providers); use `--force` with the exact
  dotted path as it appears in config.yaml.
- Pass text via the `{input_path}` **file**, never inline: on Windows the command
  runs through `cmd /c` and refuses placeholder values containing `& | ^ < > % ! "`.
- Tune synthesis steps for speed (e.g. OmniVoice `num_step` 16 vs 32 ≈ 2×) and
  **measure RTF** (gen seconds ÷ audio seconds) before claiming "real-time".
  RTF≈1 means a ~5s first-sentence lead-in; say so honestly.
- A command provider is **per-sentence batch**, not PCM streaming. For true
  streaming, implement a `TTSProvider` plugin (`streams_pcm`, `stream_sample_rate`,
  `stream()` yielding int16 little-endian mono PCM) — see `agent/tts_provider.py`.
- `soundfile` writes WAV/FLAC/OGG, **not MP3** — use `format=wav`; the gateway
  converts to Opus when `voice_compatible=true`.
- The model server must stay running; it survives session restarts but **not a
  reboot** — set auto-start if always-on voice is required.
- Voice-cloning a real person needs consent; prefer voice **design** (attribute
  presets) for an original voice.
