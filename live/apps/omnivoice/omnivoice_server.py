"""Persistent OmniVoice TTS server for Hermes (Jarvis voice).

Loads the model ONCE and keeps it hot on the GPU, so per-sentence synthesis is
fast. Hermes' command provider calls omnivoice_client.py, which POSTs here.

Run:  D:/OmniVoice/.venv/Scripts/python.exe D:/OmniVoice/omnivoice_server.py
Endpoints:
  GET  /health -> {"ok": true, ...}
  POST /tts    -> body {"text","voice"} ; returns WAV bytes (24 kHz mono)
"""
import os, io, json, threading
os.environ["HF_HUB_DISABLE_SYMLINKS"] = "1"
import torch
import soundfile as sf
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from omnivoice import OmniVoice

MODEL_ID = "k2-fsa/OmniVoice"
PORT = 8767
NUM_STEP = 32  # 32 = higher quality / less robotic (16 was fast but thin)
DEFAULT_VOICE = "narrator"
VOICE_PRESETS = {
    "narrator":         "male, middle-aged, low pitch, british accent",
    "british_male":     "male, young adult, moderate pitch, british accent",
    "british_female":   "female, young adult, moderate pitch, british accent",
    "deep_male":        "male, middle-aged, very low pitch, american accent",
    "assistant_male":   "male, young adult, moderate pitch, american accent",
    "assistant_female": "female, young adult, moderate pitch, american accent",
    "storyteller":      "female, middle-aged, moderate pitch, british accent",
    "elder_male":       "male, elderly, low pitch, american accent",
    "whisper_male":     "male, young adult, moderate pitch, whisper, american accent",
    "hype":             "male, young adult, high pitch, american accent",
}
# Per-voice speaking rate (>1.0 = faster). Hype talks ~12% quicker for energy.
VOICE_SPEED = {"hype": 1.12}

_lock = threading.Lock()
print("[omnivoice-server] loading model (once)...", flush=True)
model = OmniVoice.from_pretrained(MODEL_ID, device_map="cuda:0", dtype=torch.float16)
SR = model.sampling_rate
print(f"[omnivoice-server] ready on 127.0.0.1:{PORT} (sr={SR}, default={DEFAULT_VOICE})", flush=True)


def resolve_voice(v):
    if not v:
        return VOICE_PRESETS[DEFAULT_VOICE]
    return VOICE_PRESETS.get(v, v)  # preset name or raw instruct string


class Handler(BaseHTTPRequestHandler):
    def _send(self, code, body, ctype):
        data = body if isinstance(body, bytes) else body.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/health":
            self._send(200, json.dumps({"ok": True, "default_voice": DEFAULT_VOICE,
                                        "voices": list(VOICE_PRESETS)}), "application/json")
        else:
            self._send(404, "not found", "text/plain")

    def do_POST(self):
        if self.path != "/tts":
            self._send(404, "not found", "text/plain"); return
        try:
            n = int(self.headers.get("Content-Length", 0))
            req = json.loads(self.rfile.read(n) or b"{}")
            text = (req.get("text") or "").strip()
            voice = req.get("voice") or DEFAULT_VOICE
            if not text:
                self._send(400, "empty text", "text/plain"); return
            with _lock:  # model.generate is not thread-safe; serialize
                import time as _t
                _t0 = _t.time()
                audio = model.generate(text=text, instruct=resolve_voice(voice), num_step=NUM_STEP,
                                       speed=VOICE_SPEED.get(voice, 1.0))[0]
                print(f"[omnivoice-server] gen {len(audio)/SR:.2f}s audio in {_t.time()-_t0:.2f}s (voice={voice})", flush=True)
            buf = io.BytesIO()
            sf.write(buf, audio, SR, format="WAV")
            self._send(200, buf.getvalue(), "audio/wav")
        except Exception as e:  # noqa: BLE001
            self._send(500, f"{type(e).__name__}: {e}", "text/plain")

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
