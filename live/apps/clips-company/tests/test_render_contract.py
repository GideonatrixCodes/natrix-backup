"""render_opts validation, naming, crop modes."""
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.render_contract import (  # noqa: E402
    clean_render_opts, crop_path, opts_to_ass_opts, output_name, scratch_cleanup,
)


class RenderContractTest(unittest.TestCase):
    def test_output_name_is_deterministic(self):
        self.assertEqual(output_name(12.4, 34.0), "clip_00012-00034.mp4")
        self.assertEqual(output_name(0, 59.9), "clip_00000-00060.mp4")

    def test_crop_modes(self):
        self.assertEqual(crop_path("center")[0], (0.0, 0.5))
        self.assertLess(crop_path("bias_left")[0][1], 0.5)
        self.assertGreater(crop_path("bias_right")[0][1], 0.5)
        self.assertEqual(crop_path("track")[0], (0.0, 0.5))

    def test_unknown_keys_dropped_and_values_clamped(self):
        opts = clean_render_opts({
            "crop": "sideways", "mystery": 1, "volume": 99,
            "caption_style": {"font_size": 999, "font": "Papyrus"},
            "adjust": {"brightness": 9, "contrast": -3},
            "captions": True,
        })
        self.assertNotIn("crop", opts)
        self.assertNotIn("mystery", opts)
        self.assertNotIn("volume", opts)
        self.assertEqual(opts["caption_style"]["font_size"], 140)
        self.assertEqual(opts["caption_style"]["font"], "Arial")  # Papyrus not whitelisted
        self.assertEqual(opts["adjust"]["brightness"], 1.0)
        self.assertEqual(opts["adjust"]["contrast"], 0.0)
        self.assertIs(opts["captions"], True)

    def test_gaming_null_means_off_and_dict_is_cleaned(self):
        self.assertNotIn("gaming", clean_render_opts({"gaming": None}))
        opts = clean_render_opts({"gaming": {"preset": "split", "divider": 7,
                                             "cam": [0, 0, 2, 1], "junk": 1}})
        self.assertEqual(opts["gaming"]["preset"], "split")
        self.assertEqual(opts["gaming"]["divider"], 1.0)        # clamped
        self.assertEqual(opts["gaming"]["cam"], [0.0, 0.0, 1.0, 1.0])
        self.assertNotIn("junk", opts["gaming"])

    def test_edit_validated_against_duration(self):
        opts = clean_render_opts(
            {"edit": {"keep": [[0, 2], [8, 20]], "volume": 3, "speed": 0.05}}, duration=10
        )
        self.assertEqual(opts["edit"]["keep"], [[0.0, 2.0], [8.0, 10.0]])  # clamped
        self.assertEqual(opts["edit"]["volume"], 2.0)
        self.assertEqual(opts["edit"]["speed"], 0.5)
        # everything removed -> refused
        self.assertNotIn("edit", clean_render_opts({"edit": {"keep": [[0, 0.1]]}}, 10))
        # no duration -> edit not validated into opts
        self.assertNotIn("edit", clean_render_opts({"edit": {"keep": [[0, 2]]}}))

    def test_opts_to_ass_opts(self):
        sub = opts_to_ass_opts({"captions": False, "caption_style": {"font_size": 60}})
        self.assertIs(sub["captions"], False)
        self.assertEqual(sub["caption_style"]["font_size"], 60)

    def test_scratch_cleanup_never_raises(self):
        d = Path(tempfile.mkdtemp(prefix="scratch-test-"))
        self.addCleanup(lambda: __import__("shutil").rmtree(d, ignore_errors=True))
        f = d / "scratch.mp4"
        f.write_text("x")
        scratch_cleanup(f, d / "never-existed.mp4")
        self.assertFalse(f.exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)
