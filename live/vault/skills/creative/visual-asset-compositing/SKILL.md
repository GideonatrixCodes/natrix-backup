---
name: visual-asset-compositing
description: Compose visual assets from real sprite frames.
version: 1.0.0
author: Ed (GideoNatrix)
license: MIT
platforms: [windows, linux, macos]
metadata:
  hermes:
    tags: [creative, design, assets, sprites, compositing, thumbnails, overlays]
    related_skills: [blender, meshy]
---

# Visual Asset Compositing

Generate finished visual assets by compositing frames straight out of the repository's canonical asset library - never hand-drawn placeholders, never memory-fetched imagery. Covers thumbnails/overlays, roster preview cards, status overlays, and Starnet-style visual panels for the clips-company.

## When to Use

Use this skill whenever you need a finished visual built from the repository's own sprite/asset frames - thumbnails, overlays, roster/preview cards, status badges, or Starnet-style panels. Confirm the asset inventory on disk before drawing anything, and never generate body/name imagery any other way first.

## Always-on rules

1. **Source every element from the repo's canonical asset library.** Every asset must trace to a real file on disk.
2. **Inventory before designing** - confirm the characters/props directories exist and note the animated frames each animated char ships. Cross-check any prior inventory claim before trusting it.
3. **Resolve frames from the corpus, never by guess.** Flat preview -> `rot_*` facing frame; motion demo -> the `walk_*` sequence. Treat a missing/mismatched frame as a design blocker, not a retry. Respect canonical spelling (`plaguedoctor`).
4. **Match the product font, correctly.** Enumerate `jarvis-network/fonts/` before assuming a TTF exists — this repo ships only Orbitron `.woff2` (no Inter), and `PIL.ImageFont.truetype` cannot load a web-font `.woff2` (`OSError: cannot open resource`). Fall back to `ImageFont.load_default()` (bitmapped, small) or render labels out-of-band as a transparent PNG. When adding a run, confirm the exact filenames and that `truetype` opens them before you bake text.
5. **Keep alpha until the final save.** Flatten to RGB only at the last pixel operation; a transparent background re-baked mid-composite turns into black/empty art.
6. **Name the output by purpose and audience** (`picker_preview.png`, `thumbnail_960x540.png`) - never by the date or incident it came from.
7. **Picker cards read the roster + shift assignments, never hand-typed.** Flat preview -> the character's `rot_*` facing frame; motion demo -> `walk_*`. Hover lifts the card and swaps in `walk_*` for animated chars. Keep alpha until the final save.
8. **StarNet artwork is personal, non-commercial use only.** The code is MIT, but the sprite/prop artwork is NOT covered by that licence - it is cleared for the user's own dashboard and clips only. Never republish, sell, or ship it in a product or to a third party.

## Procedure

1. **Enumerate the asset library.** Walk the canonical dirs; record the character set, animated chars, and prop counts.
2. **Choose source frames.** Flat preview -> `rot_*` facing frame; motion demo -> the `walk_*` sequence. If a dir has no facing frame, fall back to its first PNG and flag the dir for a facing asset.
3. **Compose.** Paste the sprite centered on a soft card; add name/role labels and a status badge read from the roster, not hand-typed. Match the product font and palette.
4. **Render & save.** Keep alpha during layout; save the finished composite as PNG at true display size. Record the source sprite path beside the output for traceability.
5. **Verify.** Read the file back (size + visual check). Confirm no sprite is cut and labels sit inside the card bounds.
6. **Audit the UI's referenced assets against their display size.** Enumerate every `src=`/`url()` the host UI references, then compare each file's pixel dimensions and byte weight against the CSS box it renders into. Downscale anything shipped at authoring resolution to ~4x the display size (LANCZOS, alpha kept), backing up the original first, and re-read `naturalWidth` to confirm.

## Pitfalls

- **Filename guess as a source.** A guessed frame name crashes or silently selects the wrong asset. Resolve from the corpus; missing frames block the design.
- **Flattening mid-composite.** Re-baking transparency before adding a badge or label poisons the whole asset.
- **Hand-typed metadata.** A preview-card name, role, or badge state that does not match the roster/sprite dirs surfaces as a broken asset in the real UI. Read it from the roster file and the assignment.
- **READY/ON-DUTY is client-derived, not roster-read.** The roster carries no `status` field (null on every entry); the badge is live only where the preview frame resolves AND the shift assignment is on. Derive it in the client from those two facts; never bake a badge into a static asset.
- **Seed shifts from the roster's real ids.** The per-character shift panel persists to `window.localStorage`; seed it from the roster's actual character ids (`approved_*`, `anim_*`, free sprite dirs) so the office look survives reloads. Do not assume an `industrial_*` namespace — it covers only the five animated variants.
- **Font lookup.** `jarvis-network/fonts/` ships only Orbitron `.woff2`, never an Inter TTF; `ImageFont.truetype` raises `OSError: cannot open resource`. Do not declare a font that is not actually a TrueType on disk.
- **Key card height off `scale`, not `sourceStandingHeight`.** `scale` is present on every roster entry; `sourceStandingHeight` is null on roughly a third. Reading the latter silently breaks those cards.
- **Do not re-join a glob result.** `glob.glob(os.path.join(dir, "walk_*.png"))` already returns dir-prefixed paths; wrapping each in `os.path.join(dir, ...)` doubles the prefix and the open fails.
- **Authoring-resolution art shown at icon size.** A logo authored at 1254x1254 but rendered in a 22px header is ~1.3 MB of fetch+decode on every load for a handful of visible pixels. Enumerate the UI's `src=` refs and compare `naturalWidth`/file size to the CSS display box; downscale to ~4x display with alpha before shipping.
- **`vision_analyze` wants an absolute native path.** `C:/Users/<user>/shot.png` works; an MSYS `/c/Users/...` or `file:///c/...` returns "media file not found" because the drive letter is dropped. A 429 is upstream capacity, not a bad path - retry once, and if it persists verify programmatically instead of visually: read the file size and pixel-sample the regions you care about for non-background content.
- **ffmpeg filters that take a filename parse the value as filter syntax.** `ass=C:\path\x.ass` (likewise `subtitles=`, `drawtext=textfile=`, `overlay`) dies with `Invalid argument` because the drive colon and backslashes are filter separators, not path characters. Run ffmpeg with `cwd=` set to the asset directory and pass a bare relative filename. Confirm the filter exists first (`ffmpeg -filters | grep -i ass`) - a missing libass build gives the same error.

For frame-selection decisions and the card/layout spec, see
`references/frame-selection.md`; for burning ASS captions onto real frames to
verify a style before it is baked in, see `references/ass-caption-burn.md`; for
placing characters ON furniture in a top-down sprite scene (seat anchors, draw
order, and a numeric check that catches a sitting-on-air bug), see
`references/topdown-scene-seating.md`.