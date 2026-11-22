#!/usr/bin/env python3
"""OmniVoice CLI for Hermes command provider.

Usage:
    python omnivoice_hermes_cli.py --text "Hello" --output output.mp3 --voice assistant_female

Placeholders supported by Hermes:
    {input_path} / {text_path} - path to text file
    {output_path}              - output audio file
    {format}                   - output format (mp3, wav, etc.)
    {voice}                    - voice preset name
    {model}                    - model name (unused, for compat)
    {speed}                    - playback speed multiplier
"""
import os
import sys
import argparse
import uuid

os.environ['HF_HUB_DISABLE_SYMLINKS'] = '1'

import torch
import soundfile as sf
from omnivoice import OmniVoice

VOICE_PRESETS = {
    "assistant_female":      "female, young adult, moderate pitch, american accent",
    "assistant_male":        "male, young adult, moderate pitch, american accent",
    "british_female":        "female, young adult, moderate pitch, british accent",
    "british_male":          "male, young adult, moderate pitch, british accent",
    "australian_female":     "female, young adult, moderate pitch, australian accent",
    "indian_female":         "female, young adult, moderate pitch, indian accent",
    "indian_male":           "male, young adult, moderate pitch, indian accent",
    "elder_female":          "female, elderly, low pitch, american accent",
    "elder_male":            "male, elderly, low pitch, american accent",
    "child_female":          "female, child, high pitch, american accent",
    "child_male":            "male, child, high pitch, american accent",
    "teenager_female":       "female, teenager, moderate pitch, american accent",
    "teenager_male":         "male, teenager, moderate pitch, american accent",
    "whisper_female":        "female, young adult, moderate pitch, whisper, american accent",
    "whisper_male":          "male, young adult, moderate pitch, whisper, american accent",
    "deep_male":             "male, middle-aged, very low pitch, american accent",
    "high_female":           "female, young adult, very high pitch, american accent",
    "narrator":              "male, middle-aged, low pitch, british accent",
    "storyteller":           "female, middle-aged, moderate pitch, british accent",
    "chinese_female":        "女，青年，中音调，普通话",
    "chinese_male":          "男，青年，中音调，普通话",
    "sichuan_female":        "女，青年，中音调，四川话",
    "sichuan_male":          "男，青年，中音调，四川话",
    "cantonese_female":      "女，青年，中音调，粤语",
    "cantonese_male":        "男，青年，中音调，粤语",
    "northeast_female":      "女，青年，中音调，东北话",
    "northeast_male":        "男，青年，中音调，东北话",
    "shanghai_female":       "女，青年，中音调，上海话",
    "shanghai_male":         "男，青年，中音调，上海话",
}

DEFAULT_VOICE = "assistant_female"
MODEL_ID = "k2-fsa/OmniVoice"


def get_model():
    """Load OmniVoice model (cached globally)."""
    global _model, _sampling_rate
    if '_model' not in globals():
        _model = OmniVoice.from_pretrained(
            MODEL_ID,
            device_map="cuda:0",
            dtype=torch.float16,
        )
        _sampling_rate = _model.sampling_rate
    return _model, _sampling_rate


def resolve_voice(voice: str) -> str:
    """Resolve voice name to instruct string."""
    if not voice:
        return VOICE_PRESETS[DEFAULT_VOICE]
    if voice in VOICE_PRESETS:
        return VOICE_PRESETS[voice]
    # Allow raw instruct strings
    return voice


def main():
    parser = argparse.ArgumentParser(description="OmniVoice TTS for Hermes")
    parser.add_argument("--text", help="Text to synthesize (or use {text_path})")
    parser.add_argument("--output", required=True, help="Output audio file path")
    parser.add_argument("--voice", default="", help="Voice preset name")
    parser.add_argument("--format", default="mp3", help="Output format")
    parser.add_argument("--speed", type=float, default=1.0, help="Playback speed")
    parser.add_argument("--text_path", help="Path to text file (Hermes {input_path})")
    args = parser.parse_args()

    # Read text from file if provided (Hermes uses {input_path}/{text_path})
    text = args.text
    if not text and args.text_path:
        with open(args.text_path, 'r', encoding='utf-8') as f:
            text = f.read().strip()

    if not text:
        print("Error: No text provided", file=sys.stderr)
        return 1

    # Resolve voice
    instruct = resolve_voice(args.voice)

    # Load model
    try:
        model, sr = get_model()
    except Exception as e:
        print(f"Error loading model: {e}", file=sys.stderr)
        return 1

    # Generate
    try:
        audio = model.generate(
            text=text,
            instruct=instruct,
            num_step=32,
        )
    except Exception as e:
        print(f"Error generating speech: {e}", file=sys.stderr)
        return 1

    # Save
    try:
        output_path = args.output
        # Ensure extension matches format
        if not output_path.lower().endswith(f'.{args.format}'):
            output_path = os.path.splitext(output_path)[0] + f'.{args.format}'

        sf.write(output_path, audio[0], sr)
        print(f"Generated: {output_path} ({len(audio[0])/sr:.2f}s)")
        return 0
    except Exception as e:
        print(f"Error saving audio: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())