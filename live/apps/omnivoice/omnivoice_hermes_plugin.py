"""OmniVoice TTS Plugin for Hermes Agent.

Provides both batch synthesis and streaming PCM for real-time voice.
Installed as a Hermes plugin: `hermes plugins install /d/OmniVoice/omnivoice_hermes_plugin.py`
"""
from __future__ import annotations

import os
import logging
from typing import Any, Dict, Iterator, Optional

os.environ['HF_HUB_DISABLE_SYMLINKS'] = '1'

import torch
import numpy as np
import soundfile as sf

from agent.tts_provider import TTSProvider

logger = logging.getLogger(__name__)

# Voice presets matching the CLI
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
SAMPLE_RATE = 24000  # OmniVoice outputs at 24kHz


class OmniVoiceTTSProvider(TTSProvider):
    """OmniVoice TTS provider with streaming support."""

    name = "omnivoice"
    streams_pcm = True
    stream_sample_rate = SAMPLE_RATE
    voice_compatible = True

    def __init__(self):
        self._model = None
        self._model_loading = False

    def _load_model(self):
        """Lazy-load the OmniVoice model."""
        if self._model is not None:
            return
        if self._model_loading:
            # Another thread is loading, wait
            import time
            while self._model_loading:
                time.sleep(0.1)
            return

        self._model_loading = True
        try:
            from omnivoice import OmniVoice
            self._model = OmniVoice.from_pretrained(
                MODEL_ID,
                device_map="cuda:0",
                dtype=torch.float16,
            )
            logger.info("OmniVoice model loaded successfully")
        except Exception as e:
            logger.error(f"Failed to load OmniVoice model: {e}")
            raise
        finally:
            self._model_loading = False

    def is_available(self) -> bool:
        """Check if provider is available (CUDA + model)."""
        try:
            return torch.cuda.is_available()
        except Exception:
            return False

    def list_voices(self) -> list[dict[str, Any]]:
        """Return available voice presets."""
        return [
            {"id": name, "display": name.replace("_", " ").title(), "language": "en"}
            for name in VOICE_PRESETS.keys()
        ]

    def default_voice(self) -> Optional[str]:
        return DEFAULT_VOICE

    def warm(self) -> None:
        """Pre-load model when TTS is enabled."""
        logger.info("Warming OmniVoice provider...")
        self._load_model()

    def release(self) -> None:
        """Release model resources."""
        if self._model is not None:
            del self._model
            self._model = None
            import torch
            torch.cuda.empty_cache()
            logger.info("OmniVoice provider released")

    def _resolve_voice(self, voice: Optional[str]) -> str:
        """Resolve voice name to instruct string."""
        if not voice:
            return VOICE_PRESETS[DEFAULT_VOICE]
        if voice in VOICE_PRESETS:
            return VOICE_PRESETS[voice]
        return voice  # Allow raw instruct strings

    def synthesize(
        self,
        text: str,
        output_path: str,
        *,
        voice: Optional[str] = None,
        model: Optional[str] = None,
        speed: Optional[float] = None,
        format: str = "mp3",
        **extra: Any,
    ) -> str:
        """Batch synthesis for full text."""
        self._load_model()

        instruct = self._resolve_voice(voice)

        audio = self._model.generate(
            text=text,
            instruct=instruct,
            num_step=32,
        )

        # Ensure output has correct extension
        from pathlib import Path
        output_path = str(Path(output_path).with_suffix(f".{format}"))

        sf.write(output_path, audio[0], self.stream_sample_rate)
        return output_path

    def stream(
        self,
        text: str,
        *,
        voice: Optional[str] = None,
        model: Optional[str] = None,
        format: str = "opus",
        **extra: Any,
    ) -> Iterator[bytes]:
        """
        Stream PCM audio for real-time voice.

        Note: OmniVoice generates full audio first, then we chunk it.
        True incremental streaming would require model modifications.
        """
        self._load_model()

        instruct = self._resolve_voice(voice)

        # Generate full audio (OmniVoice doesn't support incremental yet)
        audio = self._model.generate(
            text=text,
            instruct=instruct,
            num_step=32,
        )[0]

        # Convert float32 [-1, 1] to int16 PCM
        audio_int16 = (audio * 32767).astype(np.int16)

        # Yield in chunks (~100ms at 24kHz = 2400 samples)
        chunk_size = 2400
        for i in range(0, len(audio_int16), chunk_size):
            chunk = audio_int16[i:i + chunk_size]
            if len(chunk) == 0:
                break
            # Convert to bytes (little-endian int16)
            yield chunk.tobytes()


# Entry point for plugin registration
def register(plugin_context):
    """Register the OmniVoice TTS provider with Hermes."""
    plugin_context.register_tts_provider(OmniVoiceTTSProvider())
    logger.info("OmniVoice TTS provider registered")


# Allow running standalone for testing
if __name__ == "__main__":
    provider = OmniVoiceTTSProvider()
    print("Testing OmniVoice...")
    provider.warm()

    # Test batch
    out = provider.synthesize("Hello from OmniVoice plugin!", "test_plugin.wav")
    print(f"Batch: {out}")

    # Test stream
    print("Streaming...")
    for i, chunk in enumerate(provider.stream("Streaming test")):
        print(f"  Chunk {i}: {len(chunk)} bytes")
        if i >= 2:
            break

    print("Done!")