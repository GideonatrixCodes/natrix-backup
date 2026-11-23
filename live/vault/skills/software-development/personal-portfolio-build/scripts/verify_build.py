# Build Verification Script

## verify_build.py — re-runnable verification for NEON//VAULT beatstore build

### What it checks

1. **Palette hex values in CSS** — confirms `--void: #05060E`, `--accent-cyan: #22E4FF`, `--accent-magenta: #FF2E88`, `--accent-yellow: #FFE600` are present in `index.html`
2. **Six beats with genre/BPM** — verifies all six beat titles (Neon Genesis, Digital Rain, Circuit Heart, Void Runner, Glitch City, Midnight Drive) appear with their genre and BPM metadata
3. **Web Audio API preview** — checks that `new AudioContext` or `AudioContext` appears in the script, and the preview is labeled as demo
4. **Contact form** — confirms the contact form HTML is present with input fields and submit button
5. **Cart interaction** — confirms the cart overlay, add-to-cart buttons, and total display are present
6. **Responsive breakpoints** — checks for `@media (max-width: 640px)` and `@media (max-width: 1400px)` or similar responsive rules
7. **Navigation links** — confirms `#store` and `#contact` anchor links exist
8. **No stock image URLs** — verifies no `picsum.photos` or other placeholder image URLs remain in the final HTML (or flags them as demo-only)

### Usage

```bash
python verify_build.py
```

### Output

On success, the script exits with code 0 and prints a summary of verified elements. On failure, it reports which checks failed with specific details.

### Notes

- Run from the project folder: `D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Beatstore_Cyberpunk/`
- This script is a companion to the `NEON//VAULT` build, not the `concept-art` procedural pipeline.
- Does not require Meshy, stock images, or paid APIs.
- Designed to be re-run after any HTML/CSS changes to confirm acceptance criteria are still met.
