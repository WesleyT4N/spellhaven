#!/usr/bin/env python3
"""Builds the art of the casting lessons (npm run primerart).

The pictures in art-src/primer/ are PixelLab images (ids in docs/ASSETS.md): the boulder on Isolde's doorstep whole and
cracked, Old Fen's straw target whole and shot through, and one of his little practice dummies up and knocked over. This
script takes away the patches of grass PixelLab stood them on, trims each pair to one frame so that its two looks line
up, and writes them to assets/props/:

  boulder.png, boulder-cracked.png     target.png, target-hit.png     dummy.png, dummy-down.png

Run `npm run models` after it if the boulder changed. Needs Pillow. Running it again gives the same files.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'art-src' / 'primer', ROOT / 'assets' / 'props'
CLEAR = (0, 0, 0, 0)
INK = 24  # as dark as an outline
Img = Image.Image


def grass(p: tuple[int, int, int, int]) -> bool:
    """A green of the ground it was drawn on."""
    r, g, b, a = p
    return a > 0 and g > r * 0.95 and g > b * 2 and g > 24


def mossy(im: Img, x: int, y: int) -> bool:
    """Moss on a stone, which stays: the brightest green, and the shade right by it."""
    near = [im.getpixel((u, v)) for u in range(x - 1, x + 2) for v in range(y - 1, y + 2) if 0 <= u < im.width and 0 <= v < im.height]
    return any(grass(q) and q[1] > 175 for q in near)


def without_ground(im: Img, top: int) -> Img:
    """The picture without the grass from row `top` down, and without the outline that was only the grass's own."""
    out = im.copy()
    px = out.load()
    for y in range(top, im.height):
        for x in range(im.width):
            if grass(px[x, y]) and not mossy(im, x, y):
                px[x, y] = CLEAR
    # outline left with nothing of the thing itself beside them were the edge of the grass
    for _ in range(3):
        lone = []
        for y in range(top, im.height):
            for x in range(im.width):
                p = px[x, y]
                if not p[3] or max(p[:3]) > INK:
                    continue
                near = [px[u, v] for u in range(x - 1, x + 2) for v in range(y - 1, y + 2) if 0 <= u < im.width and 0 <= v < im.height]
                if not any(q[3] and max(q[:3]) > INK for q in near):
                    lone.append((x, y))
        for at in lone:
            px[at] = CLEAR
    return out


def pair(names: tuple[str, str], tops: tuple[int, int], down: int = 0) -> None:
    """Two looks of one thing, cut to the frame that holds both, the second one moved `down` pixels first."""
    ims = [without_ground(Image.open(SRC / f'{n}.png').convert('RGBA'), t) for n, t in zip(names, tops)]
    lower = Image.new('RGBA', ims[1].size, CLEAR)
    lower.paste(ims[1], (0, down))
    ims[1] = lower
    boxes = [im.getbbox() for im in ims]
    box = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))
    for name, im in zip(names, ims):
        im.crop(box).save(OUT / f'{name}.png')
        print(name, im.crop(box).size)


pair(('boulder', 'boulder-cracked'), (30, 30))
pair(('target', 'target-hit'), (64, 64))
pair(('dummy', 'dummy-down'), (40, 28), 7)
