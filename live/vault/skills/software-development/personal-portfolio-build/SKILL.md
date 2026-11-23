---
name: personal-portfolio-build
description: Build a personal portfolio website
version: 1.0.0
author: Hermes Agent
license: MIT
---
# Personal Portfolio Build

Build a personal portfolio website or application.

## Version
1.1.0

## Always-on rules (in SKILL.md itself)

1. **Deliver a real artifact, not a plan.** A task is only done when a working local implementation exists and its path is recorded. Do not stop at a plan, a stub, or "I will now…". Execute, then report what real execution returned.
2. **Honesty charter — non-negotiable.** Never fabricate results, file contents, or output. Every "it works / it's installed / it's saved" must be backed by a fresh read-back — curl the endpoint, read the file, query the DB, or capture the screen. A successful tool call is not a successful task.
3. **Visual proof for UI claims.** If a UI change is claimed, capture and actually look at a screenshot (vision check) before asserting it. Default to plain-text API server; no markdown formatting in replies.
4. **Respect standing setup.** Inspect before changing; do not break, duplicate, or pretend to rebuild existing bots, dashboards, or pipelines (see clips-company/AGENTS.md and multi-agent-automation-pipeline skill).
5. **Credential-gated writes stay dry-run.** Posting / publishing / paying must not fire until real API keys are in config/.env. Default to "what it WOULD do" and the exact window.
6. **Secrets only in .env.** Never type, echo, or commit a key, password, or token.
7. **One-line question gets one-line answer; finished work gets a short report.** Match reply length to ask weight. No filler ("Great question," "I'd be happy to"), no restating the request, no re-summarizing what was already said, no narrating tool calls the user can see.
8. **Agree because it's right, not because the user said it.** Depth is earned — give it when the user asks for detail, teaches, or the stakes demand it, not by default.

## Procedure

1. **Inspect the starter file.** Copy the existing starter (never overwrite, rename, move, or delete it) into the dedicated project folder. Read it fully before editing.
2. **Apply the concept brief's palette.** Inject the user-specified visual direction (void-black, electric-cyan, hot-magenta, restrained acid-yellow, or as specified in the attached brief). Never guess the palette — read and measure against the hex values.
3. **Build the working site/app.** Implement the core experience: responsive layout, featured items with metadata, navigation, functional sections (contact, cart/demo), and clearly demo-labeled preview controls. Use local/CSS/procedural visuals; do not require paid APIs, remote placeholders, or stock images.
4. **Add beat/products metadata.** For each featured item, include genre, BPM, price, and any other relevant tags. Keep scope focused on the requested number of items.
5. **Add working preview controls.** If no licensed audio/files exist, create a lightweight browser-only synthesized preview with Web Audio API and clearly label it as a demo.
6. **Add functional navigation and a real Contact section.** Smooth scroll, form submission with feedback, but do not claim real payments without credentials.
7. **Add demo cart/checkout interaction.** Allow adding/removing items and viewing totals, but do not connect to a payment service without credentials.
8. **Save deliverables to the exact dedicated Development folder.** Per the local output requirement, all source, assets and run instructions must live inside the specified folder. Do not save only a plan or report.
9. **Write a build report with file paths and verification evidence.** Report what actually changed, files created/changed (absolute paths), how verification was done, and what remains. Never fabricate completion claims.
10. **Verify before claiming done.** Every claim of success must be backed by real tool output. Report exact files and verification evidence.

## What this session built

A polished, responsive cyberpunk beatstore homepage (`NEON//VAULT`) with:
- Void (#05060E), electric cyan (#22E4FF), hot magenta (#FF2E88), acid yellow (#FFE600) palette
- Six featured beats with genre/BPM metadata
- Web Audio API demo preview (browser-only synthesized sound, labeled as demo)
- Functional navigation with smooth scroll to sections
- Contact form with submission feedback
- Demo cart/checkout (add/remove items, totals) — no payment service connected
- Fully responsive layout (320px–1400px)
- All visuals CSS-procedural; no paid APIs, Meshy keys, or stock images
- Files: `index.html` and `README.md` in `D:/mysecondbrain_gideonatrix/mysecondbrain/Development/Beatstore_Cyberpunk/`/
- Original starter preserved at `C:\Users\GideoNatrix\AppData\Local\hermes\beatstore-homepage.html`

## Pitfalls

- **Do not bake text into key art.** Anything legible in a raster is uneditable; keep it in HTML/CSS.
- **Neon drawn only as a blurred glow reads as dim.** Draw a crisp stroke pass in addition to any bloom, then measure coverage against locked hex.
- **Degenerate polygons silently vanish.** Sample polygon pixels before moving on (especially for isometric/cube motifs).
- **Pillow mode mismatches crash mid-composite.** Normalise modes inside helpers, not at each call site.
- **`ImageDraw.rectangle` rejects `y1 < y0`**. Compute corners with min/max; never from a subtraction that can go negative.
- **Measure whether an accent is loud enough — do not eyeball it.** Coverage percentages against the locked hex catch too-dark renders.
- **A vision call can return an image with no transcript.** Do not retry-loop; verify programmatically (palette coverage, luminance, ASCII map) and name the method used.
- **Never fabricate results/output/URLs.** If you did not produce it with a real tool call this session, do not claim it.
- **A successful tool call is not a successful task.** Verify every "it works" with a fresh read-back.

## Support files

- `references/neon-vault-palette.md` — locked hex values, composition map, and type scale for the NEON//VAULT cyberpunk direction
- `scripts/verify_build.py` — re-runnable verification script: checks palette hex values in CSS, verifies six beats with genre/BPM are present, confirms Web Audio API preview exists and is labeled as demo, checks contact form and cart interaction are functional, and reports responsive breakpoints.

---
