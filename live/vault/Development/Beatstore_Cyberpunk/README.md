# NEON//VAULT Cyberpunk Beatstore

## Overview

A responsive, single-page cyberpunk beatstore demo built with HTML5, CSS and vanilla JavaScript. The original generated homepage remains untouched; this is the improved project copy.

## Design

- Void black (#05060E), electric cyan (#22E4FF), hot magenta (#FF2E88), restrained acid yellow (#FFE600)
- Orbitron display typography and Inter body typography, with system fallbacks if Google Fonts cannot load
- Original procedural PNG artwork: neon city hero, six beat covers and logo mark
- CSS overlays, neon grid and glow effects
- Responsive layout for mobile, tablet and desktop

## Features

- Six featured demo beats with producer, genre, BPM and price metadata
- Dedicated Preview buttons; Web Audio API generates a short synthetic melody in the browser
- Preview modal with stop control and animated visualizer
- Add-to-cart, quantity increments, remove controls and demo total
- Demo checkout message; no payment is taken and no order is placed
- Contact form feedback; no message is sent or stored by a backend
- Smooth navigation to Store and Contact sections
- Local generated PNG artwork; no stock or placeholder image URLs

## Run locally

Option 1: Open index.html directly in a modern browser.

Option 2: From this folder, run:

    python -m http.server 8080

Then open http://localhost:8080.

## Project files

- index.html ? complete single-file homepage, styles and interactions
- assets/ ? nine local PNGs used by the page (six covers, hero city, logo mark and OG image)
- README.md ? this guide
- build_report_20261123_171302.md ? build and verification report
- index.html.pre_functional_fix_20261123.bak ? preserved pre-repair backup

The full ten-image art pack, reproducible generator and verifier are in:
D:/mysecondbrain_gideonatrix/mysecondbrain/Art/Beatstore_Cyberpunk

## Important demo limitations

- Preview audio is synthesized browser audio, not finished or licensed beat recordings.
- Cart and checkout are demonstrations only; no payment provider is connected.
- The contact form is local feedback only; it does not send email or store messages.
- Google Fonts are optional network-loaded fonts; the page falls back to local sans-serif fonts offline.
- No production store, order management, customer database or download delivery is connected.

## Verification

The final page was checked in headless Microsoft Edge:
- Six beat cards rendered; local hero and cover images loaded.
- Preview started and stopped.
- Cart add/remove and demo checkout feedback worked.
- Contact form showed its non-sending demo message.
- Responsive viewport checks passed at 320, 375, 768 and 1280 pixels with no horizontal page overflow.
- No JavaScript page errors or failed local asset requests were reported.
