"""OmniVoice TTS integration for Hermes Agent.

Provides a simple API to select voices by name and generate speech.
Compatible with any agent framework that can call Python functions.
"""
import os

os.environ['HF_HUB_DISABLE_SYMLINKS'] = '1'

import torch
import soundfile as sf
from omnivoice import OmniVoice


# ─────────────────────────────────────────────────────────────────────────────
# Voice Presets — pick one by name, or define your own
# ─────────────────────────────────────────────────────────────────────────────

VOICE_PRESETS = {
    # English voices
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

    # Chinese voices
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


class OmniVoiceTTS:
    """TTS engine for Hermes Agent."""

    def __init__(
        self,
        model_id: str = "k2-fsa/OmniVoice",
        device_map: str = "cuda:0",
        dtype: torch.dtype = torch.float16,
        default_voice: str = DEFAULT_VOICE,
    ):
        """
        Args:
            model_id: HuggingFace repo or local path
            device_map: "cuda:0", "cpu", "mps", "xpu"
            dtype: torch.float16 (GPU) or torch.float32 (CPU)
            default_voice: fallback voice preset name
        """
        self.model = OmniVoice.from_pretrained(
            model_id,
            device_map=device_map,
            dtype=dtype,
        )
        self.default_voice = default_voice
        self.sampling_rate = self.model.sampling_rate

    def list_voices(self) -> dict:
        """Return all available voice preset names and their instruct strings."""
        return VOICE_PRESETS.copy()

    def get_voice(self, name: str) -> str:
        """Resolve a voice name to an instruct string."""
        if name in VOICE_PRESETS:
            return VOICE_PRESETS[name]
        # Allow raw instruct strings too
        return name

    def speak(
        self,
        text: str,
        voice: str = None,
        output_path: str = None,
        num_step: int = 32,
    ) -> str:
        """
        Generate speech and optionally save to file.

        Args:
            text: Text to synthesize
            voice: Voice preset name (or raw instruct string). Uses default if None.
            output_path: If provided, saves WAV file here. Returns path if saved.
            num_step: Diffusion steps (16=faster, 32=better quality)

        Returns:
            output_path if saved, else the audio array
        """
        instruct = self.get_voice(voice or self.default_voice)

        audio = self.model.generate(
            text=text,
            instruct=instruct,
            num_step=num_step,
        )

        if output_path:
            sf.write(output_path, audio[0], self.sampling_rate)
            return output_path

        return audio[0]

    def speak_streaming(
        self,
        text: str,
        voice: str = None,
        chunk_size: int = 4800,  # ~200ms at 24kHz
    ):
        """
        Generator yielding audio chunks for streaming playback.
        """
        import numpy as np

        instruct = self.get_voice(voice or self.default_voice)
        audio = self.model.generate(
            text=text,
            instruct=instruct,
            num_step=32,
        )[0]

        for i in range(0, len(audio), chunk_size):
            yield audio[i:i + chunk_size]


# ─────────────────────────────────────────────────────────────────────────────
# Convenience function for quick use in Hermes Agent
# ─────────────────────────────────────────────────────────────────────────────

_tts_instance = None


def get_tts(
    model_id: str = "k2-fsa/OmniVoice",
    device_map: str = "cuda:0",
    dtype: torch.dtype = torch.float16,
) -> OmniVoiceTTS:
    """Get or create singleton TTS instance."""
    global _tts_instance
    if _tts_instance is None:
        _tts_instance = OmniVoiceTTS(model_id, device_map, dtype)
    return _tts_instance


def tts_speak(text: str, voice: str = None, output_path: str = None) -> str:
    """
    One-liner for Hermes Agent tool calls.

    Example:
        tts_speak("Hello!", "british_female", "reply.wav")
    """
    return get_tts().speak(text, voice, output_path)


# ─────────────────────────────────────────────────────────────────────────────
# Demo / self-test
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import sys

    tts = get_tts()

    print("Available voices:")
    for name, instruct in tts.list_voices().items():
        try:
            print(f"  {name:25s} -> {instruct}")
        except UnicodeEncodeError:
            print(f"  {name:25s} -> (Chinese voice)")

    voice = sys.argv[1] if len(sys.argv) > 1 else "assistant_female"
    text = sys.argv[2] if len(sys.argv) > 2 else "Hello! This is OmniVoice speaking with the " + voice + " voice."

    out = tts.speak(text, voice, f"demo_{voice}.wav")
    print(f"\nGenerated: {out} ({tts.sampling_rate} Hz)")