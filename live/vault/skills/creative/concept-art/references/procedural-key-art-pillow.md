# Procedural Key Art with Pillow (seeded, deterministic)

Fallback recipe for when text-to-image tools are credential-gated. Produces original
neon-noir / cyberpunk-style key art with no external assets and no downloads. Everything
here is plain Pillow + numpy; both are present in the Hermes Python environment.

## 1. Helpers

```python
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

YELLOW = (255, 230, 0); PINK = (255, 46, 136); CYAN = (34, 228, 255)
VOID = (5, 6, 14); PANEL = (11, 13, 28)

def vgrad(w, h, stops):
    """Vertical gradient. stops = [(pos 0-1, (r,g,b)), ...] sorted by pos."""
    arr = np.zeros((h, w, 3), dtype=np.float32)
    ys = np.linspace(0.0, 1.0, h)
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]; p1, c1 = stops[i + 1]
        m = (ys >= p0) & (ys <= p1)
        t = ((ys[m] - p0) / max(p1 - p0, 1e-6))[:, None, None]
        arr[m] = np.array(c0) * (1 - t) + np.array(c1) * t
    return Image.fromarray(arr.astype(np.uint8), "RGB")

def screen(base, layer):
    """Screen blend. Normalise modes HERE, not at each call site."""
    if layer.mode != "RGB":
        layer = layer.convert("RGB")
    if base.mode != "RGB":
        base = base.convert("RGB")
    return ImageChops.screen(base, layer)

def glow_layer(size, draw_fn, blur=40, gain=1.0):
    """Draw on black, blur, scale, return RGB for screen()."""
    layer = Image.new("RGB", size, (0, 0, 0))
    draw_fn(ImageDraw.Draw(layer))
    if blur:
        layer = layer.filter(ImageFilter.GaussianBlur(blur))
    if gain != 1.0:
        a = np.asarray(layer).astype(np.float32) * gain
        layer = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), "RGB")
    return layer

def composite_glow(img, draw_fn, blur=40, gain=1.0):
    return screen(img.convert("RGB"),
                  glow_layer(img.size, draw_fn, blur, gain)).convert("RGBA")
```

## 2. Scene layers, in draw order

1. **Ground** - `vgrad` from the darkest void at the top to the panel tone at the horizon.
2. **Sky** - faint single-pixel stars at low alpha, only above the horizon.
3. **Distant skyline** - building silhouettes at low `lit_prob`, drawn through a small blur so
   they sit behind the near row.
4. **Back bloom** - one big soft yellow ellipse and one pink ellipse at the horizon, screened
   at low gain (0.4) to give the sky its glow.
5. **Near skyline** - taller silhouettes with a much higher `lit_prob`.
6. **Neon props** - billboard / signage shapes: crisp pass on the base image PLUS a blurred
   screened copy. A blurred-only neon stroke loses most of its peak and measures near zero
   against the locked hex.
7. **Street** - a darker polygon from the horizon down, then a flipped, squashed, blurred
   copy of the skyline (the wet-asphalt reflection) at ~0.5 alpha.
8. **Weather + grade** - diagonal rain streaks, `scanlines`, then `vignette`.
9. **Overlay safety** - a left-to-right black ramp so the headline zone stays legible.

Skyline generator:

```python
def skyline(img, horizon, hmin, hmax, color, lit_prob, lit_colors, blur=0, seed=1):
    r = random.Random(seed)
    w, h = img.size
    sil = Image.new("RGBA", img.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(sil)
    x = -40
    while x < w + 40:
        bw = r.randint(int(w * 0.035), int(w * 0.085))
        bh = r.randint(int(h * hmin), int(h * hmax))
        top = int(horizon - bh)
        d.rectangle([x, top, x + bw, horizon], fill=color + (255,))
        if r.random() < 0.35:                       # antenna
            sx = x + bw // 2
            d.line([sx, top, sx, top - r.randint(8, 40)], fill=color + (255,), width=2)
        cols = max(2, bw // 16); rows = max(3, bh // 22)
        for cx in range(cols):
            for cy in range(rows):
                if r.random() < lit_prob:
                    c = r.choice(lit_colors); a = r.randint(90, 235)
                    px = int(x + cx * (bw / cols) + (bw / cols) * 0.22)
                    py = int(top + cy * (bh / rows) + (bh / rows) * 0.22)
                    d.rectangle([px, py, px + max(2, int(bw / cols * 0.5)),
                                 py + max(2, int(bh / rows * 0.42))], fill=c + (a,))
        x += bw + r.randint(6, 26)
    if blur:
        sil = sil.filter(ImageFilter.GaussianBlur(blur))
    img.alpha_composite(sil)
```

