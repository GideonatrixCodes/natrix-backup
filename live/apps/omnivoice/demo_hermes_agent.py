"""Hermes Agent integration demo for OmniVoice TTS.

Hermes Agent is a wrapper for conversational AI with tool-use capabilities.
This demo shows how to use OmniVoice as a TTS tool in a Hermes Agent pipeline.
"""
import os
os.environ['HF_HUB_DISABLE_SYMLINKS'] = '1'

import torch
from omnivoice import OmniVoice
import soundfile as sf

# Load OmniVoice model
model = OmniVoice.from_pretrained(
    "k2-fsa/OmniVoice",
    device_map="cuda:0",
    dtype=torch.float16,
)

def tts_voice_cloning(text: str, ref_audio: str, ref_text: str, output_path: str):
    """Generate speech using voice cloning."""
    audio = model.generate(
        text=text,
        ref_audio=ref_audio,
        ref_text=ref_text,
        num_step=32,
    )
    sf.write(output_path, audio[0], model.sampling_rate)
    return f"Generated {output_path} ({len(audio[0]) / model.sampling_rate:.2f}s)"

def tts_voice_design(text: str, instruct: str, output_path: str):
    """Generate speech using voice design."""
    audio = model.generate(
        text=text,
        instruct=instruct,
        num_step=32,
    )
    sf.write(output_path, audio[0], model.sampling_rate)
    return f"Generated {output_path} ({len(audio[0]) / model.sampling_rate:.2f}s)"

# Example usage in a Hermes Agent tool
if __name__ == "__main__":
    print("OmniVoice Hermes Agent demo")
    print("Model loaded, sampling rate:", model.sampling_rate)

    # Voice design example (no ref audio needed)
    result = tts_voice_design(
        text="Hello! This is OmniVoice working with Hermes Agent.",
        instruct="female, american accent",
        output_path="hermes_demo.wav"
    )
    print(result)
