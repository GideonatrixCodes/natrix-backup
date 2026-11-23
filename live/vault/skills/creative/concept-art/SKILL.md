---
name: concept-art
description: Concept art and key art briefs plus real generated artwork.
version: 1.0.0
author: Natrix (GideoNatrix)
license: MIT
platforms: [windows, linux, macos]
metadata:
  hermes:
    tags: [creative, concept-art, key-art, thumbnails, PIL, pillow, palette, art-direction, assets]
    related_skills: [claude-design, visual-asset-compositing, meshy:meshy-3d]
---

# Concept Art & Key Art

Use when a creative subtask asks for visual direction, a concept-art brief, key art,
thumbnails, social cards or design assets for a site / panel / clip - and when the
deliverable is artwork plus a direction document rather than implemented software.

Distinct from `claude-design` (rendered HTML artifacts) and `visual-asset-compositing`
(compositing the repo's own sprite corpus). This skill is for authoring original artwork
and the brief that specifies it.

## When to Use

- A creative subtask asks for a concept-art brief, art direction, key art, thumbnails, a
  social/OG card, or design assets for a site, panel, video or clip.
- The deliverable is artwork plus a direction document, and the brief explicitly says not to
  implement software.
- An image-generation tool is unavailable or credential-gated and the artwork still has to
  exist.

Do not use for rendered HTML artifacts (`claude-design`), for compositing the repo's own
sprite corpus (`visual-asset-compositing`), or for 3D models (`meshy:meshy-3d`).

## Always-on rules

1. **Artwork must be real files on disk.** A brief alone is not the deliverable when the
   task says to produce the visual direction and any actual artwork the tools support.
   Generate the assets, then record absolute paths and byte sizes read back from disk.
2. **Probe image generation before committing to it.** Text-to-image tools are
   credential-gated: Meshy needs `MESHY_API_KEY` in the MCP client `env` block, and
   connectors return `CONNECTION_REQUIRED` until the user links them. Fire one cheap
   probe first; if it is gated, go procedural. Do not stall the task waiting on a key, and
   never fabricate an image or substitute downloaded / stock art.
3. **Never fabricate renders.** If no generator is available, say so plainly in the
   deliverable and ship the honest fallback. A fabricated image is a failed task.
4. **Lock the palette as hex before drawing anything.** One primary accent, one secondary,
   at most one spice colour. Every generated asset is then measurable against those values.
5. **Keep legible text out of the raster.** Headlines, labels and UI copy live in
   HTML/CSS so they stay sharp, editable and translatable. Art prompts must end with
   "no text, no watermark, no logos"; composite a headline onto a social card only as a
   separate overlay layer.
6. **Name assets by purpose and slot** (`hero-city.png`, `proj-1.png`, `og-cover.png`) -
   never by the date or the incident they came from.
7. **Verify against the locked palette, not by eye.** Measure accent coverage and
   luminance per file, and confirm the text-overlay zone is dark enough for the headline.
   Report the measured numbers.
8. **State the verification method honestly.** If a vision call returned an image with no
   transcript, say so and report the programmatic checks instead of implying you looked at
   the render.

9. **Array-to-image safety.** Pillow is strict about dtypes and channel counts, and the
   cost is a mid-script crash on the same line twice:
   - `Image.fromarray()` rejects `float32`/`float64` arrays — cast with `.astype(np.uint8)`
     first, every time.
   - `Image.fromarray(x, "RGBA")` needs 4 channels. A 3-channel RGB array must be
     `np.dstack([rgb, alpha])` first.
   - Boolean-mask indexing a 3D array along axis 0 keeps the trailing dims: `arr[m]` has
     shape `(count, w, 3)`, so an RHS of `(count, 3)` does not broadcast — add a column axis
     with `[..., None, :]` before assigning.

Every generated asset must pass these three rules before `save()`; the verifier catches the
rest.

## Procedure

1. **Write the brief first.** One-line art direction; style table; locked palette hex;
   composition map; type scale; text-overlay spec (which string sits where, and that it is
   placed in the page, not baked into art); motion spec; asset spec table with pixel sizes;
   emotion map; handoff. Save as `<project>/concept-art-brief.md`.
2. **Probe the image generators.** Try the fastest one. On a credential error, record the
   exact fix in the brief's provenance section and move on - do not retry-loop.
3. **Generate the assets** with the seeded recipe in
   `references/procedural-key-art-pillow.md`: one deterministic script that regenerates the
   whole set byte-identically.
4. **Verify** with `scripts/verify_art.py`: per-file byte size, accent coverage against the
   locked hex, mean luminance, left/right luminance split for overlay safety, and an ASCII
   luminance map to confirm composition.
5. **Append a DELIVERED section** to the brief: real paths, sizes, measured numbers, a
   provenance note naming which generators were unavailable and why, and the verification
   method used.
6. **Hand off** with the asset spec, the fallback notes and the exact token / credential fix
   needed for the photographic route. Do not implement software unless asked.

## Pitfalls

- **Do not bake text into key art.** Anything legible in a PNG is uneditable and
  untranslatable. Keep it in the page; composite only the H1 onto a social card.
- **Neon drawn only as a blurred glow reads as dim.** A 6px stroke blurred 12px loses most
  of its peak, so coverage against the locked hex comes back near zero. Draw a crisp pass on
  the base image in addition to the bloom layer, then measure.
- **Degenerate polygons silently vanish.** An isometric cube top face built from a wrong
  vertex collapses to a triangle and the cube reads as a notch in the ASCII map. Sample the
  polygon's pixels before moving on.
- **Pillow mode mismatches crash mid-composite.** `alpha_composite` needs matching modes and
  `ImageChops.screen` needs RGB on both sides - normalise inside the helper, not at each
  call site.
- **`ImageDraw.rectangle` rejects `y1 < y0`.** Compute corners with min/max; never from a
  subtraction that can go negative.
- **Measure whether an accent is loud enough - do not eyeball it.** Coverage percentages
  against the locked hex catch a too-dark render that still looks fine in a downscaled map.
- **A vision call can return an image with no transcript.** Do not retry-loop; verify
  programmatically (palette coverage, luminance, ASCII map) and name the method used.

## Support files

- `references/procedural-key-art-pillow.md` - seeded PIL/numpy recipe: gradients, skyline
  silhouettes with lit windows, screen-blended bloom, wet-asphalt reflection, rain,
  scanlines, vignette, and the measurement code.
- `scripts/verify_art.py` - re-runnable verifier for a generated asset folder: byte sizes,
  accent coverage vs locked hex, luminance split, ASCII luminance map.
