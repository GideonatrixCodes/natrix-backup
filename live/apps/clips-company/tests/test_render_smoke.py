"""End-to-end smoke: render_opts -> EditList -> ffmpeg, with a caption burn.

Proves the contract modules compose on a real file: a 6s test clip is cut to
two keep-ranges, a mute is applied, and word-synced captions are burned in —
one ffmpeg call, then probed.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine.caption_style import build_ass, build_caption_lines  # noqa: E402
from engine.edit_list import EditList, apply_ffmpeg  # noqa: E402
from engine.render_contract import clean_render_opts, output_name  # noqa: E402

FFMPEG = shutil.which("ffmpeg")


def _probe_duration(path: Path) -> float:
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", str(path)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    for line in (r.stderr or "").splitlines():
        if line.strip().startswith("Duration:"):
            h, m, s = line.split("Duration:")[1].split(",")[0].strip().split(":")
            return int(h) * 3600 + int(m) * 60 + float(s)
    raise AssertionError("no Duration")


@unittest.skipUnless(FFMPEG, "ffmpeg not on PATH")
class RenderSmokeTest(unittest.TestCase):
    def test_cut_mute_and_burn(self):
        d = Path(tempfile.mkdtemp(prefix="render-smoke-"))
        self.addCleanup(shutil.rmtree, d, ignore_errors=True)
        src = d / "src.mp4"
        subprocess.run(
            [FFMPEG, "-hide_banner", "-nostats", "-y",
             "-f", "lavfi", "-i", "testsrc2=size=320x240:rate=15:duration=6",
             "-f", "lavfi", "-i", "sine=frequency=440:duration=6",
             "-c:v", "libx264", "-c:a", "aac", "-shortest", str(src)],
            capture_output=True, timeout=120, check=True,
        )

        words = [{"word": f"w{i}", "start": float(i), "end": float(i + 1)}
                 for i in range(6)]
        lines = build_caption_lines(words, 0.0, 6.0, words_per_caption=3)
        (d / "cap.ass").write_text(build_ass(lines, {"uppercase": True}),
                                   encoding="utf-8")

        opts = clean_render_opts(
            {"crop": "center", "captions": True,
             "edit": {"keep": [[0, 2], [4, 6]], "mutes": [[4, 5]]}},
            duration=6,
        )
        edit = EditList.from_dict(opts["edit"], 6)
        dst = d / output_name(0, 6)
        # relative ASS path: ffmpeg's filter parser eats absolute-path colons
        cwd = Path.cwd()
        try:
            os.chdir(d)
            apply_ffmpeg(src, dst, edit, extra_vf=["subtitles=cap.ass"])
        finally:
            os.chdir(cwd)

        self.assertTrue(dst.exists())
        # keep total is 4s; the muted original 4..5 lands at output 2..3
        self.assertAlmostEqual(_probe_duration(dst), 4.0, delta=0.4)
        r = subprocess.run(
            [FFMPEG, "-hide_banner", "-nostats", "-i", str(dst),
             "-af", "silencedetect=noise=-32dB:d=0.4", "-f", "null", "-"],
            capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=120,
        )
        self.assertIn("silence_start", r.stderr or "")


if __name__ == "__main__":
    unittest.main(verbosity=2)
