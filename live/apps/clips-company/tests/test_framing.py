"""Framing branch tree (§8.1): mode resolution, D33, declines, registry."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.edit_list import RenderError  # noqa: E402
from engine.framing import (  # noqa: E402
    Framing, fit_filter, is_vertical_ratio, register_framer, resolve_framing,
    unregister_framer,
)

HD = (1920, 1080)
VERT = (1080, 1920)


class FramingTest(unittest.TestCase):
    def test_longform_wins_over_everything(self):
        f = resolve_framing({"profile": "longform", "vertical_live": True,
                             "gaming": {"preset": "split"}}, {"gaming": True}, HD)
        self.assertEqual(f.mode, "longform")
        self.assertEqual(f.canvas, (1920, 1080))

    def test_vertical_live_needs_a_vertical_source(self):
        f = resolve_framing({"vertical_live": True}, {}, VERT)
        self.assertEqual(f.mode, "vertical_live")
        with self.assertRaises(RenderError):
            resolve_framing({"vertical_live": True}, {}, HD)
        # job-level toggle works too
        self.assertEqual(resolve_framing({}, {"vertical_live": True}, VERT).mode,
                         "vertical_live")

    def test_vertical_ratio_bounds(self):
        self.assertTrue(is_vertical_ratio(720, 1280))
        self.assertTrue(is_vertical_ratio(1080, 1920))
        self.assertFalse(is_vertical_ratio(1920, 1080))
        self.assertFalse(is_vertical_ratio(1080, 1080))  # square is not 9:16

    def test_horizontal_when_vertical_off(self):
        f = resolve_framing({}, {"vertical": False}, HD)
        self.assertEqual(f.mode, "horizontal")
        self.assertEqual(f.canvas, HD)

    def test_gaming_with_cam_box(self):
        f = resolve_framing({"gaming": {"preset": "split", "cam": [0, 0.6, 0.3, 0.35]}},
                            {}, HD)
        self.assertEqual(f.mode, "gaming")
        self.assertEqual(f.plan.preset, "split")
        self.assertEqual(f.canvas, VERT)

    def test_gaming_full_preset_needs_no_cam(self):
        f = resolve_framing({"gaming": {"preset": "fullscreen"}}, {}, HD)
        self.assertEqual(f.mode, "gaming")

    def test_d33_null_beats_job_level_gaming(self):
        # raw opts carried "gaming": None -> gaming_off=True
        f = resolve_framing({}, {"gaming": True}, HD, gaming_off=True)
        self.assertEqual(f.mode, "standard")
        # without the explicit off, the job toggle applies (no cam -> decline)
        f = resolve_framing({}, {"gaming": True}, HD, gaming_off=False)
        self.assertEqual(f.mode, "standard")
        self.assertIn("no cam box", f.reason)

    def test_gaming_declines_without_cam_box(self):
        f = resolve_framing({"gaming": {"preset": "split"}}, {}, HD)
        self.assertEqual(f.mode, "standard")
        self.assertIn("declined", f.reason)

    def test_unknown_preset_declines_to_standard(self):
        f = resolve_framing({"gaming": {"preset": "warp", "cam": [0, 0, 1, 1]}}, {}, HD)
        self.assertEqual(f.mode, "standard")
        self.assertIn("declined", f.reason)

    def test_default_is_standard_vertical(self):
        f = resolve_framing({}, {}, HD)
        self.assertEqual(f.mode, "standard")
        self.assertEqual(f.canvas, VERT)

    def test_registered_framer_claims_and_declines(self):
        def podcast(opts, defaults, src_size):
            if opts.get("podcast"):
                return Framing("podcast", VERT)
            return None
        register_framer("podcast", podcast)
        try:
            self.assertEqual(resolve_framing({"podcast": True}, {}, HD).mode, "podcast")
            self.assertEqual(resolve_framing({}, {}, HD).mode, "standard")
            with self.assertRaises(ValueError):
                register_framer("podcast", podcast)  # duplicate refused
        finally:
            unregister_framer("podcast")
        self.assertEqual(resolve_framing({"podcast": True}, {}, HD).mode, "standard")

    def test_fit_filter_no_rescale_at_target(self):
        self.assertEqual(fit_filter(1080, 1920), "")
        self.assertIn("force_original_aspect_ratio=decrease", fit_filter(720, 1280))
        self.assertIn("pad=1080:1920", fit_filter(720, 1280))


if __name__ == "__main__":
    unittest.main(verbosity=2)