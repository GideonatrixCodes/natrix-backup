"""Crop/fit-blur/gaming filter-graph construction (pure strings)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.cropper import (  # noqa: E402
    CenterTracker, gaming_boxes_px, gaming_graph, path_expression, resample_path,
    vertical_graph,
)
from engine.gaming_layout import plan  # noqa: E402

HD = (1280, 720)


class CropperTest(unittest.TestCase):
    def test_constant_path_is_static_crop(self):
        expr = path_expression([(0.0, 0.5)])
        self.assertEqual(expr, "0.5000")
        parts, out = vertical_graph("0:v", {"mode": "track", "path": [(0.0, 0.5)]}, HD)
        self.assertEqual(out, "vout")
        self.assertNotIn("if(", parts[0])          # no per-frame expression cost
        self.assertIn("scale=1080:1920", parts[0])
        self.assertIn("crop=404:720", parts[0])    # 720*9/16=405 -> even 404

    def test_keyframe_path_interpolates(self):
        expr = path_expression([(0.0, 0.2), (2.0, 0.8), (4.0, 0.5)])
        self.assertIn("if(lt(t,2.0000)", expr)
        self.assertIn("if(lt(t,4.0000)", expr)
        self.assertIn("(t-0.0000)", expr)
        parts, _ = vertical_graph("0:v", {"mode": "track",
                                          "path": [(0.0, 0.2), (2.0, 0.8)]}, HD)
        self.assertIn("clip(", parts[0])           # x clamped inside the frame

    def test_resample_caps_long_paths(self):
        path = [(float(i), 0.5) for i in range(500)]
        thin = resample_path(path)
        self.assertEqual(len(thin), 48)
        self.assertEqual(thin[0][0], 0.0)
        self.assertEqual(thin[-1][0], 499.0)
        # duplicate times collapse
        self.assertEqual(len(resample_path([(0.0, 0.3), (0.0, 0.7)])), 1)

    def test_fit_blur_whole_frame(self):
        parts, out = vertical_graph("0:v", {"mode": "fit_blur", "region": None}, HD)
        graph = ";".join(parts)
        self.assertIn("split=2", graph)
        self.assertIn("boxblur=20:2", graph)
        self.assertIn("force_original_aspect_ratio=decrease", graph)  # whole frame
        self.assertIn("overlay=(W-w)/2:(H-h)/2", graph)
        self.assertEqual(out, "vout")

    def test_fit_blur_region_crops_first(self):
        parts, _ = vertical_graph("0:v", {"mode": "fit_blur",
                                          "region": (0.1, 0.1, 0.5, 0.5)}, HD)
        self.assertIn("crop=640:360:128:72", parts[0])

    def test_center_tracker_contract(self):
        t = CenterTracker()
        self.assertFalse(t.needs_file)
        self.assertEqual(t.compute_tracking(None)["path"], [(0.0, 0.5)])
        self.assertEqual(t.compute_tracking(None, force_fit_blur=True)["mode"], "fit_blur")

    def test_gaming_boxes_defaults_and_px(self):
        boxes = gaming_boxes_px({"cam": [0.0, 0.6, 0.3, 0.35]}, HD)
        self.assertEqual(boxes["game"], (0, 0, 1280, 720))   # whole frame default
        self.assertEqual(boxes["cam"], (0, 432, 384, 252))
        boxes = gaming_boxes_px({"game_box": [0.3, 0, 0.7, 1]}, HD)
        self.assertEqual(boxes["game"], (384, 0, 896, 720))

    def test_gaming_split_graph_composites_every_element(self):
        p = plan("split")
        boxes = {"cam": (0, 432, 384, 252), "game": (384, 0, 896, 720)}
        parts, out = gaming_graph(p, boxes)
        overlays = [x for x in parts if "overlay=" in x and "eof_action=pass" in x]
        self.assertEqual(len(overlays), 2)         # cam + game onto the canvas
        self.assertTrue(out.startswith("acc"))
        self.assertIn("force_original_aspect_ratio=increase", ";".join(parts))  # cover

    def test_gaming_circle_mask(self):
        p = plan("circle_cam")
        boxes = {"cam": (0, 432, 384, 252), "game": (0, 0, 1280, 720)}
        graph = ";".join(gaming_graph(p, boxes)[0])
        self.assertIn("geq=", graph)
        self.assertIn("hypot(X-W/2,Y-H/2)", graph)

    def test_gaming_missing_ui_degrades(self):
        p = plan("game_ui")                        # cam + game + ui overlay row
        boxes = {"cam": (0, 432, 384, 252), "game": (384, 0, 896, 720)}
        parts, _ = gaming_graph(p, boxes)          # no ui box drawn
        overlays = [x for x in parts if "eof_action=pass" in x]
        self.assertEqual(len(overlays), 2)         # ui skipped, render survives

    def test_gaming_contain_anchors(self):
        p = plan("blurred")                        # full preset, game fit=contain
        parts, _ = gaming_graph(p, {"game": (0, 0, 1280, 720)})
        graph = ";".join(parts)
        self.assertIn("boxblur", graph)
        self.assertIn("force_original_aspect_ratio=decrease", graph)


if __name__ == "__main__":
    unittest.main(verbosity=2)