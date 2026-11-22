"""Smoke test: load OmniVoice and synthesize a short English sentence.

Voice design mode (no reference audio needed) so the run stays minimal.
"""
import time

import torch

from omnivoice import OmniVoice

t0 = time.time()
model = OmniVoice.from_pretrained(
    "k2-fsa/OmniVoice",
    device_map="cuda:0",
    dtype=torch.float16,
)
print(f"[load] {time.time() - t0:.1f}s")

t1 = time.time()
audio = model.generate(
    text="Hello, this is a test of zero shot text to speech.",
    instruct="female, american accent",
    num_step=16,
)
print(f"[generate] {time.time() - t1:.1f}s")

import soundfile as sf
sf.write("out_smoke.wav", audio[0], model.sampling_rate)
print(f"[ok] wrote out_smoke.wav, shape={audio[0].shape}, sr={model.sampling_rate}")