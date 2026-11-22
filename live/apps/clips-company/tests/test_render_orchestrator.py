"""Orchestrator planning, cancel discipline, scratch cleanup, stage registry.

No ffmpeg here: media.probe is stubbed. Real renders live in
test_orchestrator_smoke.py.
"""
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from engine import media, render_orchestrator as ro  # noqa: E402
from engine.edit_list import RenderError  # noqa: E402

INFO = media.MediaInfo(width=1280, height=720, fps=30.0, duration=60.0, has_audio=True)
WORDS = [{"word": f"w{i}", "start": float(i), "end": float(i + 1)} for i in range(12)]


class OrchestratorTest(unittest.TestCase):
    def setUp(self):
        self.d = Path(tempfile.mkdtemp(prefix="orch-test-"))
        self.addCleanup(lambda: __import__("shutil").rmtree(self.d, ignore_errors=True))
        self.src = self.d / "src.mp4"
        self.src.write_bytes(b"fake")
        self._probe = mock.patch.object(media, "probe", return_value=INFO)
        self._probe.start()
        self.addCleanup(self._probe.stop)
        self._stages = ro.STAGES[:]
        self.addCleanup(lambda: ro.STAGES.__setitem__(slice(None), self._stages))

    def req(self, **kw):
        base = dict(source=self.src, start=2.0, end=8.0, out_dir=self.d,
                    words=WORDS, encoder="cpu")
        base.update(kw)
        return ro.RenderRequest(**base)

    def test_fast_path_plan_pad_and_name(self):
        ctx = ro.plan_render(self.req())
        self.assertTrue(ctx.fast_path)
        self.assertAlmostEqual(ctx.pad, 0.4)
        self.assertAlmostEqual(ctx.cut_end, 8.4)
        self.assertAlmostEqual(ctx.out_duration, 6.4)
        self.assertEqual(ctx.final_path.name, "clip_00002-00008.mp4")
        self.assertEqual(ctx.framing.mode, "standard")
        self.assertIsNotNone(ctx.ass_path)
        self.assertIn("W2 W3 W4", ctx.ass_path.read_text(encoding="utf-8"))

    def test_whole_disables_pad(self):
        ctx = ro.plan_render(self.req(opts={"whole": True}))
        self.assertEqual(ctx.pad, 0.0)
        self.assertAlmostEqual(ctx.cut_end, 8.0)

    def test_stop_by_clamps_pad(self):
        ctx = ro.plan_render(self.req(opts={"stop_by": 6.2}))  # duration 6
        self.assertAlmostEqual(ctx.pad, 0.2)

    def test_captions_off_writes_no_ass(self):
        ctx = ro.plan_render(self.req(opts={"captions": False}))
        self.assertIsNone(ctx.ass_path)

    def test_user_corrected_lines_win(self):
        ctx = ro.plan_render(self.req(opts={
            "caption_lines": [{"start": 0.0, "end": 2.0, "text": "my fix"}]}))
        text = ctx.ass_path.read_text(encoding="utf-8")
        self.assertIn("MY FIX", text)
        self.assertNotIn("W2 W3 W4", text)

    def test_edit_forces_two_pass_and_remaps_duration(self):
        ctx = ro.plan_render(self.req(opts={
            "edit": {"keep": [[0, 2], [4, 6]], "speed": 2.0}}))
        self.assertFalse(ctx.fast_path)
        self.assertAlmostEqual(ctx.out_duration, 2.0)  # 4s kept / 2x
        # captions remapped onto the edited timeline (w4..w6 -> 2..4 /2x)
        self.assertIsNotNone(ctx.ass_path)

    def test_tracker_needs_file_forces_intermediate(self):
        class Detector:
            needs_file = True
            def compute_tracking(self, path, **kw):
                return {"mode": "track", "path": [(0.0, 0.5)]}
        ctx = ro.plan_render(self.req(tracker=Detector()))
        self.assertFalse(ctx.fast_path)

    def test_gaming_decline_is_recorded(self):
        ctx = ro.plan_render(self.req(opts={"gaming": {"preset": "split"}}))
        self.assertEqual(ctx.framing.mode, "standard")
        self.assertIn("no cam box", ctx.framing.reason)

    def test_cancel_on_entry(self):
        req = self.req(cancel=lambda: True)
        with self.assertRaises(ro.RenderCancelled):
            ro.plan_render(req)
        with self.assertRaises(ro.RenderCancelled):
            ro.render_clip(req)

    def test_cancel_between_stages_cleans_scratch(self):
        calls = {"n": 0}
        def cancel():
            calls["n"] += 1
            return calls["n"] >= 3   # entry, prepare ok; cancel before timeline
        with self.assertRaises(ro.RenderCancelled):
            ro.render_clip(self.req(cancel=cancel))
        self.assertEqual(list(self.d.glob("*.ass")), [])      # scratch cleaned
        self.assertEqual(list(self.d.glob("*.mp4")), [self.src])  # no final

    def test_stage_error_not_masked_by_cleanup(self):
        def boom(ctx):
            raise ValueError("the real render error")
        ro.insert_stage("boom", boom, after="prepare")
        with self.assertRaisesRegex(ValueError, "the real render error"):
            ro.render_clip(self.req())
        self.assertEqual(list(self.d.glob("*.ass")), [])  # cleanup still ran

    def test_declined_gaming_not_persisted(self):
        # stub the ffmpeg stages: write a fake final so the result probe works
        ro.remove_stage("timeline")
        ro.remove_stage("compose")
        def fake_compose(ctx):
            ctx.final_path.write_bytes(b"fake")
            ctx.encoder = "cpu"
        ro.insert_stage("compose", fake_compose)
        res = ro.render_clip(self.req(opts={"gaming": {"preset": "split"}}))
        self.assertEqual(res.framing, "standard")
        self.assertNotIn("gaming", res.opts)   # saved as what it got

    def test_stage_registry_positioning(self):
        ro.insert_stage("extra", lambda ctx: None, before="compose")
        names = [n for n, _ in ro.STAGES]
        self.assertEqual(names, ["prepare", "timeline", "extra", "compose"])
        with self.assertRaises(ValueError):
            ro.insert_stage("extra", lambda ctx: None)
        ro.remove_stage("extra")
        self.assertEqual([n for n, _ in ro.STAGES], ["prepare", "timeline", "compose"])

    def test_empty_window_refused(self):
        with self.assertRaises(RenderError):
            ro.plan_render(self.req(start=5.0, end=5.0))

    def test_title_burned_even_with_captions_off(self):
        ctx = ro.plan_render(self.req(opts={
            "captions": False,
            "title": {"text": "KAI REACTS", "style": "lower_third", "seconds": 2}}))
        self.assertIsNotNone(ctx.ass_path)
        text = ctx.ass_path.read_text(encoding="utf-8")
        self.assertIn("Style: Title,Arial Black,100", text)
        self.assertIn("Dialogue: 3,", text)
        self.assertIn("KAI REACTS", text)

    def test_unknown_sfx_is_hard_error(self):
        with self.assertRaisesRegex(RenderError, "available"):
            ro.plan_render(self.req(opts={"sfx": [{"name": "vine_boom", "at": 1}]}))

    def test_sfx_resolved_at_plan_time(self):
        ctx = ro.plan_render(self.req(opts={
            "sfx": [{"name": "boom", "at": 2.5, "gain": 0.8}]}))
        self.assertEqual(len(ctx.sfx), 1)
        self.assertEqual(ctx.sfx[0]["path"].stem, "boom")
        self.assertEqual(ctx.sfx[0]["at"], 2.5)
        self.assertTrue(ctx.sfx[0]["path"].exists())


if __name__ == "__main__":
    unittest.main(verbosity=2)