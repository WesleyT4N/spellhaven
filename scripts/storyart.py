#!/usr/bin/env python3
"""Draws the story's markers: what points the player at the thing the current beat asks for.

usage: python3 scripts/storyart.py        (needs Pillow)

- assets/ui/story/marker.png: a 13 by 13 gold arrowhead pointing down, which bobs over a villager, a prop or a way out.
- assets/ui/story/arrow.png: eight 17 by 17 frames of a gold arrow, one per direction (east first, then clockwise:
  south-east, south, south-west, west, north-west, north, north-east), shown at the edge of the screen when the
  marked thing is off it.

Stand-ins drawn by code in the UI kit's colours (highlight yellow, a darker gold under it, an ink outline).
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'ui' / 'story'
INK = (0, 0, 0, 255)
GOLD = (255, 227, 122, 255)
SHADE = (221, 154, 85, 255)


def outlined(shape: Image.Image) -> Image.Image:
    """Give a flat shape (alpha only matters) a lit top half, a shaded lower half and a 1px ink outline."""
    w, h = shape.size
    src = shape.load()
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    dst = out.load()
    for y in range(h):
        for x in range(w):
            if src[x, y][3]:
                dst[x, y] = GOLD if not (y + 1 < h and src[x, y + 1][3] == 0) else SHADE
            elif any(0 <= x + dx < w and 0 <= y + dy < h and src[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                dst[x, y] = INK
    return out


def poly(size: int, points: list) -> Image.Image:
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    ImageDraw.Draw(im).polygon(points, fill=(255, 255, 255, 255))
    return im


def marker() -> Image.Image:
    """An arrowhead pointing down: a short stem over a wide head."""
    return outlined(poly(13, [(4, 1), (8, 1), (8, 5), (11, 5), (6, 11), (1, 5), (4, 5)]))


def arrow(turn: float) -> Image.Image:
    """The same arrow pointing along an angle (0 is east, clockwise on screen)."""
    c = 8
    base = [(-6, -2), (0, -2), (0, -5), (6, 0), (0, 5), (0, 2), (-6, 2)]
    pts = [(round(c + x * math.cos(turn) - y * math.sin(turn)), round(c + x * math.sin(turn) + y * math.cos(turn))) for x, y in base]
    return outlined(poly(17, pts))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    marker().save(OUT / 'marker.png')
    sheet = Image.new('RGBA', (17 * 8, 17), (0, 0, 0, 0))
    for i in range(8):
        sheet.paste(arrow(i * math.tau / 8), (i * 17, 0))
    sheet.save(OUT / 'arrow.png')
    print('wrote', OUT / 'marker.png', OUT / 'arrow.png')


if __name__ == '__main__':
    main()
