---
name: web-3d-showcase
description: "Build interactive Three.js 3D showcase sites."
version: 1.0.0
author: Hermes Agent
license: MIT
platforms: [linux, macos, windows]
metadata:
  hermes:
    tags: [threejs, webgl, 3d, glb, showcase, assets, verification]
    related_skills: [dogfood, p5js, open-source-reuse]
---

# Web 3D Showcases (Three.js)

Class: browser-based 3D viewer/showcase pages — vehicles, products, scenes —
served locally with real GLB assets.

## When to Use

- The user asks for a 3D website/viewer/showroom (cars, products, scenes) or an
  interactive Three.js/WebGL page.
- A task needs real 3D model assets (GLB/glTF) sourced, oriented and staged.
- Verifying a rendered local site headlessly (screenshots, pixel checks) — see
  `references/local-browser-verification.md`.

## Procedure

1. Source assets (CC0/public-domain preferred, real-world scale in metres).
   Grab3D pattern: each model page is server-rendered; the direct file lives at
   `https://grab3d.com/dl/<slug>/<slug>.glb`. Download with a curl loop, verify the
   `glTF` magic bytes, and read each model page's meta description for accurate
   blurbs + license (never invent specs or history).
2. Inspect before staging: run `scripts/glb_inspect.py models/*.glb`. It reports
   mesh/material/texture counts, POSITION extents, and the forward vector derived
   from wheel nodes. Orient by that vector (yaw = atan2(f.z, f.x) to face +X),
   never by the longest bounding-box axis — bbox orientation puts cars broadside.
3. Scaffold offline-capable: `npm i three`; vendor `build/three.module.js` +
   `examples/jsm` for reference; write the app as ES modules in `js/main.js`; bundle
   with `npx esbuild js/main.js --bundle --minify --format=iife --target=es2020
   --outfile=vendor/bundle.js`; `index.html` loads it via classic `<script defer>`.
4. Serve over HTTP (`python -m http.server <port>`, background=true) and curl-check
   every asset path (/, JS, vendor, each model) before opening the browser.
5. Stage the scene: centre XZ on origin, min.y = 0; per-asset yaw; scale clamp for
   oversized models; `scene.environment = pmrem.fromScene(new RoomEnvironment())`;
   mirror floor via `Reflector` + a `ShadowMaterial` catcher just above it; ACES
   tone mapping; subtle bloom (threshold ~0.85).
6. Calibrate lighting against pale PBR textures (see Pitfalls); verify numerically
   (blown-pixel fraction ~0, sane medians) per
   `references/local-browser-verification.md`.
7. Verify interactions: expose a tiny debug handle (e.g. `window.__showroom =
   {current, cached, paints}`) and assert state via `js()` after clicking controls;
   use frame-diffs to prove motion.
8. Credit the source + license in the UI (author, CC0) and keep descriptions sourced.

## Pitfalls

- Pale PBR textures + RoomEnvironment + exposure >1 + bloom clip badly. Start
  exposure ~0.92 and environmentIntensity ~0.5, then measure blown pixels; tune down.
- Do post-load scene swaps in the fetch/load callback directly — wrapping them in
  `requestAnimationFrame` silently never runs in occluded/throttled tabs (blank UI,
  state stuck). rAF is for the render loop only.
- Module imports from `http://127.0.0.1` can fail instantiation in some Chrome
  profiles while plain `fetch()` succeeds — ship the bundled classic script rather
  than debugging the module graph.
- `material.color` multiplies the baked texture map: mix toward white
  (`Color('#ffffff').lerp(target, 0.8)`), and store original colors once
  (`userData.origColor` guarded) so 'factory finish' restore survives revisits.
- Wheel-node naming varies between asset authors; fall back to named detail meshes
  (headlights/grille) for forward direction — still avoid bbox guessing.
- Test the bundled-script path early; dynamic imports of vendored files fail the
  same way static module scripts do.

## Support files

- `scripts/glb_inspect.py` — GLB metadata/orientation probe (procedure step 2).
- `references/local-browser-verification.md` — serving + screenshot/pixel
  verification recipes for headless browsers.
