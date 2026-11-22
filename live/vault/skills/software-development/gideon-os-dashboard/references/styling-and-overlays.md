# Dashboard styling & overlays

Depth for color/theming work on `jarvis-network/app.html`. Read when the ask is
about dashboard colors, a pink/magenta cast, or "holographic" looks.

## Palette
`:root` carries the accent set: `--pink:#f06292`, `--pink2:#ff4fd8`,
`--blue:#7dd3fc`, `--green:#34d399`. Surfaces: `--canvas:#0c0c0c`,
`--side:#f1f1f1`, `--ink:#1a1a1a`, `--node:#161616`, `--ring:#333`, `--bar:#1c1c1c`.
`--side`/`--ink` are LIGHT values used by light-themed panes — do not "fix" them to
dark when chasing a dark-mode readability complaint.

## Full-screen pink / holographic layers
Three rules paint a window-wide pink cast. Neutralize them TOGETHER or the cast
persists and the complaint comes back.

1. `body::after` — always on. `position:fixed; inset:0; z-index:9998` with pink
   repeating-linear-gradient scanlines (~0.01 alpha, effectively invisible).
   Replace the rule with `body::after{display:none}`.
2. `.dockmode::after` — active in ANY `?dock=` tab (Office/Home/Clips/Brain/Ed).
   `position:fixed; inset:0; z-index:2147483647`, pink scanlines + radial vignette.
   Replace with `.dockmode::after{display:none}`.
3. `.dockmode{background:radial-gradient(ellipse at 50% 18%,#1a0d14,#0c0c0c)!important}`
   — maroon glow behind every dock view. Replace with a flat
   `.dockmode{background:#0c0c0c!important}`.

Per-element holo (`.holo-scan`, `.tfilters .holo-scan`, `.botcard::after`) is
CONTAINED and is not a whole-window layer — leave it alone unless specifically asked.

## Verify by measurement, not by eye
Measured effect of neutralizing 1-3 on dock views: dark-pixel mean `R-B` went
+1.4 -> -1.5. Plain dashboard stayed ~0 because its overlay was already negligible.
See the SKILL.md gotchas for the screenshot/dark-pixel recipe.

## Editing conventions
- Back up to `app.html.bak-<tag>` before design edits and DIFF before claiming a revert worked.
- Replace exact rule strings; never blanket-substitute across per-occurrence alpha values.
- Read and write with `newline=''` to avoid CRLF phantom diffs.
- Confirm the SERVED bytes (cache-busted) and delete the Hermes scratch snapshot.
