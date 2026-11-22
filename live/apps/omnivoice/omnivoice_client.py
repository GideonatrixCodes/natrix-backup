"""Hermes command-provider client for the persistent OmniVoice server.

Reads text (from --text_path or --text), POSTs to the local OmniVoice server,
and writes the returned WAV to --output. Stdlib only (no model load here).

Hermes placeholders: {input_path}/{text_path}, {output_path}, {voice}, {format}.
"""
import argparse
import json
import sys
import urllib.request


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--text_path", default="")
    p.add_argument("--text", default="")
    p.add_argument("--output", required=True)
    p.add_argument("--voice", default="narrator")
    p.add_argument("--format", default="wav")
    p.add_argument("--server", default="http://127.0.0.1:8767")
    a = p.parse_args()

    text = a.text
    if not text and a.text_path:
        with open(a.text_path, encoding="utf-8") as f:
            text = f.read().strip()
    if not text:
        print("no text provided", file=sys.stderr)
        return 1

    req = urllib.request.Request(
        a.server + "/tts",
        data=json.dumps({"text": text, "voice": a.voice}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            audio = r.read()
    except Exception as e:  # noqa: BLE001
        print(f"omnivoice server error: {e}", file=sys.stderr)
        return 1
    if not audio:
        print("empty audio from server", file=sys.stderr)
        return 1
    with open(a.output, "wb") as f:
        f.write(audio)
    print(f"Generated {a.output} ({len(audio)} bytes)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
