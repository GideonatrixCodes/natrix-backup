---
name: open-source-reuse
description: Use when reusing assets or engine code from an OSS repo.
version: "1"
author: Natrix
license: MIT
metadata:
  hermes:
    tags: [assets, licensing, extraction, integration, game-dev]
    related_skills: [rea:reverse-engineer-anything, codebase-inspection, github]
---

# Open-source reuse (assets, engine, layouts)

## When to Use

The user points at an open-source repo or project and wants parts of it — art, sprites, props, levels, engine logic, layout formats — integrated into his own build. Also use when asked to "reverse engineer" a GitHub source repo for reuse: route to source analysis, not REA.

For "take X from this repo/project and integrate it into my build" requests: game assets, pixel-art stations, UI kits, engines, level formats. The deliverable is a license-cleared extraction plan plus the reusable pieces, not a blind copy.

## Procedure

1. Shallow-clone to a PERSISTENT dir: `git clone --depth 1 <url> C:/Users/GideoNatrix/<name>`. Do NOT use the scratch cache for a clone you intend to keep — scratch prunes entries idle 24h, so the asset repo would vanish between sessions. Asset-heavy repos can be 1GB+ and take minutes to clone; launch in background and poll rather than blocking.
2. Read README.md and any CODE_MAP / docs index FIRST — they name the engine, architecture, and where assets and data models live. This beats directory spelunking.
3. Route the analysis: a complete source repo is analyzed with normal file tools — native decompilation/Ghidra routes don't apply. But REA's `analyze_javascript_application` IS valid on a source JS frontend tree (it targets extracted JavaScript), so when the user asks for REA on a JS/web repo, use it (detail:'summary' first, page via inspect_analysis_view) alongside direct source reads instead of refusing.
4. LICENSE GATE before extracting any art. Read LICENSE, NOTICE.md, and the README license section; grep for `artwork|sprite|brand|not licensed|code only`. Code license ≠ asset license. If art is excluded, stop and present the user real options: ask the author for permission (contact is usually in the README), reuse the permissively-licensed engine with original or CC0 art, or use only explicitly-licensed subsets (community submissions may carry their own license, e.g. CC-BY with credit). Never silently copy excluded art into the user's project, even for private use — surface the terms and let him choose.
5. Inventory assets: `find <assetdir> -type f | sed 's/.*\.//' | sort | uniq -c | sort -rn` for format counts, then sample ONE instance of each class (one character folder, one prop, one animation manifest) to learn naming and frame conventions before writing any bulk extractor.
6. Locate the data model, not just the pixels: tile size, room/prop definitions, layout JSON schema, animation state machine. The engine logic is usually the cleanly-licensed part and the most reusable.
7. Resolve the integration target before building: search the user's machine for the named project (ls home dirs, check known projects). If it does not exist, ask whether it is a new build and what runtime it needs (web canvas, Godot, Blender, existing dashboard) — the target format changes the whole extraction.
8. Route the execution to the crew: extraction/build/integration jobs go to Dexter via the company queue (see multi-agent-automation-pipeline, capability-routing rule). The lead session writes the grounded brief and verifies the output; the bot does the work so it's visible in Agents Office.

## Pitfalls

- Permissive code licenses (MIT/Apache) routinely exclude artwork, sprites, and brand identity — an MIT badge does not make a repo's PNGs reusable. Check NOTICE/README, not just the LICENSE file.
- Character/animation assets are often per-frame PNG sequences plus a manifest.json of named tracks, not sprite sheets — sample the real layout before assuming a format or writing a packer. Canvas-rendered worlds (a glTF/FBX scan returns zero) keep level/prop geometry in JS (worldmodel/bake/renderer files): extraction = copy the real PNGs + port the draw code, never redraw assets. Look for a per-agent tint/recolor mechanism (e.g. hue-shifting glowing visor eyes) and port it so each agent keeps its identity color.
- A queue task marked `failed` with an empty result may still have COMPLETE artifacts on disk (the run died before writing its report). Before rebuilding, inspect the output dir (asset counts, `_copy_verify.json`, roster previews, existing screenshots), verify visually, write the missing build report, and reconcile the DB row to `done` with real evidence paths — never duplicate finished work.
- jarvis-network server.py static branches (.js/images) only serve files with `parent == HERE`; subfolders 404 and .json has no static branch at all. Serving an extracted subfolder needs a scoped, traversal-guarded branch (`resolve()` + `is_relative_to(root)`, extension whitelist) added BEFORE the .js branch, plus a server restart.
- Extract the FULL character/asset roster, not just the ones the current crew needs — the user wants a picker catalog (roster.json: id, label, preview frame, tracks per direction, animated flag) so agents added later can choose from the remainder. Persist avatar assignments so picks survive reloads.
- Skip whole-tree `du -sh` on repos with tens of thousands of files; it can run for minutes. Use bounded `find -maxdepth` listings and extension counts instead.
- The user's integration target for station/office visuals is the **Agents Office view of the jarvis-network dashboard** (:8768, `view-bots`/`#office`, rendered by loadBots() from /bots) — his Hermes crew (natrix, ed, Edd, Eddy, Didi, Dexter, Friday) shown as animated characters at work. Serve extracted assets from a subfolder of jarvis-network and CHECK that server.py's static route serves that subfolder's .js/.png/.json before promising it renders.