Reflection:

```python
def reflection(img, horizon, squash=0.35, blur=12, fade=0.55):
    w, h = img.size
    top = img.crop((0, 0, w, horizon)).transpose(Image.FLIP_TOP_BOTTOM)
    top = top.resize((w, int(horizon * squash))).filter(ImageFilter.GaussianBlur(blur))
    layer = Image.new("RGBA", img.size, (0, 0, 0, 0))
    layer.paste(top, (0, horizon))
    arr = np.asarray(layer).astype(np.float32); arr[..., 3] *= fade
    return Image.fromarray(arr.astype(np.uint8), "RGBA")
```

Vignette:

```python
def vignette(img, strength=150):
    w, h = img.size
    y, x = np.ogrid[:h, :w]
    dist = np.sqrt(((x - w / 2) / (w / 2)) ** 2 + ((y - h / 2) / (h / 2)) ** 2)
    mask = np.clip((dist - 0.55) / 0.75, 0, 1) ** 2 * strength
    arr = np.asarray(img).astype(np.float32)
    arr *= (1 - mask[..., None] / 255.0)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), "RGB")
```

Overlay-safety ramp (hero text zone):

```python
shade = Image.new("L", (w, h), 0); sd = ImageDraw.Draw(shade)
for x in range(0, int(w * 0.58)):
    t = 1 - x / (w * 0.58)
    sd.line([x, 0, x, h], fill=int(190 * t ** 1.6))
out = Image.composite(Image.new("RGB", (w, h), (3, 4, 10)), out, shade)
```

## 3. Measurement (the acceptance gate)

Do not judge the render by eye. Measure it against the locked hex:

```python
def coverage(arr, rgb, tol=60):
    return (np.abs(arr[..., 0].astype(int) - rgb[0]) <= tol) & \
           (np.abs(arr[..., 1].astype(int) - rgb[1]) <= tol) & \
           (np.abs(arr[..., 2].astype(int) - rgb[2]) <= tol)
```

Report per file: byte size, `coverage()` percentage for each locked accent, mean luminance,
and the left-third vs right-third luminance ratio (hero needs the text zone several times
darker than the art side). Then print a downscaled luminance ASCII map to confirm the
composition actually reads (skyline left-to-right, stacked volumes, headline placement).
`scripts/verify_art.py` does all of this in one call.

## 5. Array-safety rules (Pillow + numpy)

Non-negotiable before any `Image.fromarray` or `alpha_composite` call:

- `fromarray()` rejects `float32`/`float64` arrays — always `.astype(np.uint8)` first.
- `fromarray(x, "RGBA")` needs 4 channels; 3-channel RGB must be `np.dstack([rgb, alpha])`.
- Mask-indexing a 3D array along axis 0 keeps trailing dims: `arr[m]` is `(count, w, 3)`,
  so an RHS of `(count, 3)` or `(count, 1)` does not broadcast — reshape to
  `(count, 1, 1)` with `[:, None, None]` before the assignment.
- `np.asarray(img)` on an RGBA image yields 4 channels; call `img.convert("RGB")` first
  so the array is `(h, w, 3)` and `fromarray(..., "RGB")` accepts it.
- Compute polygon corners with `min/max`; `ImageDraw.rectangle` rejects `y1 < y0`.

These are what turned the first two generator runs into one clean hit. Keep the
byte-identical re-run (`python generate_assets.py`) as the regression check after editing
any of the helpers in §1.
