"""End-to-end orchestrator smoke: REAL ffmpeg renders, probed.

Synthetic sources (testsrc2 + sine), every framing branch exercised, the
fast path / two-pass split verified, GPU->CPU fallback forced, and cancel
discipline checked on a real intermediate.
"""
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine import encoding, media, render_orchestrator as ro  # noqa: E402

FFMPEG = shutil.which("ffmpeg")
WORDS = [{"word": f"w{i}", "start": float(i), "end": float(i + 1)} for i in range(12)]


def _make_source(path: Path, size: str, seconds: int):
    subprocess.run(
        [FFMPEG, "-hide_banner", "-nostats", "-y",
         "-f", "lavfi", "-i", f"testsrc2=size={size}:rate=15:duration={seconds}",
         "-f", "lavfi", "-i", f"sine=frequency=440:duration={seconds}",
         "-c:v", "libx264", "-preset", "veryfast", "-c:a", "aac", "-shortest",
         str(path)],
        capture_output=True, timeout=180, check=True,
    )


@unittest.skipUnless(FFMPEG, "ffmpeg not on PATH")
class OrchestratorSmokeTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = Path(tempfile.mkdtemp(prefix="orch-smoke-"))
        cls.src = cls.d / "src.mp4"
        cls.vsrc = cls.d / "vertical.mp4"
        _make_source(cls.src, "1280x720", 12)
        _make_source(cls.vsrc, "540x960", 6)

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.d, ignore_errors=True)

    def out(self, name):
        d = self.d / name
        d.mkdir(exist_ok=True)
        return d

    def req(self, out_dir, **kw):
        base = dict(source=self.src, start=2.0, end=8.0, out_dir=out_dir,
                    words=WORDS)
        base.update(kw)
        return ro.RenderRequest(**base)

    def test_standard_center_single_pass(self):
        res = ro.render_clip(self.req(self.out("std"), opts={"crop": "center"}))
        self.assertTrue(res.fast_path)
        self.assertEqual(res.stages, ["prepare", "timeline", "compose"])
        self.assertEqual(res.framing, "standard")
        info = media.probe(res.path)
        self.assertEqual((info.width, info.height), (1080, 1920))
        self.assertAlmostEqual(info.duration, 6.4, delta=0.5)  # 6s + END_PAD
        self.assertTrue(info.has_audio)
        self.assertIn(res.encoder.split(" ")[0],
                      {"cpu", "nvenc", "amf", "qsv", "videotoolbox"})
        # no scratch left behind
        self.assertEqual(list(res.path.parent.glob("*.ass")), [])
        self.assertEqual(list(res.path.parent.glob("*.src.mp4")), [])

    def test_edit_two_pass_with_remapped_mute(self):
        res = ro.render_clip(self.req(self.out("edit"), opts={
            "edit": {"keep": [[0, 2], [4, 7]], "mutes": [[4, 5]], "speed": 1.2}}))
        self.assertFalse(res.fast_path)
        info = media.probe(res.path)
        # keep [4,7] clamps to the 6s window -> [4,6]: 4s kept / 1.2x
        self.assertAlmostEqual(info.duration, 4.0 / 1.2, delta=0.5)
        self.assertEqual((info.width, info.height), (1080, 1920))
        # the mute (original 4..5 -> edited 2..3 -> /1.2) is audible silence
        r = subprocess.run(
            [FFMPEG, "-hide_banner", "-nostats", "-i", str(res.path),
             "-af", "silencedetect=noise=-32dB:d=0.4", "-f", "null", "-"],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
            timeout=120)
        self.assertIn("silence_start", r.stderr or "")
        self.assertEqual(list(res.path.parent.glob("*.src.mp4")), [])

    def test_gaming_split_layout(self):
        res = ro.render_clip(self.req(self.out("game"), opts={
            "gaming": {"preset": "split",
                       "cam": [0.02, 0.6, 0.3, 0.35],
                       "game_box": [0.32, 0.0, 0.68, 1.0]}}))
        self.assertEqual(res.framing, "gaming")
        self.assertIn("gaming", res.opts)          # kept: it actually rendered
        info = media.probe(res.path)
        self.assertEqual((info.width, info.height), (1080, 1920))
        self.assertAlmostEqual(info.duration, 6.4, delta=0.6)

    def test_longform_profile(self):
        res = ro.render_clip(self.req(self.out("long"), opts={"profile": "longform"}))
        self.assertEqual(res.framing, "longform")
        info = media.probe(res.path)
        self.assertEqual((info.width, info.height), (1920, 1080))

    def test_letterbox_fit_blur(self):
        res = ro.render_clip(self.req(self.out("lb"), opts={"crop": "letterbox"}))
        info = media.probe(res.path)
        self.assertEqual((info.width, info.height), (1080, 1920))
        self.assertAlmostEqual(info.duration, 6.4, delta=0.5)

    def test_vertical_live_single_encode(self):
        res = ro.render_clip(self.req(self.out("vl"), source=self.vsrc,
                                      start=0.0, end=4.0,
                                      opts={"vertical_live": True}))
        self.assertEqual(res.framing, "vertical_live")
        self.assertTrue(res.fast_path)
        info = media.probe(res.path)
        self.assertEqual((info.width, info.height), (1080, 1920))
        self.assertAlmostEqual(info.duration, 4.4, delta=0.5)

    def test_hw_encoder_failure_falls_back_to_cpu(self):
        encoding.reset_cache()
        self.addCleanup(encoding.reset_cache)
        with mock.patch.object(encoding, "select",
                               return_value=("fakehw", ["-c:v", "no_such_encoder_xyz"])):
            res = ro.render_clip(self.req(self.out("fb"), start=0.0, end=2.0,
                                          opts={"captions": False}))
        self.assertEqual(res.encoder, "cpu (fallback)")
        self.assertTrue(res.path.exists())
        self.assertGreater(res.path.stat().st_size, 0)

    def test_cancel_mid_render_cleans_intermediate(self):
        calls = {"n": 0}
        def cancel():
            calls["n"] += 1
            return calls["n"] >= 4   # entry/prepare/timeline ok; stop before compose
        d = self.out("cancel")
        with self.assertRaises(ro.RenderCancelled):
            ro.render_clip(self.req(d, opts={
                "edit": {"keep": [[0, 2], [4, 6]]}}, cancel=cancel))
        self.assertEqual(list(d.glob("*.mp4")), [])   # intermediate + final gone
        self.assertEqual(list(d.glob("*.ass")), [])

    # --- title cards + sound effects -------------------------------------
    @staticmethod
    def _rms_profile(path: Path) -> dict:
        """Per-second max RMS (dB) from decoded PCM — no ffmpeg metadata
        timestamp ambiguity."""
        import array
        r = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le",
             "-ac", "1", "-ar", "16000", "-"],
            capture_output=True, timeout=120)
        samples = array.array("f")
        samples.frombytes(r.stdout or b"")
        win = 1600                                    # 0.1 s
        per: dict[int, float] = {}
        for sec in range(len(samples) // (win * 10)):
            chunk = samples[sec * win * 10:(sec + 1) * win * 10]
            peak = max((abs(x) for x in chunk), default=0.0)
            per[sec] = 20.0 * __import__("math").log10(peak) if peak > 0 else -90.0
        return per

    def test_title_card_and_sfx_hit(self):
        res = ro.render_clip(self.req(self.out("title"), start=0.0, end=3.0,
                                      opts={"captions": False,
                                            "title": {"text": "HE DID WHAT",
                                                      "style": "pop", "seconds": 2.0},
                                            "sfx": [{"name": "hit", "at": 1.0,
                                                     "gain": 3.0}]}))
        info = media.probe(res.path)
        self.assertAlmostEqual(info.duration, 3.4, delta=0.5)
        rms = self._rms_profile(res.path)
        base = min(v for s, v in rms.items() if s < 1)     # quiet voice bed
        peak = max((v for s, v in rms.items() if 1 <= s < 2), default=-90.0)
        self.assertGreater(peak, base + 6)       # the hit audibly lands at t=1
        # frame proof saved for the visual check
        subprocess.run([FFMPEG, "-hide_banner", "-nostats", "-y", "-ss", "0.5",
                        "-i", str(res.path), "-frames:v", "1",
                        str(self.d / "title_frame.png")],
                       capture_output=True, check=True, timeout=60)

    def test_vfx_zoom_shake_flash_render(self):
        res = ro.render_clip(self.req(self.out("vfx"), start=0.0, end=4.0,
                                      opts={"captions": False,
                                            "zoom": [{"at": 1.0, "scale": 1.8,
                                                      "duration": 0.5}],
                                            "shake": {"at": 2.0, "seconds": 0.4,
                                                      "intensity": 12},
                                            "flash": [{"at": 2.0, "seconds": 0.12}]}))
        info = media.probe(res.path)
        self.assertAlmostEqual(info.duration, 4.4, delta=0.5)
        self.assertEqual((info.width, info.height), (1080, 1920))
        for t, name in ((1.4, "vfx_zoom"), (2.05, "vfx_flash")):
            subprocess.run([FFMPEG, "-hide_banner", "-loglevel", "error", "-y",
                            "-ss", str(t), "-i", str(res.path), "-frames:v", "1",
                            str(self.d / f"{name}.png")],
                           capture_output=True, check=True, timeout=60)


if __name__ == "__main__":
    unittest.main(verbosity=2)