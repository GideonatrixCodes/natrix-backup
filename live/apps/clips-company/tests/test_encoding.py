"""Encoder selection: probe-based, cached, honest CPU fallback."""
import sys
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine import encoding  # noqa: E402


class EncodingTest(unittest.TestCase):
    def setUp(self):
        encoding.reset_cache()
        self.addCleanup(encoding.reset_cache)

    def test_cpu_forced_never_probes(self):
        with mock.patch.object(encoding, "_probe") as p:
            name, args = encoding.select("cpu")
        self.assertEqual(name, "cpu")
        self.assertEqual(args, encoding.CPU_ARGS)
        p.assert_not_called()

    def test_auto_picks_first_working_hardware(self):
        def fake_probe(args, exe):
            return args[1] == "h264_amf"   # nvenc "fails", amf works
        with mock.patch.object(encoding, "_probe", side_effect=fake_probe) as p:
            name, args = encoding.select("auto")
        self.assertEqual(name, "amf")
        self.assertEqual(args[1], "h264_amf")
        self.assertEqual(p.call_count, 2)  # nvenc then amf, qsv never tried

    def test_auto_all_fail_is_cpu(self):
        with mock.patch.object(encoding, "_probe", return_value=False):
            name, args = encoding.select("auto")
        self.assertEqual(name, "cpu")
        self.assertEqual(args, encoding.CPU_ARGS)

    def test_forced_hardware_failure_degrades(self):
        with mock.patch.object(encoding, "_probe", return_value=False):
            name, _ = encoding.select("nvenc")
        self.assertEqual(name, "cpu")

    def test_selection_cached_per_mode(self):
        with mock.patch.object(encoding, "_probe", return_value=True) as p:
            encoding.select("auto")
            encoding.select("auto")
        self.assertEqual(p.call_count, 1)  # second call hits the cache

    def test_audio_af(self):
        self.assertEqual(encoding.audio_af(False), "aresample=async=1")
        af = encoding.audio_af(True)
        self.assertIn("loudnorm=I=-14:TP=-1.5:LRA=11", af)
        self.assertTrue(af.startswith("aresample=async=1,"))


if __name__ == "__main__":
    unittest.main(verbosity=2)