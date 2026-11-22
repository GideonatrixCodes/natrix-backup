# SFX library — `engine/sfx.py`

`render_opts["sfx"] = [{"name": "boom", "at": 3.2, "gain": 1.0}]` mixes a named
sound onto the clip's audio at a **clip-relative** second, before loudness
normalization. Names resolve only to files in this directory (case-insensitive
stem match) — a name like `../../secrets` or an unknown effect is a hard
RenderError listing what IS available.

The shipped `boom.wav`, `whoosh.wav`, `hit.wav` are **synthesised placeholders**
so the pipeline is testable end-to-end; they are not the meme sounds. Drop
proper (royalty-free / licensed) files here under the same names, or add new
ones — `sfx.available()` lists them automatically and no code changes needed.

Audio note: effects mix pre-loudnorm, so the final `-14 LUFS` pass keeps voice
and effects balanced the way the shorts do it.
