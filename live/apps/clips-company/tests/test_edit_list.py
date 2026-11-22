"""EditList validation + real ffmpeg application (unittest, plain python)."""
import sys
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.edit_list import EditList, RenderError, apply_ffmpeg  # noqa: E402

FFMPEG = shutil.which("ffmpeg")


def _probe_duration(path: Path) -> float:
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    for line in (r.stderr or "").splitlines():
        if line.strip().startswith("Duration:"):
            hms = line.split("Duration:")[1].split(",")[0].strip()
            h, m, s = hms.split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    raise AssertionError("no Duration in ffmpeg output")


def _test_video(path: Path, seconds: int = 4) -> Path:
    subprocess.run(
        [FFMPEG, "-hide_banner", "-nostats", "-y",
         "-f", "lavfi", "-i", f"testsrc2=size=320x240:rate=15:duration={seconds}",
         "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}",
         "-c:v", "libx264", "-c:a", "aac", "-shortest", str(path)],
        capture_output=True, timeout=120, check=True,
    )
    return path


@unittest.skipUnless(FFMPEG, "ffmpeg not on PATH")
class EditListTest(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix="editlist-test-"))
        self.addCleanup(shutil.rmtree, self.dir, ignore_errors=True)

    def test_keep_merges_clamps_and_drops_slivers(self):
        # [9.5,12] overlaps [0,10] -> merged; [2,1] invalid; [20,21] clamped away
        e = EditList.from_dict({"keep": [[2, 1], [0, 10], [9.5, 12], [20, 21]]}, 20)
        self.assertIsNotNone(e)
        self.assertEqual(e.keep, [(0.0, 12.0)])
        self.assertFalse(e.is_noop())
        # keeping the entire clip is not a cut -> refused as noop
        self.assertIsNone(EditList.from_dict({"keep": [[0, 12]]}, 12))

    def test_everything_removed_is_refused(self):
        self.assertIsNone(EditList.from_dict({"keep": [[0, 0.1]]}, 12))

    def test_clamps_and_noop(self):
        e = EditList.from_dict({"volume": 9, "speed": 0.1, "fade_in": 99}, 10)
        self.assertEqual((e.volume, e.speed, e.fade_in), (2.0, 0.5, 3.0))
        self.assertFalse(e.is_noop())
        self.assertIsNone(EditList.from_dict({}, 10))
        self.assertIsNone(EditList.from_dict(None, 10))

    def test_remap_and_final_duration(self):
        e = EditList.from_dict({"keep": [[0, 1], [2, 3]], "speed": 2.0}, 4)
        self.assertEqual(e.remap(0.5), 0.5)
        self.assertIsNone(e.remap(1.5))           # removed
        self.assertEqual(e.remap(2.5), 1.5)       # second range starts at 1s
        self.assertAlmostEqual(e.final_duration(), 1.0)

    def test_music_clamped(self):
        e = EditList.from_dict({"music": {"path": "m.mp3", "volume": 7, "duck": 1}}, 10)
        self.assertEqual(e.music["volume"], 1.0)
        self.assertIs(e.music["duck"], True)

    def test_apply_keep_ranges(self):
        src = _test_video(self.dir / "src.mp4", 4)
        dst = self.dir / "out.mp4"
        edit = EditList.from_dict({"keep": [[0, 1], [2, 3]]}, 4)
        apply_ffmpeg(src, dst, edit)
        self.assertTrue(dst.exists())
        self.assertAlmostEqual(_probe_duration(dst), 2.0, delta=0.3)

    def test_apply_mute_range_is_silent(self):
        src = _test_video(self.dir / "src.mp4", 2)
        dst = self.dir / "out.mp4"
        edit = EditList.from_dict({"mutes": [[0, 1]]}, 2)
        apply_ffmpeg(src, dst, edit)
        r = subprocess.run(
            [FFMPEG, "-hide_banner", "-nostats", "-i", str(dst),
             "-af", "silencedetect=noise=-32dB:d=0.4", "-f", "null", "-"],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120,
        )
        self.assertIn("silence_start", r.stderr or "",
                      "muted range did not come out silent")

    def test_missing_source_raises(self):
        with self.assertRaises(RenderError):
            apply_ffmpeg(self.dir / "nope.mp4", self.dir / "out.mp4",
                         EditList(duration=1, volume=1.5))

    def test_mutes_remap_through_keep_ranges(self):
        # original 4..5 with keep [[0,2],[4,6]] -> output 2..3
        from engine.edit_list import _remap_ranges
        self.assertEqual(_remap_ranges([(4.0, 5.0)], [(0.0, 2.0), (4.0, 6.0)]),
                         [(2.0, 3.0)])
        self.assertEqual(_remap_ranges([(1.0, 5.0)], [(0.0, 2.0), (4.0, 6.0)]),
                         [(1.0, 2.0), (2.0, 3.0)])   # split at the cut
        self.assertEqual(_remap_ranges([(4.0, 5.0)], None), [(4.0, 5.0)])


if __name__ == "__main__":
    unittest.main(verbosity=2)
