# Clips render contract (ported from Clips Kitty's video/ layer)

The values a port must match to be visually indistinguishable from the original.
Source of truth is the engine's own `video/captions.py` and `video/cropper.py`.

## Canvas
- Shorts: **1080x1920**. Longform profile: **1920x1080**.

## Captions — style is DATA, burned as ASS in the final encode
```
DEFAULT_STYLE = {font:"Arial", font_size:84, color:"#FFFFFF", position:"bottom",
                words_per_caption:3, uppercase:true, highlight:false,
                highlight_color:"#FFE600", second_speaker:false,
                second_speaker_color:"#5CE1FF"}
POSITIONS   = {bottom:(align 2, margin_v 440), middle:(align 5, margin_v 0), top:(align 8, margin_v 140)}
FONTS       = Arial, Arial Black, Impact, Verdana, Tahoma, Trebuchet MS, Segoe UI, Georgia, Comic Sans MS, Courier New
SCRIPT_FONTS= hi/mr/ne/bn/ta/te/gu/kn/ml/pa/si -> Nirmala UI, ja -> Yu Gothic UI,
              ko -> Malgun Gothic, zh -> Microsoft YaHei, th -> Leelawadee UI,
              vi/ar/fa/ur -> Segoe UI
```
ASS header (PlayRes MUST equal the canvas — libass scales the style against it):
```
[Script Info]
ScriptType: v4.00+
PlayResX: {W}
PlayResY: {H}

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,{font},{size},{color},{color},&H00000000,&H7F000000,-1,0,0,0,100,100,0,0,1,7,2,{align},60,60,{margin_v},1
```
- `size` = clamp(40,140) then `max(24, round(size * H/1920))`.
- colour `#RRGGBB` -> `&H00BBGGRR` (BGR, not RGB). Outline 7, shadow 2, bold.
- per-word highlight: `{\1c&H00E6FF&}words{\1c&H00FFFFFF&}rest`.
- Keep the dict + tables in a module, not literals in the renderer: per-clip render
  opts and the AI edit assistant restyle a clip without a code change.

## Split (gameplay + facecam)
`CAM_H=672` (35%), `GAME_H=1248` (65%) of 1920.
```
cam : crop webcam_box (normalized x,y,w,h) -> scale=1080:672:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:672
game: game_w = src_h*1080/1248; centre crop -> scale=1080:1248
```
`vstack`, cam on top by default (switchable). Static regions -> **one FFmpeg pass**.

## fit_blur (portrait footage into a vertical canvas)
```
fg : scale=1080:-2:flags=lanczos,crop=w=1080:h=min(ih,1920)
bg : same crop -> scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,scale=135:240,gblur=sigma=12,scale=1080:1920:flags=bilinear
overlay=0:(H-h)/2
```

## tracked (follow a face/subject along a smoothed path)
- path = smoothed `(t, centre_x)`; aspect **9/16**, or **4:5** when `top_safe`, or
  `1080/(1920-band_px-bottom_px)` when banded.
- content top at **0.115*1920** so it clears the platform's tab bar.
- blurred wash bands top/bottom ONLY; `band_px + bottom_px <= 0.6*1920`.
- never stretch.

## Thumbnail
1280x720, <=2 MB, <=2 lines x 26 chars of burned hook; face-aware crop (Haar) that
degrades to centre-crop / no-text rather than failing.

## Porting notes
- Clips Kitty's default divider is `672/1248` = **35/65**; our engine's
  `gaming_layout.py` deliberately ships **0.38 (38/62)**. They differ on purpose —
  do not "correct" one to the other without asking.
- The style dict, POSITIONS and the font/script tables are the contract; the ASS
  header and the filter chains above are the implementation. Change one, re-run
  the caption/geometry tests.
