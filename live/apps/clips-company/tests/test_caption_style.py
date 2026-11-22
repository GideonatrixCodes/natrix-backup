"""Caption style-as-data: cleaning, font swap, line building, ASS output."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.caption_style import (  # noqa: E402
    DEFAULT_STYLE, FONTS, build_ass, build_caption_lines, caption_font_for,
    clean_style,
)


def _words(n=6, secs=6.0):
    step = secs / n
    return [{"word": f"w{i}", "start": i * step, "end": (i + 1) * step} for i in range(n)]


class CaptionStyleTest(unittest.TestCase):
    def test_defaults(self):
        self.assertEqual(DEFAULT_STYLE["font_size"], 84)
        self.assertEqual(DEFAULT_STYLE["words_per_caption"], 3)
        self.assertEqual(DEFAULT_STYLE["position"], "bottom")
        self.assertEqual(DEFAULT_STYLE["highlight_color"], "#FFE600")

    def test_clean_style_clamps_and_drops(self):
        st = clean_style({
            "font_size": 999, "words_per_caption": 0, "color": "red",
            "font": "Comic Sans MS", "position": "sideways", "uppercase": 1,
        })
        self.assertEqual(st["font_size"], 140)         # clamped, not trusted
        self.assertEqual(st["words_per_caption"], 1)
        self.assertEqual(st["color"], "#FFFFFF")       # not hex -> default kept
        self.assertEqual(st["font"], "Comic Sans MS")  # whitelisted
        self.assertEqual(st["position"], "bottom")     # invalid -> default
        self.assertIs(st["uppercase"], True)
        self.assertEqual(clean_style("garbage"), DEFAULT_STYLE)

    def test_font_swap_for_scripts(self):
        self.assertEqual(caption_font_for("hi", None), "Nirmala UI")
        self.assertEqual(caption_font_for("hi", "Arial"), "Nirmala UI")
        self.assertEqual(caption_font_for("hi", "Nirmala UI"), "Nirmala UI")
        self.assertEqual(caption_font_for("en", "Impact"), "Impact")
        self.assertEqual(caption_font_for("ja", None), "Yu Gothic UI")
        self.assertIn("Nirmala UI", FONTS)
        self.assertIn("Yu Gothic UI", FONTS)

    def test_lines_are_word_synced_and_relative(self):
        # words live in the SOURCE timeline; the clip is 10..16 within it
        step = 1.0
        words = [{"word": f"w{i}", "start": 10.0 + i * step, "end": 11.0 + i * step}
                 for i in range(6)]
        lines = build_caption_lines(words, 10.0, 16.0, words_per_caption=3)
        self.assertEqual(len(lines), 2)
        self.assertEqual(lines[0]["start"], 0.0)
        self.assertAlmostEqual(lines[0]["end"], 3.0)
        self.assertAlmostEqual(lines[1]["start"], 3.0)
        self.assertEqual(lines[0]["text"], "w0 w1 w2")

    def test_even_spread_fallback_without_timestamps(self):
        words = [{"word": f"w{i}"} for i in range(4)]
        lines = build_caption_lines(words, 0.0, 8.0, words_per_caption=2)
        self.assertEqual(len(lines), 2)
        self.assertEqual(lines[0]["start"], 0.0)
        self.assertAlmostEqual(lines[0]["end"], 4.0)
        self.assertAlmostEqual(lines[1]["end"], 8.0)

    def test_ass_output(self):
        lines = build_caption_lines(_words(3, 3.0), 0.0, 3.0, words_per_caption=3)
        ass = build_ass(lines, {"uppercase": True}, language="en",
                        clip_id="clip_00001-00004")
        self.assertIn("PlayResX: 1080", ass)
        self.assertIn("PlayResY: 1920", ass)
        self.assertIn("Style: Default,Arial,84,", ass)
        self.assertIn("Dialogue: 0,0:00:00.00,0:00:03.00,Default,,0,0,0,,W0 W1 W2", ass)

    def test_ass_script_font_swap(self):
        lines = [{"start": 0.0, "end": 1.0, "text": "namaste"}]
        ass = build_ass(lines, None, language="hi")
        self.assertIn("Nirmala UI", ass)


if __name__ == "__main__":
    unittest.main(verbosity=2)
