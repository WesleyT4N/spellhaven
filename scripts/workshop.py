#!/usr/bin/env python3
"""Builds the art of the tower's workshop, the room between the home and the top floor.

    python3 scripts/workshop.py   # or: npm run workshop        (needs Pillow)

- assets/props/tower-workshop-room.png: the whole room as one picture (288x288), laid out as scripts/tower.py lays out
  the home (the same model wears both): a floor of worn sandstone slabs, the brick wall behind, the tops of the other
  walls, and dark outside. There is no doorway: the stairs come up the floor. Its windows are the home's (tower-window.png).
- assets/props/jar-shelf.png, worktable.png, stove.png, supply-crates.png: the PixelLab pictures in art-src/workshop/,
  trimmed. The stove's fire is taken out, since the game burns a toon one there (src/scenes/propFx.ts).
The room is drawn here by code, not generated.
"""
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, TOWER, PROPS = ROOT / 'art-src' / 'workshop', ROOT / 'art-src' / 'tower', ROOT / 'assets' / 'props'
INK = (0, 0, 0, 255)

# The room. These numbers are mirrored in src/game/areas/room.ts.
W, H = 288, 288
X0, Y0, X1, Y1 = 32, 64, 256, 264  # the floor
WALL, SIDE = 64, 6
SLAB = 20  # how deep a course of slabs is
STONES = ['8d7462', '97806c', '83695a', '9c8872', '8a7768']
JOINT = '4e3d3a'


def rgb(h: str) -> tuple[int, int, int]:
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def shade(c, k: float):
    return tuple(max(0, min(255, int(v * k))) for v in c[:3]) + (255,)


def slabs() -> dict[tuple[int, int], tuple[int, int, int, int]]:
    """The floor, pixel by pixel: courses of slabs of uneven width, each lit along its top left edge, some cracked."""
    rnd, out = random.Random(12), {}
    for row, top in enumerate(range(Y0, Y1, SLAB)):
        x = X0 - rnd.randrange(4, 26)
        while x < X1:
            wide = rnd.randrange(24, 46)
            stone, crack = rgb(rnd.choice(STONES)), rnd.random() < 0.16
            cx, tall = x + wide * rnd.uniform(0.3, 0.7), min(SLAB, Y1 - top)
            for dy in range(tall):
                cx += rnd.choice((-1, 0, 0, 1))
                for dx in range(wide):
                    at = (x + dx, top + dy)
                    if not X0 <= at[0] < X1:
                        continue
                    corner = (dx in (0, wide - 1)) and dy in (0, SLAB - 2)
                    if dx == wide - 1 or dy == SLAB - 1 or corner:
                        c = shade(rgb(JOINT), 1)
                    elif dx == 0 or dy == 0:
                        c = shade(stone, 1.16)
                    elif dx == wide - 2 or dy == SLAB - 2:
                        c = shade(stone, 0.84)
                    elif crack and int(cx) == at[0] and 3 < dy < SLAB - 4:
                        c = shade(stone, 0.62)
                    else:
                        # worn: a few flecks, lighter and darker
                        n = rnd.random()
                        c = shade(stone, 1.08 if n > 0.965 else 0.9 if n < 0.04 else 1)
                    out[at] = c
            x += wide
    return out


def room() -> None:
    brick = Image.open(TOWER / 'wall.png').convert('RGBA').crop((0, 0, 64, 32)).load()
    out, floor = Image.new('RGBA', (W, H), INK), slabs()
    px = out.load()
    mid = (X0 + X1) / 2
    top, rim = (96, 84, 110, 255), (58, 48, 70, 255)
    for y in range(H):
        for x in range(W):
            if (x, y) in floor:
                # the wall's shadow falls on the slabs nearest it
                px[x, y] = shade(floor[x, y], 0.72) if y < Y0 + 7 else floor[x, y]
            elif X0 <= x < X1 and Y0 - WALL <= y < Y0:
                px[x, y] = shade(brick[(x - X0) % 64, (y - Y0 + WALL) % 32], 1 - 0.18 * (abs(x + 0.5 - mid) / (mid - X0)) ** 2)
            elif (X0 - SIDE <= x < X0 or X1 <= x < X1 + SIDE) and y < Y1 + SIDE or (Y1 <= y < Y1 + SIDE and X0 - SIDE <= x < X1 + SIDE):
                px[x, y] = rim if x in (X0 - SIDE, X1 + SIDE - 1) or y == Y1 + SIDE - 1 else top
    # a beam along the wall's foot and one along its top, with a peg every so often
    for x in range(X0, X1):
        px[x, Y0 - 4], px[x, Y0 - 3] = (168, 100, 47, 255), (138, 82, 40, 255)
        px[x, Y0 - 2], px[x, Y0 - 1] = (106, 61, 31, 255), INK
        px[x, Y0 - WALL] = INK
    for y in range(0, Y1):
        px[X0 - 1, y] = px[X1, y] = INK
    for x in range(X0 - 1, X1 + 1):
        px[x, Y1] = INK
    out.save(PROPS / 'tower-workshop-room.png')


def furnishings() -> None:
    for src, name in (('jars', 'jar-shelf'), ('worktable', 'worktable'), ('stove', 'stove'), ('crates', 'supply-crates')):
        im = Image.open(SRC / f'{src}.png').convert('RGBA')
        im = im.crop(im.getbbox())
        if src == 'stove':
            px = im.load()
            for y in range(34, 56):
                for x in range(8, 30):
                    r, g, b, a = px[x, y]
                    if a and r > 110 and r > b * 1.35 and fire_at(x, y):
                        px[x, y] = (122, 44, 26, 255) if y > 47 else (58, 24, 24, 255)
        if src == 'worktable':
            im = squared(im)
        # one clear pixel all round, for the ink
        framed = Image.new('RGBA', (im.width + 2, im.height + 2))
        framed.paste(im, (1, 1))
        framed.save(PROPS / f'{name}.png')
        print(name, framed.size)


def squared(im: Image.Image) -> Image.Image:
    """The worktable with its top as wide at the back as at the front, since the stage lays it down as a rectangle, and cut at the table's right edge, since the end of the vise's handle would hang in the air."""
    px = im.load()
    out = im.copy()
    op = out.load()
    left, right = 1, im.width - 8
    for y in range(im.height):
        row = [x for x in range(im.width) if px[x, y][3]]
        if 6 <= y < 25:
            a, b = min(row), min(max(row), right)
            for x in range(left, right + 1):
                op[x, y] = px[a + round((x - left) * (b - a) / (right - left)), y]
        elif 25 <= y < 34:
            for x in range(left, min(row)):
                op[x, y] = px[min(row), y]
        for x in [*range(left), *range(right + 1, im.width)]:
            op[x, y] = (0, 0, 0, 0)
    return out


def fire_at(x: int, y: int) -> bool:
    """Inside the stove's little door, clear of its brass frame."""
    return 10 <= x <= 26 and 39 <= y <= 51


if __name__ == '__main__':
    room()
    furnishings()
    print("wrote the tower's workshop")
