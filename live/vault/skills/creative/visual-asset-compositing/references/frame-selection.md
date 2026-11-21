# Frame Selection Reference

Decision table for which source frame to pull when building an asset out of the sprite library.

| What the asset needs | Source frame | Notes |
| --- | --- | --- |
| Flat value preview (card face) | `rot_south.png` (what the roster `preview` points at), falling back to `rot_north` / `rot_east` / `rot_west.png` | One facing frame per character. |
| Motion / walk demo | `walk_east_0..n.png` (2-4 frames, 92x92) | Stack horizontally with thin gaps for a flip-cycle. |
| Status badge (ready/busy) | No roster field — derive from preview-resolved + shift-assigned | Client-side; never bake into an asset. |
| Picker chip | `rot_north` + a semi-transparent label band | Card layout matches `picker_preview.png`. |

## Card / layout spec

- Card size: 150 px wide; height fits the facing frame plus a `walk_*` demo strip (~232 px). The `picker_preview.png` grid is 4 x 2.
- Label: character name on the bottom row, with the role/source read from the roster + assignment (never hand-typed) and no static READY badge. The repo ships only Orbitron `.woff2` (no TTF); PIL falls back to `ImageFont.load_default()`.
- Character name must match the sprite dir exactly (it must also match the roster entry).

## Canonical naming on disk

- Free sprites: `<char>/rot_north.png`, `<char>/walk_*.png`.
- Fully-animated set: `assets/agent-animation-0914/<char>/` (roster ids `anim_<char>`, e.g. `anim_ultron`); `industrial_<char>/` are recolor variants, not the animation source.
- Watch the spelling: the free dir is `plaguedoctor`, not `plagadoctor`.
