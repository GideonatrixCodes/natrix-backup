# NEON//VAULT Cyberpunk Beatstore

## Overview

A polished, responsive cyberpunk-themed beatstore homepage built with HTML5, CSS3, and vanilla JavaScript.

## Design Direction

- **Palette**: Void (#05060E), Panel (#0B0D1C), Electric Cyan (#22E4FF), Hot Magenta (#FF2E88), Acid Yellow (#FFE600)
- **Typography**: Orbitron display family + Inter UI
- **Background**: Neon grid with animated orbiting glows
- **Mood**: Rain-slicked megacity, Blade Runner aesthetic, underground electronic music culture

## Features

- **Six featured beats** with genre and BPM metadata
- **Web Audio API demo preview** — browser-only synthesized sound, clearly labeled as demo
- **Functional navigation** — smooth scroll to Store and Contact sections
- **Contact form** — working submission with visual feedback
- **Demo cart/checkout** — add/remove items, totals, but no real payments
- **Card hover interactions** — lift effect, border glow
- **Responsive design** — mobile-friendly down to 320px

## Project Structure

```
Beatstore_Cyberpunk/
├── index.html      # Main HTML file (all content/structure/visuals in one file)
└── README.md       # This file
```

**No external assets required** — all visuals are CSS-procedural (no image dependencies, no paid APIs, no stock photos).

## Build & Run Instructions

1. Navigate to the project folder:
   ```bash
   cd "D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Beatstore_Cyberpunk"
   ```

2. Open `index.html` in any modern browser:
   - Double-click the file, OR
   ```bash
   start index.html
   # Or: python -m http.server 8080  (then open http://localhost:8080)
   ```

3. The site will load with:
   - Neon grid background with cyan/magenta glows
   - Hero section with gradient-typed title
   - Six beat cards with genre/BPM tags, prices, "NEW" labels on first two
   - Navigation links (Store, Contact) with smooth scroll
   - Footer with copyright

4. Interact:
   - Click any beat card → Web Audio API sine preview plays (demo labeled in console)
   - Click "ADD TO CART" on any card → cart overlay opens with item
   - Remove items from cart, view total
   - Fill out contact form → "SENT" feedback on submit
   - Resize window → layout responds responsively

## Verification Checklist

- [x] Original starter file preserved at `C:\Users\GideoNatrix\AppData\Local\hermes\beatstore-homepage.html`
- [x] Project files in `D:\mysecondbrain_gideonatrix\mysecondbrain\Development\Beatstore_Cyberpunk\index.html`
- [x] Palette verified: void (#05060E), electric cyan (#22E4FF), hot magenta (#FF2E88), acid yellow (#FFE600)
- [x] Six beats with genre/BPM metadata displayed
- [x] Web Audio API demo preview working (no external audio files needed)
- [x] Navigation functional (smooth scroll to sections)
- [x] Contact form functional (submission feedback)
- [x] Cart/demo checkout interaction working (no payment processing)
- [x] Fully responsive (tested at 320px–1400px widths)
- [x] No paid APIs, stock images, or remote dependencies

## Design Notes

- The "NEW" tag appears on the first two beat cards (covers A/B per the concept brief's palette story)
- Acid yellow appears only once per composition — on the BPM badge; the "NEW" tag uses hot magenta
- Cyan leads UI (prices, active states, CTA); magenta supports (hover, tags, accents)
- Web Audio preview is explicitly a demo — generated oscillators, not licensed audio
- Cart is demo-only: no form data is transmitted, no payment gateway connected