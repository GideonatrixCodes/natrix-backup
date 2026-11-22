"""Tests for the window-scoring stage (LLM-first, deterministic fallback)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.highlight_stage import Window, score_windows  # noqa: E402
from engine.llm_resilient import LLMUnavailable  # noqa: E402


class GoodLLM:
    def __init__(self, text):
        self.text = text
        self.calls = 0

    def generate(self, prompt, json_mode=False):
        self.calls += 1
        return self.text


class DeadLLM:
    def __init__(self):
        self.calls = 0

    def generate(self, prompt, json_mode=False):
        self.calls += 1
        raise LLMUnavailable("all LLM hosts failed", {"h": "conn refused"})


WINDOWS = [
    Window(0.0, 30.0, "and then we went to the store and bought some milk", 0.2),
    Window(30.0, 60.0, "oh my god that clutch play was insane, no way he won", 0.9),
    Window(60.0, 90.0, "he just got a triple kill with a perfect shot", 0.7),
]


class TestHighlightStage(unittest.TestCase):
    def test_llm_path_is_used_when_parseable(self):
        llm = GoodLLM('```json\n{"clips": [{"start": 30, "end": 55, "score": 95, '
                      '"engagement": 80, "trending": 70, "hook": "clutch insane play", '
                      '"reason": "peak hype"}]}\n```')
        out = score_windows(WINDOWS, llm)
        self.assertEqual(out["scored_by"], "llm")
        self.assertEqual(llm.calls, 1)
        top = out["clips"][0]
        self.assertEqual((top["start"], top["end"], top["score"]), (30.0, 55.0, 95.0))
        self.assertEqual(top["hook"], "clutch insane play")

    def test_dead_llm_degrades_to_fallback(self):
        out = score_windows(WINDOWS, DeadLLM())
        self.assertEqual(out["scored_by"], "fallback")
        self.assertIn("llm unavailable", out["fallback_reason"])
        self.assertTrue(out["clips"])
        self.assertEqual(out["clips"][0]["start"], 30.0)  # the hype window wins

    def test_fallback_is_deterministic(self):
        a = score_windows(WINDOWS, None)
        b = score_windows(WINDOWS, None)
        self.assertEqual(a, b)
        self.assertEqual(a["scored_by"], "fallback")
        self.assertEqual(a["fallback_reason"], "no llm configured")

    def test_garbage_llm_output_falls_back(self):
        out = score_windows(WINDOWS, GoodLLM("I cannot help with that."))
        self.assertEqual(out["scored_by"], "fallback")
        self.assertIn("nothing parseable", out["fallback_reason"])

    def test_llm_clips_are_clamped_and_ranked(self):
        llm = GoodLLM('{"clips": [{"start": -50, "end": 9999, "score": 10}, '
                      '{"start": 60, "end": 90, "score": 88}]}')
        out = score_windows(WINDOWS, llm)
        self.assertEqual(out["scored_by"], "llm")
        scores = [c["score"] for c in out["clips"]]
        self.assertEqual(scores, sorted(scores, reverse=True))
        for c in out["clips"]:
            self.assertGreaterEqual(c["start"], 0.0)
            self.assertLessEqual(c["end"], 90.0)

    def test_empty_windows(self):
        self.assertEqual(score_windows([], None),
                         {"scored_by": "none", "clips": [], "fallback_reason": "no windows"})


if __name__ == "__main__":
    unittest.main(verbosity=2)
