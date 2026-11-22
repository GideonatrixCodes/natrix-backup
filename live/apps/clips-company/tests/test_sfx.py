"""Sound-effect library: name resolution, no path injection, honest errors."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine import sfx  # noqa: E402
from engine.edit_list import RenderError  # noqa: E402
from engine.render_contract import clean_render_opts  # noqa: E402


class SfxLibraryTest(unittest.TestCase):
    def test_shipped_placeholders_available(self):
        names = sfx.available()
        self.assertIn("boom", names)
        self.assertIn("whoosh", names)
        self.assertIn("hit", names)

    def test_resolve_known_effect(self):
        p = sfx.resolve("BOOM")          # case-insensitive
        self.assertTrue(p.exists())
        self.assertEqual(p.suffix.lower(), ".wav")

    def test_unknown_name_is_hard_error_with_listing(self):
        with self.assertRaisesRegex(RenderError, "available"):
            sfx.resolve("vine_boom")

    def test_path_injection_refused(self):
        for bad in ("../engine/sfx", "..\\windows", "/etc/passwd", ".hidden", ""):
            with self.assertRaises(RenderError):
                sfx.resolve(bad)

    def test_contract_keeps_names_as_data(self):
        opts = clean_render_opts({"sfx": [
            {"name": "Boom", "at": 3.2, "gain": 9},
            {"name": "", "at": 1},
            {"name": "hit", "at": -2, "gain": "loud"},
            "junk",
        ]})
        s = opts["sfx"]
        self.assertEqual(len(s), 2)              # junk + empty dropped
        self.assertEqual(s[0], {"name": "boom", "at": 3.2, "gain": 3.0})  # clamped
        self.assertEqual(s[1], {"name": "hit", "at": 0.0, "gain": 1.0})
        self.assertIsNone(clean_render_opts({"sfx": ["boom"]}).get("sfx"))


if __name__ == "__main__":
    unittest.main(verbosity=2)