#!/usr/bin/env python3
"""Verify generated concept-art assets against a locked palette.

Usage:
  python verify_art.py <asset_dir> [--yellow RRGGBB] [--pink RRGGBB]
                       [--tol 60] [--map FILE] [--all-maps] [--width 88]

Prints per-file byte size, accent coverage %, mean luminance and a left/right
luminance split (hero text-zone safety), then optionally an ASCII luminance map
to confirm composition. Run this after generating a set; do not judge by eye.

Requires: pillow, numpy.
"""
import argparse
import os
import sys

import numpy as np
from PIL import Image

CHARS = " .:-=+*#%@"


def hexrgb(text):
    t = text.strip().lstrip("#")
    if len(t) != 6:
        raise argparse.ArgumentTypeError("expected RRGGBB, got %r" % text)
    return tuple(int(t[i:i + 2], 16) for i in (0, 2, 4))


def coverage(arr, rgb, tol):
    """Fraction of pixels within `tol` per channel of the locked hex (0-100)."""
    r, g, b = rgb
    a = arr.astype(np.int16)
    mask = ((np.abs(a[..., 0] - r) <= tol)
            & (np.abs(a[..., 1] - g) <= tol)
            & (np.abs(a[..., 2] - b) <= tol))
    return mask.mean() * 100.0


def ascii_map(path, width):
    im = Image.open(path).convert("L")
    w, h = im.size
    height = max(1, int(width * h / w * 0.5))
    small = np.asarray(im.resize((width, height)))
    lines = []
    for row in small:
        lines.append("".join(CHARS[min(9, int(v / 256 * 10))] for v in row))
    return lines


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("asset_dir")
    ap.add_argument("--yellow", type=hexrgb, default=(255, 230, 0))
    ap.add_argument("--pink", type=hexrgb, default=(255, 46, 136))
    ap.add_argument("--tol", type=int, default=60)
    ap.add_argument("--map", default=None, help="filename to print an ASCII map for")
    ap.add_argument("--all-maps", action="store_true")
    ap.add_argument("--width", type=int, default=88)
    args = ap.parse_args()

    if not os.path.isdir(args.asset_dir):
        print("not a directory: %s" % args.asset_dir, file=sys.stderr)
        return 2

    files = sorted(f for f in os.listdir(args.asset_dir) if f.lower().endswith(".png"))
    if not files:
        print("no PNGs in %s" % args.asset_dir, file=sys.stderr)
        return 2

    print("%-22s %-12s %8s %7s %7s %7s %7s"
          % ("file", "size", "bytes", "yel%", "pink%", "mean", "L/R"))
    total = 0
    for name in files:
        path = os.path.join(args.asset_dir, name)
        size = os.path.getsize(path)
        total += size
        arr = np.asarray(Image.open(path).convert("RGB"))
        lum = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
        h, w = lum.shape
        left = lum[:, :max(1, int(w * 0.30))].mean()
        right = lum[:, int(w * 0.60):].mean()
        ratio = right / left if left > 0 else float("inf")
        print("%-22s %-12s %8d %7.2f %7.2f %7.2f %7.2f"
              % (name, "%dx%d" % (w, h), size,
                 coverage(arr, args.yellow, args.tol),
                 coverage(arr, args.pink, args.tol),
                 lum.mean(), ratio))
    print("%-22s %-12s %8d" % ("TOTAL", "", total))

    targets = []
    if args.all_maps:
        targets = files
    elif args.map:
        if args.map not in files:
            print("--map %s not in folder" % args.map, file=sys.stderr)
            return 2
        targets = [args.map]
    for name in targets:
        print("\n%s:" % name)
        for line in ascii_map(os.path.join(args.asset_dir, name), args.width):
            print(line)
    return 0


if __name__ == "__main__":
    sys.exit(main())
