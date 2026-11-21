# Holographic widget styling (GideoNatrix OS)

Recipe for making any dashboard widget match the holo clock/weather card. Reuse the app's existing tokens and keyframes rather than inventing new ones.

## Design tokens (source: .holo-box / .holo-time / .holo-date / .holo-wx / .side-box)
| Role | Value |
|---|---|
| Cyberpunk font | `'Orbitron',sans-serif` (local fonts/orbitron-400.woff2; used by brand/topbar/nav). `.mono` is SF Mono — NOT the cyberpunk face. |
| Card background | `linear-gradient(160deg,rgba(240,98,146,.07),rgba(18,18,22,.72))` |
| Card border | `1px solid rgba(240,98,146,.35)` |
| Primary glow text (time / section label) | `#ff7ae0`; `text-shadow:0 0 12px rgba(240,98,146,.8),0 0 30px rgba(240,98,146,.4)`; `animation:holopulse 3s ease-in-out infinite` |
| Secondary text (date / dropdowns) | `#7dd3fc` (cyan) |
| Body text (weather / inputs) | `#ffd6e8` (soft pink) |
| Hover lift (panels) | `border-color:rgba(125,211,252,.55); box-shadow:0 0 22px rgba(125,211,252,.2); transform:translateY(-2px)`; transition .2–.25s |
| Input/select skin | `background:rgba(18,18,22,.85); border:1px solid rgba(240,98,146,.35); color:#ffd6e8`; select `color:#7dd3fc`; `option{background:#12121a;color:#ffd6e8}`; focus `border-color:rgba(125,211,252,.65); box-shadow:0 0 12px rgba(125,211,252,.3)` |

## Scan-line overlay
Add a child `<div class="holo-scan"></div>`:
`.holo-scan{position:absolute;inset:0;background:repeating-linear-gradient(0deg,rgba(240,98,146,.05) 0 1px,transparent 1px 3px);pointer-events:none;animation:holoflicker 4s infinite}`
Parent needs `position:relative` (or absolute), `overflow:hidden`, and matching `border-radius` so the lines clip to the shape.

## Keyframes
Reuse existing `holoflicker` and `holopulse` (defined for the clock). For a breathing border glow add e.g.:
`@keyframes holo-push{0%,100%{box-shadow:0 0 18px rgba(240,98,146,.25)}50%{box-shadow:0 0 28px rgba(240,98,146,.42)}}`

## 3D icon hover (dock tiles)
Pop image icons out on hover — grow, tip in 3D, lift a shadow/glow, paint above neighbours:
`.appbtn:hover img.dicon{transform:perspective(320px) scale(1.4) rotateZ(-9deg) rotateY(14deg);box-shadow:0 10px 20px rgba(0,0,0,.6),0 0 16px rgba(240,98,146,.4);border-radius:9px;position:relative;z-index:5}`
The base rule needs the transition: `transition:transform .28s cubic-bezier(.34,1.56,.64,1),box-shadow .28s,border-radius .28s`. `z-index`+`position:relative` matters — the label span paints after the img and would otherwise cover the grown tile.

## Gotchas
- A box-shadow ANIMATION overrides the :hover box-shadow (animations beat normal declarations). Set `animation:none` on `:hover` so the hover glow actually shows.
- An absolutely-centered bar uses `transform:translateX(-50%)`; the hover lift must COMPOSE: `transform:translateX(-50%) translateY(-2px)` — do not replace the centering translate.
- Orbitron is wide; a centered control bar can overflow a narrow canvas. Add `@media (max-width:1400px)` / `(max-width:760px)` breakpoints shrinking input width, select max-width, and label font-size/letter-spacing.
- Verify with getComputedStyle + CDP forcePseudoState (see verify-markup.md), not a full-frame vision guess.
