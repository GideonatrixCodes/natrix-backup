"""The render orchestrator: cut -> edit -> frame -> captions -> encode.

Slice 1 of the own-engine build (docs/clips-kitty-engine-map.md §10.2),
mirroring Clips Kitty's `_render_files` branch tree (§8.1) around the landed
contract modules. AGPL-derived, personal use only.

Design rules kept from Kitty:
- Pure file work: NO database access, NO LLM call — safe in a worker thread.
- Every edit is data (`render_opts`), re-applied fresh on every render; the
  source VOD is never touched.
- Manual edits land BEFORE tracking, so the tracker and captions see the
  edited timeline; captions are remapped through keep-cuts and speed.
- Deterministic output name: re-runs overwrite, never pile up.
- Cancel checked on entry and between stages; scratch cleaned in a finally
  that NEVER raises (a cleanup error must not mask the real render error).
- END_PAD past the transcript end unless `whole`; `stop_by` clamps the pad.

Optimization over Kitty's 2-3 encodes:
- NO manual edits  -> ONE ffmpeg call: input-seek cut + framing + caption
  burn + color + loudnorm, straight to the final file (the fast path).
- Manual edits     -> TWO: cut+edit merged into one call (apply_ffmpeg with
  seek), then the framing pass. Intermediates skip loudnorm (no double pump).
- GPU encode (probed NVENC/AMF/QSV) with a one-shot CPU fallback per render.

Extensibility seams (built for the next slices, no surgery needed):
- STAGES registry      -> insert_stage() adds a step (watermark, outro, ...).
- framing.register_framer() -> podcast / sport modes plug into the branch tree.
- req.tracker          -> any object with compute_tracking(path, ...) and a
  `needs_file` flag; CenterTracker is the default until the slice-2 port.
"""

from __future__ import annotations

import copy
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

from engine import encoding, media, sfx, vfx
from engine.caption_style import (append_hook, append_title, build_ass,
                                  build_caption_lines, clean_style, remap_lines)
from engine.color_filters import combined_chain
from engine.cropper import CenterTracker, gaming_boxes_px, gaming_graph, vertical_graph
from engine.edit_list import EditList, RenderError, apply_ffmpeg
from engine.framing import Framing, fit_filter, resolve_framing
from engine.render_contract import (BIAS_SHIFT, END_PAD, clean_render_opts,
                                    output_name, scratch_cleanup)


class RenderCancelled(RuntimeError):
    """The job was cancelled before/between stages; no clip is produced."""


@dataclass
class RenderRequest:
    source: Path | str
    start: float                      # clip window, SOURCE timeline seconds
    end: float
    out_dir: Path | str
    opts: dict | None = None          # raw render_opts (cleaned inside)
    defaults: dict = field(default_factory=dict)   # job-level: captions,
    #   normalize_audio, caption_style, vertical, vertical_live, gaming, filter, whole
    words: list[dict] = field(default_factory=list)  # timed transcript words,
    #   SOURCE timeline ({"word","start","end"}) — captions are built from these
    language: str = "en"
    cancel: Callable[[], bool] | None = None
    tracker: object | None = None     # compute_tracking(path, force_fit_blur=...)
    ffmpeg_exe: str | None = None
    encoder: str = "auto"             # auto | nvenc | amf | qsv | videotoolbox | cpu
    timeout: float = 1800


@dataclass
class Ctx:
    req: RenderRequest
    opts: dict = field(default_factory=dict)
    framing: Framing | None = None
    edit: EditList | None = None
    src_size: tuple = (0, 0)
    fps: float = 30.0
    has_audio: bool = True
    duration: float = 0.0             # end - start (unpadded)
    pad: float = 0.0
    cut_end: float = 0.0
    out_duration: float = 0.0         # estimate of the finished clip's length
    final_path: Path | None = None
    intermediate: Path | None = None  # None = fast path (compose seeks source)
    ass_path: Path | None = None
    scratch: list = field(default_factory=list)
    fast_path: bool = False
    encoder: str = ""
    sfx: list = field(default_factory=list)       # resolved: {"path","at","gain"}
    stages_run: list = field(default_factory=list)
    timings: dict = field(default_factory=dict)


