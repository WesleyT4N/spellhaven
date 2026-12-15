#!/usr/bin/env python3
"""Draws the marker of the room-arranging screen.

usage: python3 scripts/arrangeart.py        (needs Pillow)

- assets/ui/arrange/marker.png: a 15 by 15 cream cross of four arrowheads (the sign for "move"), which bobs over
  the piece of furniture that is chosen.

A stand-in drawn by code in the UI kit's colours (cream, a parchment shade under it, an ink outline).
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'ui' / 'arrange'
INK = (0, 0, 0, 255)
CREAM = (255, 246, 230, 255)
SHADE = (221, 154, 85, 255)


def outlined(shape: Image.Image) -> Image.Image:
    """Give a flat shape a lit body, a shaded lower edge and a 1px ink outline."""
    w, h = shape.size
    src = shape.load()
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3]:
                dst[x, y] = CREAM if not (y + 1 < h and src[x, y + 1][3] == 0) else SHADE
            elif any(0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                dst[x, y] = INK
    return out


def marker() -> Image.Image:
    """Four arrowheads on a cross, pointing up, right, down and left."""
    im = Image.new('RGBA', (15, 15), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    white = (255, 255, 255, 255)
    d.line([(7, 2), (7, 12)], fill=white)
    d.line([(2, 7), (12, 7)], fill=white)
    d.polygon([(7, 1), (5, 3), (9, 3)], fill=white)
    d.polygon([(7, 13), (5, 11), (9, 11)], fill=white)
    d.polygon([(1, 7), (3, 5), (3, 9)], fill=white)
    d.polygon([(13, 7), (11, 5), (11, 9)], fill=white)
    return outlined(im)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    marker().save(OUT / 'marker.png')
    print('wrote', OUT / 'marker.png')


if __name__ == '__main__':
    main()
