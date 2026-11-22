"""Title-card styles + validation."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.caption_style import (  # noqa: E402
    TITLE_STYLES, append_title, build_ass, clean_title,
)


class TitleCleanTest(unittest.TestCase):
    def test_defaults_and_clamps(self):
        t = clean_title({"text": "  he did WHAT  ", "seconds": 99, "start": -5})
        self.assertEqual(t["text"], "he did WHAT")
        self.assertEqual(t["style"], "pop")          # unknown style -> pop
        self.assertEqual(t["start"], 0.0)
        self.assertEqual(t["seconds"], 15.0)         # clamped
        self.assertNotIn("color", t)

    def test_color_hex_validated_size_clamped(self):
        t = clean_title({"text": "x", "color": "#ffd700", "size": 999,
                         "style": "lower_third"})
        self.assertEqual(t["color"], "#FFD700")
        self.assertEqual(t["size"], 220)
        self.assertEqual(t["style"], "lower_third")
        # invalid colour is DROPPED; the title itself stays valid
        t2 = clean_title({"text": "x", "color": "red"})
        self.assertNotIn("color", t2)
        self.assertIsNone(clean_title({"text": "   "}))
        self.assertIsNone(clean_title(None))

    def test_text_truncated(self):
        self.assertEqual(len(clean_title({"text": "a" * 500})["text"]), 200)


class TitleBurnTest(unittest.TestCase):
    def test_pop_style_and_event(self):
        out = append_title(build_ass([]), {"text": "HE DID WHAT?!",
                                           "style": "pop", "seconds": 2.5})
        self.assertIn("Style: Title,Arial Black,150,&H00FFFFFF", out)
        self.assertIn("Dialogue: 3,0:00:00.00,0:00:02.50,Title", out)
        self.assertIn("HE DID WHAT?!", out)

    def test_lower_third_alignment_and_color(self):
        out = append_title(build_ass([]), {"text": "Kai reacts",
                                           "style": "lower_third",
                                           "color": "#FFD700", "start": 1.0})
        self.assertIn(",2,60,60,90,1", out)          # alignment 2 + margins
        self.assertIn("&H0000D7FF", out)             # #FFD700 -> ASS &H00BBGGRR
        self.assertIn("Dialogue: 3,0:00:01.00,0:00:03.50,Title", out)

    def test_empty_and_unknown_are_noop(self):
        ass = build_ass([])
        self.assertEqual(append_title(ass, None), ass)
        self.assertEqual(append_title(ass, {}), ass)
        # unknown style falls back to pop instead of failing
        self.assertIn("Title,Arial Black,150", append_title(ass, {"text": "x", "style": "nope"}))

    def test_styles_registry_complete(self):
        for name in ("pop", "lower_third", "top_banner"):
            self.assertIn(name, TITLE_STYLES)
            spec = TITLE_STYLES[name]
            self.assertIn(spec["align"], (2, 5, 8))


if __name__ == "__main__":
    unittest.main(verbosity=2)