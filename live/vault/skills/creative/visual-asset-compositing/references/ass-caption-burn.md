# Burning ASS captions onto real frames

Recipe for eyeballing a caption/overlay style as REAL burned frames before it
is baked into an engine or a pipeline. Build the ASS from the target's own
style constants, burn it onto a frame pulled from real footage, then tile the
variants into one labelled sheet and read that.

## 1. Build the ASS

`PlayResX`/`PlayResY` MUST equal the canvas you burn onto - libass scales the
style against them, so a mismatched PlayRes gives the wrong size and position.

```
[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font},{size},{color},{color},&H00000000,&H7F000000,-1,0,0,0,100,100,0,0,1,7,2,{align},60,60,{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,0:00:04.00,Default,,0,0,0,,TEXT
```

- Colour is `&H00BBGGRR` (BGR, NOT RGB): `#FFE600` -> `&H00E6FF&`.
- Inline per-word recolour: `{\1c&H00E6FF&}words{\1c&H00FFFFFF&}rest`.
- `Alignment` 2/5/8 = bottom/middle/top; `MarginV` is the offset from that edge.
- Font size is a style constant, not a screen constant - if the pipeline scales
  it by canvas height, mirror that here or the proof will not match production.

## 2. Burn

```
ffmpeg -y -i frame.png -vf "ass=<name>.ass" -frames:v 1 out.png
```

Run it with `cwd` = the directory holding the `.ass` and pass a RELATIVE
filename. An absolute Windows path (`ass=C:\...\x.ass`) fails with
`Invalid argument` - the drive colon and backslashes are filter separators.
Check `ffmpeg -filters | grep -i ass` first: a build without libass reports the
same error.

## 3. Source the frame from real footage

Extract a frame from a real asset (`ffmpeg -ss <t> -i <real>.mp4 -frames:v 1`),
not a generated placeholder - the point is to judge the style in situ. Upscale
the frame to the production canvas first so the ASS PlayRes matches.

## 4. Compare

Tile the variants into one labelled sheet with PIL (nearest for pixel art,
LANCZOS for photos) and read the sheet, one `vision_analyze` call instead of one
per variant. Label each tile with the actual style parameters, so the sheet is
usable as the spec handed to whoever implements it.
