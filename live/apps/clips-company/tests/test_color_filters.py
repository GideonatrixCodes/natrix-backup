"""Color presets + manual adjust chains (ported video/filters.py contract)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.color_filters import (  # noqa: E402
    PRESETS, adjust_chain, combined_chain, filter_chain, is_valid,
)


class ColorFiltersTest(unittest.TestCase):
    def test_presets_registry(self):
        self.assertTrue(is_valid("vibrant"))
        self.assertTrue(is_valid("tealorange"))
        self.assertFalse(is_valid("papyrus"))
        self.assertEqual(filter_chain("none"), "")
        self.assertEqual(filter_chain("unknown"), "")
        self.assertEqual(filter_chain(None), "")
        self.assertIn("eq=saturation=1.35", filter_chain("vibrant"))

    def test_adjust_neutral_is_empty(self):
        self.assertEqual(adjust_chain(None), "")
        self.assertEqual(adjust_chain({}), "")
        self.assertEqual(adjust_chain({"brightness": 0.0, "saturation": 1.0,
                                       "contrast": 1.0}), "")

    def test_adjust_clamps_and_numbers_only(self):
        chain = adjust_chain({"brightness": 9, "saturation": -2, "contrast": 1.4})
        self.assertIn("brightness=0.500", chain)   # clamped to range max
        self.assertIn("saturation=0.000", chain)   # clamped to range min
        self.assertIn("contrast=1.400", chain)
        # injection attempt: non-numeric values are dropped, never interpolated
        self.assertEqual(adjust_chain({"brightness": "1;rm=0.5"}), "")

    def test_temperature_tint_sharpen_vignette(self):
        chain = adjust_chain({"temperature": 0.5, "tint": -0.5,
                              "sharpen": 0.4, "vignette": 0.3})
        self.assertIn("colorbalance=rm=0.075:bm=-0.075:gm=0.060", chain)
        self.assertIn("unsharp=5:5:0.600", chain)
        self.assertIn("vignette=angle=0.660", chain)

    def test_combined_chain_preset_then_adjust(self):
        chain = combined_chain("bw", {"brightness": 0.1})
        self.assertTrue(chain.startswith("hue=s=0"))
        self.assertIn("eq=brightness=0.100", chain)
        self.assertEqual(combined_chain("none", None), "")
        self.assertEqual(combined_chain(None, {"contrast": 1.2}), "eq=contrast=1.200")

    def test_all_presets_are_nonempty_strings_except_none(self):
        for name, chain in PRESETS.items():
            self.assertIsInstance(chain, str)
            if name != "none":
                self.assertTrue(chain)


if __name__ == "__main__":
    unittest.main(verbosity=2)