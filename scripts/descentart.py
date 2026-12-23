#!/usr/bin/env python3
"""Builds the old stair down to the mage queen, and the last mage's chalk marks in her hall (npm run descentart).

art-src/descent/hole.png is a PixelLab image (its id is in docs/ASSETS.md); the marks are made out of the interface's rune icons:

  assets/props/way-down.png     the old stair under the seal: PixelLab's shaft in the violet of the doors, with steps drawn in
  assets/props/hall-chalk.png   her chalk marks on the hall's floor: which element answers which

Needs Pillow. Running it again gives the same files.
"""
import math
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, PROPS, KIT = ROOT / 'art-src' / 'descent', ROOT / 'assets' / 'props', ROOT / 'assets' / 'ui' / 'kit'
Img = Image.Image
RGBA = tuple[int, int, int, int]
CLEAR: RGBA = (0, 0, 0, 0)
INK: RGBA = (0, 0, 0, 255)


def rgb(h: str) -> RGBA:
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def load(name: str) -> Img:
    return Image.open(SRC / f'{name}.png').convert('RGBA')


def save(im: Img, name: str) -> None:
    im.save(PROPS / f'{name}.png')
    print(name, *im.size)


def grain(x: int, y: int) -> float:
    """A fixed random number from 0 to 1 for a pixel."""
    n = (x * 374761393 + y * 668265263) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535


# --- the old stair ---------------------------------------------------------------------------------------------------
VIOLET = [rgb('4b3c63'), rgb('6d5b8c'), rgb('8f7fb0'), rgb('b3a5cf')]
shaft = load('hole')
px = shaft.load()
for y in range(shaft.height):
    for x in range(shaft.width):
        r, g, b, a = px[x, y]
        if a and r > 120:  # the pale rim, in the doors' violet, lighter at the top left
            light = (r + g + b) / 765 + (64 - x - y) / 320
            px[x, y] = VIOLET[min(3, max(0, int(light * 4) - 0))]
# the steps go down from the right round the wall of the shaft, each darker and lower than the last
for i, tone in enumerate(('8f7fb0', '6d5b8c', '544570', '3c3054', '281f3b')):
    top, x0, x1 = 24 + i * 5, 45 - i * 7, 53 - i * 7
    for y in range(top, top + 7):
        for x in range(x0 - 5, x1 + 2):
            if (x - 31.5) ** 2 + (y - 31) ** 2 < 20.5 ** 2:
                px[x, y] = INK if y in (top, top + 6) or x == x0 - 5 else rgb(tone)
save(shaft.crop((2, 2, 62, 62)), 'way-down')

# --- her chalk marks: two pairs of runes with a line between them ------------------------------------------------------
CHALK = [rgb('e9e2ea'), rgb('c4bac8')]
chalk = Image.new('RGBA', (92, 72), CLEAR)
cp = chalk.load()


def draw(x: float, y: float) -> None:
    """One dab of chalk, crumbled."""
    for dx, dy in ((0, 0), (1, 0), (0, 1)):
        q = (round(x) + dx, round(y) + dy)
        if 0 <= q[0] < chalk.width and 0 <= q[1] < chalk.height and grain(*q) > 0.22:
            cp[q] = CHALK[grain(q[1], q[0]) > 0.6]


def rune(name: str, x0: int, y0: int) -> None:
    """A rune as she drew it: the outline of its sign, 28 pixels wide."""
    sign = Image.open(KIT / f'rune_{name}_glyph2.png').convert('RGBA')
    sp = sign.load()
    inside = lambda x, y: 0 <= x < sign.width and 0 <= y < sign.height and sp[x, y][3] > 0
    for y in range(sign.height):
        for x in range(sign.width):
            if inside(x, y) and not all(inside(x + i, y + j) for i, j in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                draw(x0 + (28 - sign.width) / 2 + x, y0 + (28 - sign.height) / 2 + y)


for row, (left, right) in enumerate((('ember', 'tide'), ('root', 'gale'))):
    y = 4 + row * 36
    rune(left, 0, y)
    rune(right, 63, y)
    for x in range(34, 58):
        draw(x, y + 14 + math.sin(x * 0.5) * 0.8)
    for i in range(5):
        for s in (-1, 1):
            draw(34 + i, y + 14 + s * i)
            draw(57 - i, y + 14 + s * i)
save(chalk, 'hall-chalk')