@dataclass
class RenderResult:
    path: Path
    opts: dict                        # persisted render_opts (what was applied)
    framing: str
    encoder: str
    duration: float
    fast_path: bool
    stages: list
    timings: dict
    reason: str = ""


# --- stage registry ----------------------------------------------------------
StageFn = Callable[[Ctx], None]
STAGES: list[tuple[str, StageFn]] = []


def insert_stage(name: str, fn: StageFn, *, before: str | None = None,
                 after: str | None = None) -> None:
    """Add/replace a pipeline step. Default: append. `before`/`after` name an
    existing stage. This is the seam for watermark, outro cards, etc."""
    if any(n == name for n, _ in STAGES):
        raise ValueError(f"stage {name!r} already registered")
    if before is not None:
        idx = next(i for i, (n, _) in enumerate(STAGES) if n == before)
    elif after is not None:
        idx = next(i for i, (n, _) in enumerate(STAGES) if n == after) + 1
    else:
        idx = len(STAGES)
    STAGES.insert(idx, (name, fn))


def remove_stage(name: str) -> None:
    for i, (n, _) in enumerate(STAGES):
        if n == name:
            STAGES.pop(i)
            return


def _check_cancel(req: RenderRequest) -> None:
    if req.cancel is not None and req.cancel():
        raise RenderCancelled("render cancelled")


def _normalized(req: RenderRequest) -> RenderRequest:
    """Absolute source/out_dir: compose runs ffmpeg with cwd=out_dir, so a
    relative source path would resolve against the wrong directory."""
    clone = copy.copy(req)
    clone.source = Path(req.source).expanduser().resolve()
    clone.out_dir = Path(req.out_dir).expanduser().resolve()
    return clone


