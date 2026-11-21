# Jarvis voice — OmniVoice (local TTS)

Jarvis speaks with **OmniVoice**, a local zero-shot TTS running on the user's GPU.
Do NOT revert to Edge or kill the server without asking. Current voice: raw instruct
`male, young adult, moderate pitch, american accent` (user rejected narrator/storyteller as
flat and the high-pitch `hype` preset as barky; wants high-energy but smooth delivery).

## Architecture (model stays hot; never reload per sentence)
- **Server:** `D:/OmniVoice/omnivoice_server.py` — loads `k2-fsa/OmniVoice` once on
  `cuda:0` (fp16), serves `127.0.0.1:8767`. `GET /health`, `POST /tts {text,voice}` -> WAV.
  `NUM_STEP=16` (fast). ~real-time on RTX 3060 (≈5s audio in ≈5.5s). Thread-locked generate.
- **Watchdog / auto-start:** `D:/OmniVoice/omnivoice_watchdog.py` restarts the server if
  `:8767/health` is down; launched hidden at logon by
  `C:/Users/GideoNatrix/AppData/Roaming/Microsoft/Windows/Start Menu/Programs/Startup/OmniVoice.vbs`.
- **Client (Hermes command provider):** `D:/OmniVoice/omnivoice_client.py` reads `{input_path}`,
  POSTs to the server, writes `{output_path}`. Stdlib only.
- **Model env:** `D:/OmniVoice/.venv` (torch 2.8.0+cu128). SEPARATE from Hermes' signed
  payload — never pip-install into Hermes; the server/client run in this venv.

## Hermes config (already set)
```
tts.provider: omnivoice
tts.providers.omnivoice:
  type: command
  command: '"D:/OmniVoice/.venv/Scripts/python.exe" "D:/OmniVoice/omnivoice_client.py" --text_path {input_path} --output {output_path} --voice {voice} --format {format}'
  voice: male, young adult, moderate pitch, american accent
  format: wav
  voice_compatible: true
  timeout: 120
```
(`hermes config get tts.providers.omnivoice` warns "not a recognized key" — that is benign
schema validation; the runtime reads `tts.providers.<name>` per `tools/tts_command_provider.py`.)

## Verify (run these, don't guess)
```
curl -s http://127.0.0.1:8767/health          # {"ok":true,...}
```
Then `text_to_speech` tool must report `provider: omnivoice`. If it reports `edge`, the
config/provider was changed — restore it.

## Repair
- Voice silent/failing: check `:8767/health`. Watchdog auto-restarts within ~15s. Manual:
  `D:/OmniVoice/.venv/Scripts/python.exe D:/OmniVoice/omnivoice_server.py` (log: `D:/OmniVoice/server.log`).
- After reboot the Startup .vbs relaunches the watchdog. To start now: run the .vbs via `wscript`.
- Voice presets in `omnivoice_server.py` (`narrator`, `british_male`, `deep_male`, `hype`, ...).
  Change voice via `hermes config set tts.providers.omnivoice.voice <name-or-instruct> --force`
  (key not in CLI registry). Raw instruct strings pass through the server and use speed 1.0.
  OmniVoice instruct supports ONLY gender/age/pitch/whisper/accent — no emotion attrs; energy
  comes from pitch+age+speed+punchy text. `VOICE_SPEED` map sets per-preset rate (`hype`: 1.12).
- Server code edits need a restart: kill the server PID (`taskkill /PID <pid> /F` — single
  slash in git-bash, double slash fails), watchdog relaunches within ~15s, model load ~60s;
  poll `/health` until the new preset appears. Ask before killing.
- Mid-chat voice swaps: `text_to_speech` tool and gateway auto-TTS re-read config per call
  (`tts_tool._load_tts_config`), but the desktop live voice session applies voice changes on
  a NEW session/app restart. If the user still hears the old voice mid-chat, tell them to
  start a fresh voice session — don't keep re-switching config.

## Speed
`NUM_STEP=16` ≈ real-time; higher quality = `NUM_STEP=32` (~2x slower). FlashInfer
(`apply_flashinfer`) would give ~2–2.9x, but its prebuilt `flashinfer-jit-cache` wheels are
Linux-only (no `win_amd64`), so the standard install fails on Windows — don't burn time
retrying it; keep `NUM_STEP=16` unless a source/JIT build with the full CUDA toolkit is set up.

## Dashboard mic — local Whisper STT (Brave-proof)
The Talk mic must NOT use the browser Web Speech API — Brave blocks its network speech
service and it fails with "Mic error: network". Record with `MediaRecorder` (getUserMedia)
and POST the raw audio blob to the dashboard's `/jarvis-stt`, which transcribes with **local
faster-whisper** (offline, works in Brave). Endpoint lives in `jarvis-network/server.py`, runs
in the OmniVoice venv: accept raw bytes (webm/opus or wav) -> temp file ->
`WhisperModel.transcribe(path, language="en", vad_filter=True)` -> `{text}`. Frontend: tap mic
to record, tap again to stop -> transcribe -> fill input -> send.
- **PyAV pin:** faster-whisper's `decode_audio` calls `av.open(..., metadata_errors=...)`;
  newer PyAV dropped that kwarg (`open() got an unexpected keyword argument 'metadata_errors'`).
  Pin a PyAV that still accepts it (e.g. `av==12.3.0`). Stop the server before reinstalling — a
  running process locks `av.libs/*.dll` and uv fails with "Access denied".
- **cuBLAS on Windows:** ctranslate2 needs `cublas64_12.dll` on the DLL search path. Before
  loading the model, `os.add_dll_directory(str(Path(torch.__file__).parent/"lib"))` — torch ships
  the CUDA 12 DLLs. Without it, transcribe fails "Library cublas64_12.dll not found".
- **Pre-warm:** Whisper turbo takes ~40s to load on the RTX 3060. Start a daemon thread calling
  the loader at server startup so the first mic request is ~1s. Lazy-load once into a module
  global; fall back to `device="cpu", compute_type="int8"` if the CUDA load fails.
- **Verify without a mic:** synthesize a sentence via OmniVoice `/tts` to a WAV, then
  `curl -X POST :8768/jarvis-stt --data-binary @file.wav` and confirm the text returns.

## Related voice config (Jarvis interface)
- STT local Whisper `stt.local.model=turbo`; `voice.submit_mode=draft` (see transcript before send);
  `voice.auto_tts=true` (speak replies live, text+audio together); wake word enabled.
- Persona + honesty charter live in `$HERMES_HOME/SOUL.md`.
