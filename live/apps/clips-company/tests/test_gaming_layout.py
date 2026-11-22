"""Gaming layout geometry: dividers, orders, safe zones, fits."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.gaming_layout import (  # noqa: E402
    OUT_H, OUT_W, PRESETS, clamp_divider, plan, stack_regions,
)


def _roles(plan_):
    return {e.role: e for e in plan_.elements}


class GamingLayoutTest(unittest.TestCase):
    def test_split_default_is_38_not_35(self):
        """The room's '35/65' is wrong: layouts.json says [0.25, 0.5, 0.38]."""
        p = plan("split")
        cam, game = _roles(p)["cam"], _roles(p)["game"]
        self.assertEqual(cam.dest, (0, 0, OUT_W, 730))     # 0.38*1920 = 729.6 -> 730
        self.assertEqual(game.dest, (0, 730, OUT_W, OUT_H - 730))
        self.assertEqual(p.kind, "split")

    def test_divider_is_clamped_to_range(self):
        spec = PRESETS["split"]
        self.assertEqual(clamp_divider(spec, None), 0.38)
        self.assertEqual(clamp_divider(spec, 0.9), 0.5)
        self.assertEqual(clamp_divider(spec, 0.01), 0.25)
        p = plan("split", divider=0.9)
        self.assertAlmostEqual(_roles(p)["cam"].dest[3], 960, delta=1)

    def test_game_top_order(self):
        p = plan("basecam")
        roles = _roles(p)
        self.assertEqual(roles["game"].dest[1], 0)         # game band on top
        self.assertEqual(roles["cam"].dest[1], OUT_H - roles["cam"].dest[3])

    def test_half_is_fifty_fifty(self):
        p = plan("half")
        self.assertAlmostEqual(_roles(p)["cam"].dest[3], OUT_H / 2, delta=1)

    def test_pip_sits_inside_tiktok_safe_zone(self):
        cam = _roles(plan("small_cam"))["cam"]
        x, y, w, h = cam.dest
        self.assertEqual(w, 454)                            # 0.42*1080 = 453.6 -> 454
        self.assertEqual(h, 284)                            # /1.6
        self.assertEqual(y, 218)                            # 180 + 0.02*1920 = 218.4
        self.assertIn(x, (313, 314))                        # centred
        self.assertGreaterEqual(y, 180)
        self.assertLessEqual(y + h, OUT_H - 420)

    def test_dual_cam_two_equal_webcams(self):
        cams = [e for e in plan("dual_cam").elements if e.role in ("cam", "cam2")]
        self.assertEqual(len(cams), 2)
        self.assertEqual(cams[0].dest[2:4], cams[1].dest[2:4])

    def test_full_presets(self):
        fs = _roles(plan("fullscreen"))
        self.assertEqual(fs["game"].dest, (0, 0, OUT_W, OUT_H))
        self.assertEqual(fs["game"].fit, "cover")
        bl = _roles(plan("blurred"))
        self.assertEqual(bl["game"].fit, "contain")
        self.assertEqual(plan("fullscreen").kind, "fill")

    def test_game_ui_overlay_row(self):
        roles = _roles(plan("game_ui"))
        self.assertIn("ui", roles)
        self.assertAlmostEqual(roles["ui"].dest[3], 0.12 * OUT_H, delta=2)

    def test_unknown_preset_raises(self):
        with self.assertRaises(ValueError):
            plan("nope")

    def test_stack_regions_anchor_top_bottom(self):
        regions = stack_regions(PRESETS["split"], "cam_top", None)
        self.assertEqual(regions[0][0], "cam")
        self.assertEqual(regions[0][2], "top")
        self.assertEqual(regions[-1][0], "game")
        self.assertEqual(regions[-1][2], "bottom")


if __name__ == "__main__":
    unittest.main(verbosity=2)
