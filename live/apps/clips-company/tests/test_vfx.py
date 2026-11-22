"""Time-based VFX: zoom keyframes, shake, flashes (pure expression tests)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine import vfx  # noqa: E402

CANVAS = (1080, 1920)


class CleanTest(unittest.TestCase):
    def test_zoom_clamped_sorted_and_dropped(self):
        z = vfx.clean_zoom([
            {"at": 5.0, "scale": 9, "duration": 0.01},
            {"at": 1.0, "scale": 1.5, "duration": 0.6},
            {"at": 2.0, "scale": 1.0},           # no-op zoom dropped
            {"scale": 2.0},                       # missing at -> dropped
            "junk",
        ])
        self.assertEqual([p["at"] for p in z], [1.0, 5.0])
        self.assertEqual(z[1]["scale"], 3.0)      # clamped
        self.assertEqual(z[1]["duration"], 0.15)  # clamped min

    def test_shake_validation(self):
        s = vfx.clean_shake({"at": 1, "seconds": 0.3, "intensity": 99,
                             "frequency": 0})
        self.assertEqual(s["intensity"], 30.0)
        self.assertEqual(s["frequency"], 9.0)
        self.assertIsNone(vfx.clean_shake({"intensity": 0}))
        self.assertIsNone(vfx.clean_shake(None))

    def test_flash_color_validated(self):
        f = vfx.clean_flash([{"at": 1, "color": "red"}, {"at": 0.5, "seconds": 9}])
        self.assertEqual(f[0]["color"], "#FFFFFF")   # invalid -> default
        self.assertEqual(f[0]["seconds"], 1.0)       # clamped
        self.assertEqual([x["at"] for x in f], [0.5, 1.0])


class ExpressionTest(unittest.TestCase):
    def test_empty_inputs_are_noop(self):
        self.assertEqual(vfx.zoom_expression([]), "1.0")
        parts, out = vfx.zoom_shake_filters([], None, CANVAS, "vz")
        self.assertEqual(parts, [])
        self.assertEqual(out, "vz")
        # regression: an empty flash list must pass the label through, never
        # rename it (a renamed label dangles the filtergraph)
        parts, out = vfx.flash_filters([], CANVAS, "vfit")
        self.assertEqual(parts, [])
        self.assertEqual(out, "vfit")

    def test_zoom_holds_between_ramps(self):
        expr = vfx.zoom_expression([{"at": 1.0, "scale": 2.0, "duration": 0.5}])
        # hold at 2.0 after the ramp until the return-to-1.0 begins
        self.assertIn("2.0000", expr)
        self.assertIn("if(lt(t,", expr)
        self.assertTrue(expr.startswith("if(lt(t,"))   # earliest boundary first

    def test_two_keyframes_glide(self):
        expr = vfx.zoom_expression([
            {"at": 1.0, "scale": 1.5, "duration": 0.5},
            {"at": 2.0, "scale": 2.0, "duration": 0.5}])
        # hold, ramp, hold, ramp, return-to-1.0 = 5 nested boundaries
        self.assertEqual(expr.count("if(lt(t,"), 5)

    def test_shake_windowed_decay(self):
        sx, sy = vfx.shake_expressions({"at": 2.0, "seconds": 0.4,
                                        "intensity": 12, "frequency": 9})
        self.assertIn("between(t,2.000,2.400)", sx)
        self.assertIn("max(0,1-(t-2.000)/0.400)", sx)
        self.assertIn("sin(", sx)
        self.assertIn("cos(", sy)

    def test_chain_labels(self):
        parts, out = vfx.zoom_shake_filters(
            [{"at": 1.0, "scale": 1.6, "duration": 0.5}],
            {"at": 2.0, "seconds": 0.3, "intensity": 10, "frequency": 9},
            CANVAS, "vsub")
        self.assertEqual(len(parts), 2)
        self.assertTrue(parts[0].startswith("[vsub]"))
        self.assertTrue(parts[0].endswith("[vz1]"))
        self.assertTrue(parts[1].startswith("[vz1]"))
        self.assertTrue(parts[1].endswith("[vout]"))
        self.assertEqual(out, "vout")

    def test_zoom_only_and_shake_only_chains(self):
        parts, _ = vfx.zoom_shake_filters(
            [{"at": 1.0, "scale": 1.6, "duration": 0.5}], None, CANVAS, "vsub")
        self.assertEqual(len(parts), 1)
        self.assertTrue(parts[0].endswith("[vout]"))
        parts, _ = vfx.zoom_shake_filters(
            [], {"at": 2.0, "seconds": 0.3, "intensity": 10, "frequency": 9},
            CANVAS, "vsub")
        self.assertEqual(len(parts), 1)
        self.assertTrue(parts[0].startswith("[vsub]"))

    def test_flash_drawbox_windows(self):
        parts, out = vfx.flash_filters([{"at": 1.0, "seconds": 0.12,
                                         "color": "#FFFFFF"}], CANVAS, "vz")
        self.assertEqual(len(parts), 1)
        self.assertIn("drawbox=x=0:y=0:w=1080:h=1920", parts[0])
        self.assertIn("enable='between(t,1.000,1.120)'", parts[0])
        self.assertTrue(parts[0].endswith("[vout]"))
        self.assertEqual(out, "vout")


if __name__ == "__main__":
    unittest.main(verbosity=2)