# --- stages ------------------------------------------------------------------
def _prepare(ctx: Ctx) -> None:
    """Plan everything that is data: opts, framing, edit, captions, paths."""
    req = ctx.req
    raw = req.opts if isinstance(req.opts, dict) else {}
    ctx.duration = float(req.end) - float(req.start)
    if ctx.duration <= 0:
        raise RenderError(f"empty clip window: {req.start}..{req.end}")
    info = media.probe(req.source, req.ffmpeg_exe)
    ctx.src_size = (info.width, info.height)
    ctx.fps = info.fps
    ctx.has_audio = info.has_audio

    ctx.opts = clean_render_opts(raw, duration=ctx.duration)
    # D33: "gaming": null in the RAW opts is explicitly off (the cleaner drops
    # nulls, so the decision is carried here).
    gaming_off = "gaming" in raw and raw["gaming"] is None
    ctx.framing = resolve_framing(ctx.opts, req.defaults, ctx.src_size,
                                  gaming_off=gaming_off)

    ctx.edit = EditList.from_dict(ctx.opts.get("edit"), ctx.duration)
    if ctx.edit is not None and not ctx.has_audio:
        raise RenderError("manual edits need an audio stream (source has none)")

    defaults = req.defaults
    whole = bool(ctx.opts.get("whole") or defaults.get("whole"))
    ctx.pad = 0.0 if whole else END_PAD
    stop = ctx.opts.get("stop_by")
    if isinstance(stop, (int, float)) and float(stop) >= ctx.duration - 0.01:
        ctx.pad = max(0.0, min(ctx.pad, float(stop) - ctx.duration))
    ctx.cut_end = float(req.end) + ctx.pad

    if ctx.edit is not None:
        # final_duration() ALREADY divides by speed; the keep-less case must
        # include the pad (the whole padded intermediate survives the cut).
        if ctx.edit.keep:
            ctx.out_duration = ctx.edit.final_duration()
        else:
            ctx.out_duration = (ctx.duration + ctx.pad) / ctx.edit.speed
    else:
        ctx.out_duration = ctx.duration + ctx.pad

    out_dir = Path(req.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    stem = output_name(float(req.start), float(req.end))[:-4]
    ctx.final_path = out_dir / output_name(float(req.start), float(req.end))

    # Captions: user-corrected lines win; else build from the transcript words;
    # cuts/speed remap them onto the edited timeline BEFORE the burn.
    captions_on = bool(ctx.opts.get("captions", defaults.get("captions", True)))
    style = ctx.opts.get("caption_style") or defaults.get("caption_style")
    lines: list[dict] = []
    if captions_on:
        lines = ctx.opts.get("caption_lines")
        if lines is None:
            wpc = clean_style(style)["words_per_caption"]
            lines = build_caption_lines(req.words, float(req.start), float(req.end), wpc)
        if ctx.edit is not None and (ctx.edit.keep is not None
                                     or abs(ctx.edit.speed - 1.0) >= 0.01):
            lines = remap_lines(lines, ctx.edit)
    hook = ctx.edit.hook if ctx.edit is not None else None
    title = ctx.opts.get("title")
    if lines or hook or title:
        ass = build_ass(lines, style, language=req.language,
                        canvas=ctx.framing.canvas, clip_id=stem)
        if hook:
            ass = append_hook(ass, hook, ctx.framing.canvas, req.language)
        if title:
            ass = append_title(ass, title, ctx.framing.canvas, req.language)
        ctx.ass_path = out_dir / f"{stem}.ass"
        ctx.ass_path.write_text(ass, encoding="utf-8")
        ctx.scratch.append(ctx.ass_path)

    # Sound effects: names -> library files NOW (unknown name = hard error with
    # the available list); mixed onto the final timeline in compose.
    for item in ctx.opts.get("sfx", []):
        path = sfx.resolve(item["name"])
        ctx.sfx.append({"path": path, "at": float(item["at"]),
                        "gain": float(item["gain"])})

    tracker = req.tracker if req.tracker is not None else CenterTracker()
    needs_file = bool(getattr(tracker, "needs_file", False))
    ctx.fast_path = ctx.edit is None and not needs_file


def _timeline(ctx: Ctx) -> None:
    """Produce the clip-relative intermediate — or skip it (fast path).
    Cut + manual edits merge into ONE ffmpeg call via apply_ffmpeg(seek=...).
    """
    if ctx.fast_path:
        return
    req = ctx.req
    out_dir = Path(req.out_dir)
    stem = output_name(float(req.start), float(req.end))[:-4]
    intermediate = out_dir / f"{stem}.src.mp4"
    ctx.scratch.append(intermediate)
    if ctx.edit is not None:
        apply_ffmpeg(req.source, intermediate, ctx.edit,
                     ffmpeg_exe=req.ffmpeg_exe, preset="veryfast",
                     seek=(float(req.start), ctx.cut_end), timeout=req.timeout)
    else:
        cmd = [media.ffmpeg_exe(req.ffmpeg_exe), "-hide_banner", "-nostats", "-y",
               "-ss", f"{float(req.start):.3f}", "-to", f"{ctx.cut_end:.3f}",
               "-i", str(req.source), "-map", "0:v", "-map", "0:a?",
               *encoding.CPU_ARGS, "-af", encoding.SYNC,
               "-c:a", "aac", "-b:a", "160k", str(intermediate)]
        media.run(cmd, timeout=req.timeout)
    ctx.intermediate = intermediate


def _tracking_for(ctx: Ctx) -> dict:
    """The crop decision: editor overrides first, then the tracker (§8.1)."""
    crop_mode = ctx.opts.get("crop", "track")
    if crop_mode == "center":
        return {"mode": "track", "path": [(0.0, 0.5)]}
    tracker = ctx.req.tracker if ctx.req.tracker is not None else CenterTracker()
    path = ctx.intermediate if ctx.intermediate is not None else Path(ctx.req.source)
    tracking = tracker.compute_tracking(path, force_fit_blur=(crop_mode == "letterbox"))
    if crop_mode == "letterbox" and tracking.get("mode") == "fit_blur":
        # USER-forced letterbox = show the WHOLE frame (reaction/gaming mixes
        # need person + content); never crop tight to the detected person.
        tracking["region"] = None
    if tracking.get("mode") == "track" and crop_mode in ("bias_left", "bias_right"):
        shift = -BIAS_SHIFT if crop_mode == "bias_left" else BIAS_SHIFT
        tracking["path"] = [(t, x + shift) for t, x in tracking["path"]]
    return tracking


def _compose_cmd(ctx: Ctx, enc_args: list[str]) -> tuple[list[str], bool]:
    """Build the final ffmpeg call. Returns (cmd, needs_shortest)."""
    req = ctx.req
    framing = ctx.framing
    parts: list[str] = []
    v = "0:v"
    extra_inputs: list[str] = []
    shortest = False

    if framing.mode == "gaming":
        boxes = gaming_boxes_px(framing.gaming or {}, ctx.src_size)
        cw, ch = framing.canvas
        extra_inputs = ["-f", "lavfi", "-i",
                        f"color=c=black:s={cw}x{ch}:r={ctx.fps:.3f}:"
                        f"d={ctx.out_duration + 1.0:.3f}"]
        gparts, v = gaming_graph(framing.plan, boxes)
        parts += gparts
        shortest = True
    elif framing.mode == "standard":
        gparts, v = vertical_graph(v, _tracking_for(ctx), ctx.src_size, framing.canvas)
        parts += gparts
    elif framing.mode == "longform":
        fit = ("scale=1920:1080:force_original_aspect_ratio=decrease:flags=lanczos,"
               "pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1")
        parts.append(f"[{v}]{fit}[vfit]")
        v = "vfit"
    elif framing.mode == "vertical_live":
        fit = fit_filter(*ctx.src_size)
        if fit:
            parts.append(f"[{v}]{fit}[vfit]")
            v = "vfit"
    # horizontal: keep the source shape, no framing filter.

    # Time-based VFX (zooms / shake / flashes) sit between framing and colour,
    # so they behave identically on every layout.
    zparts, v = vfx.zoom_shake_filters(ctx.opts.get("zoom") or [],
                                       ctx.opts.get("shake"),
                                       framing.canvas, v)
    parts += zparts
    fparts, v = vfx.flash_filters(ctx.opts.get("flash") or [],
                                  framing.canvas, v)
    parts += fparts

    color = combined_chain(ctx.opts.get("filter") or req.defaults.get("filter"),
                           ctx.opts.get("adjust"))
    if color:
        parts.append(f"[{v}]{color}[vcolor]")
        v = "vcolor"
    if ctx.ass_path is not None:
        # basename + cwd: ffmpeg's filter parser eats absolute-path colons.
        parts.append(f"[{v}]subtitles={ctx.ass_path.name}[vsub]")
        v = "vsub"

    cmd = [media.ffmpeg_exe(req.ffmpeg_exe), "-hide_banner", "-nostats", "-y"]
    if ctx.intermediate is not None:
        cmd += ["-i", str(ctx.intermediate)]
    else:
        cmd += ["-ss", f"{float(req.start):.3f}", "-to", f"{ctx.cut_end:.3f}",
                "-i", str(req.source)]
    cmd += extra_inputs
    for s in ctx.sfx:
        cmd += ["-i", str(s["path"])]
    if parts:
        maps = ["-map", f"[{v}]"]
        if ctx.has_audio:
            normalize = bool(ctx.opts.get("normalize_audio",
                                          req.defaults.get("normalize_audio", True)))
            # Normalize the VOICE first, then mix effects on top: an effect
            # mixed before loudnorm makes the limiter duck the whole clip.
            parts.append("[0:a]aresample=async=1[amain]")
            a = "amain"
            if normalize:
                parts.append(f"[amain]{encoding.LOUDNORM}[anorm]")
                a = "anorm"
            mix = [f"[{a}]"]
            for i, s in enumerate(ctx.sfx):
                ms = int(round(float(s["at"]) * 1000))
                parts.append(f"[{i + 1}:a]adelay={ms}:all=1,"
                             f"volume={float(s['gain']):.2f}[sx{i}]")
                mix.append(f"[sx{i}]")
            if len(mix) > 1:
                parts.append("".join(mix)
                             + f"amix=inputs={len(mix)}:duration=first:normalize=0[aout]")
                a = "aout"
            maps += ["-map", f"[{a}]"]
        cmd += ["-filter_complex", ";".join(parts)] + maps
    else:
        cmd += ["-map", "0:v"]
        if ctx.has_audio:
            cmd += ["-map", "0:a"]
    if ctx.has_audio:
        cmd += ["-c:a", "aac", "-b:a", "160k"]
    cmd += enc_args
    cmd += ["-movflags", "+faststart"]
    if shortest:
        cmd += ["-shortest"]
    cmd += [str(ctx.final_path)]
    return cmd, shortest


def _compose(ctx: Ctx) -> None:
    """The framing pass: crop/layout + color + caption burn + loudnorm,
    GPU-encoded with a one-shot CPU fallback. Writes the final file directly
    (WRITE, not replace-in-place: a preview holding the file permits it).
    """
    name, args = encoding.select(ctx.req.encoder, ctx.req.ffmpeg_exe)
    ctx.encoder = name
    cmd, _ = _compose_cmd(ctx, args)
    try:
        media.run(cmd, timeout=ctx.req.timeout, cwd=Path(ctx.req.out_dir))
    except RenderError:
        if name == "cpu":
            raise
        # GPU encoder refused (VRAM pressure/driver limits): retry once on CPU.
        ctx.encoder = "cpu (fallback)"
        cmd, _ = _compose_cmd(ctx, encoding.CPU_ARGS)
        media.run(cmd, timeout=ctx.req.timeout, cwd=Path(ctx.req.out_dir))
    if not ctx.final_path.exists() or ctx.final_path.stat().st_size == 0:
        raise RenderError("ffmpeg reported success but the clip is missing/empty")


STAGES.extend([("prepare", _prepare), ("timeline", _timeline), ("compose", _compose)])


# --- entry points ------------------------------------------------------------
def plan_render(req: RenderRequest) -> Ctx:
    """Cancel-check + prepare only: the full render plan as data (no ffmpeg
    render). Useful for previews of what a render WOULD do, and for tests."""
    _check_cancel(req)
    ctx = Ctx(req=_normalized(req))
    _prepare(ctx)
    return ctx


def render_clip(req: RenderRequest) -> RenderResult:
    """Render one clip end-to-end. Pure file work; raises RenderError /
    RenderCancelled. Scratch is cleaned even on failure, and the cleanup
    never masks the real error.
    """
    _check_cancel(req)
    ctx = Ctx(req=_normalized(req))
    try:
        for name, fn in list(STAGES):
            _check_cancel(req)
            t0 = time.perf_counter()
            fn(ctx)
            ctx.stages_run.append(name)
            ctx.timings[name] = round(time.perf_counter() - t0, 3)
    finally:
        # NEVER raise from here (Kitty #74): a cleanup exception would replace
        # the real render error and throw away a clip that was already written.
        scratch_cleanup(*ctx.scratch)

    opts = dict(ctx.opts)
    # A gaming layout that declined is saved as what it got (standard), so a
    # re-render frames it the same way (§8.1 tail).
    if ctx.framing.mode != "gaming":
        opts.pop("gaming", None)
    info = media.probe(ctx.final_path, req.ffmpeg_exe)
    return RenderResult(
        path=ctx.final_path, opts=opts, framing=ctx.framing.mode,
        encoder=ctx.encoder, duration=info.duration, fast_path=ctx.fast_path,
        stages=list(ctx.stages_run), timings=dict(ctx.timings),
        reason=ctx.framing.reason,
    )