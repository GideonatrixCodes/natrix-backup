# NEON//VAULT Cyberpunk Palette — Reference

## Locked Hex Values

| Role | Hex | RGB | Usage |
|---|---|---|---|
| Void (base) | `#05060E` | 5,6,14 | Page background, panel shadows |
| Panel | `#0B0D1C` | 11,13,28 | Card surfaces, raised plates |
| Primary accent — Electric Cyan | `#22E4FF` | 34,228,255 | CTAs, prices, active tab underline, marquee trim |
| Secondary accent — Hot Magenta | `#FF2E88` | 255,46,136 | Playheads, "new" tags, hover states, sale ribbons |
| Spice — Acid Yellow | `#FFE600` | 255,230,0 | ONE per composition max: play triangle or BPM badge |

## Rule: cyan leads, magenta supports, yellow appears once

Any frame/composition where yellow competes with cyan has failed the lock.

## Type Scale (HTML/CSS — never baked into raster)

| Token | Spec |
|---|---|
| Display / H1 | Clash-display-style condensed sans, 96px/0.94, weight 800, letter-spacing -0.02em, `#EAF6FF` with 0 0 24px cyan outer glow |
| H2 section | Same family, 40px, weight 700 |
| Card title | 20px/1.2 weight 700 `#EAF6FF` |
| Body / meta | Inter-style grotesque 15px/1.5 `#7C8BB0` |
| Price | Tabular numerals, 18px weight 800, cyan `#22E4FF`; sale price magenta |
| Tag chips | 11px uppercase, tracking 0.14em, 1px border, cyan at 60% opacity |
| CTA | 14px uppercase, tracking 0.22em, cyan fill `#22E4FF`, void text, 4px radius, 0 0 18px cyan glow; hover swaps to magenta |

## Composition map — site header / OG card base (hero-city.png: 2560x1440)

- Horizon at y≈0.62h. Left third = text-safe zone (black ramp, luminance <12).
- Far skyline: silhouette band across the full width, blurred, low window density.
- Near skyline: three volumes — a slab at far left, the hero tower at right-of-centre carrying the blade-sign slot, a low mid-rise bridging centre.
- Street plane: bottom 22%, wet reflection of the whole skyline.
- Neon props: 1 vertical blade sign (magenta) on the hero tower, 1 horizontal marquee slot (cyan outline, empty interior = where HTML puts the brand name), 3 billboard rectangles with cyan/magenta edge light.
- Right third must be 4-5x brighter than the left third.

## Text-overlay acceptance gate

Left-third mean luminance ≤12 and right-third ÷ left-third ≥ 4.0. Measured, not eyeballed.

## Asset specs

| File | Px | Format | Target size | Role |
|---|---|---|---|---|
| hero-city.png | 2560x1440 | PNG RGB | ≤1.1 MB | Header / OG base |
| cover-1.png … cover-6.png | 800x800 | PNG RGB | ≤250 KB ea | Pack covers |
| og-cover.png | 1200x630 | PNG RGB | ≤400 KB | Social card base |
| texture-wet-asphalt.png | 1920x1080 | PNG RGB | ≤900 KB | Dividers / card bg |
| logo-mark.png | 1024x1024 | PNG RGBA | ≤200 KB | Favicon + wordmark |

## Handoff notes

- Everything in `assets/` regenerates byte-identically with `python generate_assets.py` (seed pinned). Change the seed for a new variant set.
- Do NOT slice type out of any PNG. The blade-sign slot is intentionally empty.
- Palette violations will show up as coverage numbers outside the targets — re-run the verifier rather than arguing with your eyes.
- The web builder: drop `index.html` beside this folder, load `hero-city.png` as the header background, `logo-mark.png` as the wordmark glyph and favicon, cards using `cover-N.png` on `texture-wet-asphalt.png`.
