"""Caption remap through edits + hook overlay (ported video_editor contracts)."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.caption_style import append_hook, build_ass, remap_lines  # noqa: E402
from engine.edit_list import EditList  # noqa: E402


def _lines():
    return [{"start": 0.0, "end": 2.0, "text": "hello there"},
            {"start": 3.0, "end": 5.0, "text": "middle bit"},
            {"start": 6.0, "end": 8.0, "text": "the end"}]


class CaptionRemapTest(unittest.TestCase):
    def test_keep_cut_shifts_lines(self):
        edit = EditList(duration=10, keep=[(0.0, 2.0), (4.0, 10.0)])
        out = remap_lines(_lines(), edit)
        # "middle bit" 3..5: only 4..5 survives -> lands at 2..3
        mid = next(l for l in out if l["text"] == "middle bit")
        self.assertEqual((mid["start"], mid["end"]), (2.0, 3.0))
        # "the end" 6..8 -> 4..6
        end = next(l for l in out if l["text"] == "the end")
        self.assertEqual((end["start"], end["end"]), (4.0, 6.0))

    def test_fully_removed_line_drops(self):
        edit = EditList(duration=10, keep=[(0.0, 2.0), (6.0, 10.0)])
        out = remap_lines(_lines(), edit)
        self.assertNotIn("middle bit", [l["text"] for l in out])  # 3..5 all cut

    def test_mid_line_cut_merges_pieces(self):
        edit = EditList(duration=10, keep=[(0.0, 3.5), (4.5, 10.0)])
        out = remap_lines(_lines(), edit)
        mid = next(l for l in out if l["text"] == "middle bit")
        # 3..3.5 -> 3..3.5 and 4.5..5 -> 3.5..4 merge into 3..4
        self.assertEqual((mid["start"], mid["end"]), (3.0, 4.0))

    def test_speed_compresses_timeline(self):
        edit = EditList(duration=10, speed=2.0)
        out = remap_lines(_lines(), edit)
        self.assertEqual((out[0]["start"], out[0]["end"]), (0.0, 1.0))
        self.assertEqual((out[2]["start"], out[2]["end"]), (3.0, 4.0))

    def test_noop_edit_returns_lines(self):
        edit = EditList(duration=10)
        self.assertEqual(remap_lines(_lines(), edit), _lines())

    def test_bad_lines_skipped(self):
        edit = EditList(duration=10, keep=[(0.0, 10.0)])
        out = remap_lines([{"text": "no times"}, {"start": "x", "end": 1, "text": "bad"}], edit)
        self.assertEqual(out, [])


class HookTest(unittest.TestCase):
    def test_hook_adds_style_and_event(self):
        ass = build_ass([{"start": 0, "end": 2, "text": "hi"}])
        out = append_hook(ass, {"text": "he did what?!", "seconds": 3})
        self.assertIn("Style: Hook,Arial Black,110", out)
        self.assertIn("Dialogue: 1,0:00:00.00,0:00:03.00,Hook", out)
        self.assertIn("HE DID WHAT?!", out)
        # hook style sits right after Default; captions untouched
        self.assertIn("Dialogue: 0,", out)

    def test_empty_hook_is_noop(self):
        ass = build_ass([])
        self.assertEqual(append_hook(ass, {"text": "   "}), ass)

    def test_hook_seconds_clamped(self):
        out = append_hook(build_ass([]), {"text": "x", "seconds": 99})
        self.assertIn("0:00:10.00,Hook", out)


if __name__ == "__main__":
    unittest.main(verbosity=2)