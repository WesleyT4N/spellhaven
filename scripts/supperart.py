#!/usr/bin/env python3
"""Builds the art of supper in the town square (npm run supperart).

The pictures in art-src/supper/ are PixelLab images (ids in docs/ASSETS.md): `table.png`, the laid table, and
`eat-rows.png`, the five villagers with their food in their hands, one row each of nine frames (the picture they were
animated from, and then eight of eating). This script cuts them into what the game reads:

  assets/props/supper-table.png      the table with planks in its top, which PixelLab left empty, and without the
                                     paving it drew between the legs
  assets/villagers/<id>/eat.png      a strip of nine 48px frames, facing south, laid out as `eat` in villagers.json says

The splashes PixelLab drew round Isolde's mug go, and so do the shadows under Maren's and Wick's feet.

Needs Pillow. Running it again gives the same files.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'art-src' / 'supper', ROOT / 'assets'
CELL, FRAMES = 48, 9
WHO = ['maren', 'fen', 'isolde', 'wick', 'tobin']
CLEAR = (0, 0, 0, 0)
SHADOW = (83, 66, 86, 255)  # what PixelLab stands two of them on
Img = Image.Image


def body(im: Img) -> Img:
    """The biggest joined-up shape of a picture: somebody, without the drops flying round them."""
    px, seen, best = im.load(), set(), []
    for start in ((x, y) for y in range(im.height) for x in range(im.width)):
        if start in seen or not px[start][3]:
            continue
        seen.add(start)
        shape, todo = [], [start]
        while todo:
            x, y = todo.pop()
            shape.append((x, y))
            for q in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if 0 <= q[0] < im.width and 0 <= q[1] < im.height and q not in seen and px[q][3]:
                    seen.add(q)
                    todo.append(q)
        if len(shape) > len(best):
            best = shape
    out = Image.new('RGBA', im.size, CLEAR)
    op = out.load()
    for q in best:
        op[q] = px[q]
    return out


def table() -> None:
    im = Image.open(SRC / 'table.png').convert('RGBA')
    px = im.load()
    x0, y0, x1, y1 = im.getbbox()
    # the front edge of the top: the lowest row that is drawn from end to end
    edge = max(y for y in range(y0, y1) if sum(px[x, y][3] > 0 for x in range(x0, x1)) >= (x1 - x0) - 2)
    # planks: every clear pixel between the outline's two sides, a row of boards running along the table
    for y in range(y0, edge):
        row = [x for x in range(x0, x1) if px[x, y][3]]
        if len(row) < 2 or row[-1] - row[0] < 120:
            continue
        for x in range(row[0], row[-1]):
            if px[x, y][3] < 255:
                board = (y - y0) // 7
                grain = (x * 7 + board * 53 + y * 3) % 41
                px[x, y] = (150, 92, 48, 255) if grain in (0, 1, 2) else (186, 120, 64, 255) if board % 2 else (176, 111, 58, 255)
    # under the top only the legs stay: they are warm wood, and the paving between them is a dull green
    for y in range(edge + 1, y1):
        for x in range(x0, x1):
            r, g, b, a = px[x, y]
            if a and (a < 255 or (r <= g + 14 and max(r, g, b) > 24)):
                px[x, y] = CLEAR
    legs = {(x, y) for y in range(edge + 1, y1) for x in range(x0, x1) if px[x, y][3]}
    warm = {q for q in legs if px[q][0] > 60}
    for x, y in legs:
        if not any((x + i, y + j) in warm for i in (-1, 0, 1) for j in (-1, 0, 1)):
            px[x, y] = CLEAR
    out = im.crop(im.getbbox())
    out.save(OUT / 'props' / 'supper-table.png')
    print('supper-table', out.size, 'its top is', edge - y0 + 1, 'rows')


def eaters() -> None:
    rows = Image.open(SRC / 'eat-rows.png').convert('RGBA')
    for r, who in enumerate(WHO):
        strip = Image.new('RGBA', (CELL * FRAMES, CELL), CLEAR)
        for i in range(FRAMES):
            f = rows.crop((i * CELL, r * CELL, (i + 1) * CELL, (r + 1) * CELL))
            if who in ('maren', 'wick'):
                f.putdata([CLEAR if p == SHADOW else p for p in f.get_flattened_data()])
            strip.paste(body(f), (i * CELL, 0))
        strip.save(OUT / 'villagers' / who / 'eat.png')
        print(who, strip.getbbox())


table()
eaters()
