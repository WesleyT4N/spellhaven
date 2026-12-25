#!/usr/bin/env python3
"""Builds the mage queen's art, the last boss's (npm run queenart).

The pictures in art-src/queen/ are PixelLab images (ids in docs/ASSETS.md): `queen.png`, her still; `queen-rows.png`, her
animations as a sheet of rows (one action per row, each starting with the frame it was animated from, on a flat
background); `stones.png`, her four floating stones with their signs unlit, and `stones-split.png`, the same four broken.
This script cuts them into what the game reads:

  assets/monsters/mage-queen/        one strip per action and `mage-queen.json`, laid out like the other bosses' (112px cells)
  assets/monsters/mage-queen.png     her still
  assets/monsters/mage-queen/stone-<element>.png, -lit.png, -split.png   her stones: asleep, with the sign lit in the
                                     element's colours, and broken
  assets/props/hall-<name>.png       what stands in her hall: `pillar.png`, `brazier.png` and `throne.png`, their flat
                                     background taken away and set on the canvas the hall places them by

Her death is made here: PixelLab blew her hat off, so she comes apart into pale dust from the hat down instead. Stray
sparks PixelLab drew round her go, since the game draws its own effects.

Needs Pillow. Running it again gives the same files.
"""
import json
from pathlib import Path
from PIL import Image
from steady import copy_over, find, inside

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'queen'
OUT = ROOT / 'assets' / 'monsters'
BG = (31, 37, 44)  # the flat background PixelLab's sheet views come on
CELL, FOOT = 112, (56, 100)
Img = Image.Image
made: list[tuple[str, tuple[int, int]]] = []


def save(im: Img, path: str) -> None:
    (OUT / path).parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT / path)
    made.append((path, im.size))


def body(im: Img) -> Img:
    """The biggest joined-up shape of a picture: her, without the sparks and specks round her."""
    px, seen, best = im.load(), set(), []
    for start in ((x, y) for y in range(im.height) for x in range(im.width)):
        if start in seen or not px[start][3]:
            continue
        seen.add(start)
        shape, todo = [], [start]
        while todo:
            x, y = todo.pop()
            shape.append((x, y))
            for q in ((x + i, y + j) for i in (-1, 0, 1) for j in (-1, 0, 1)):
                if 0 <= q[0] < im.width and 0 <= q[1] < im.height and q not in seen and px[q][3]:
                    seen.add(q)
                    todo.append(q)
        if len(shape) > len(best):
            best = shape
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    op = out.load()
    for q in best:
        op[q] = px[q]
    return out


sheet = Image.open(SRC / 'queen-rows.png').convert('RGBA')
sheet.putdata([(0, 0, 0, 0) if p[:3] == BG else p for p in sheet.get_flattened_data()])


def row(r: int, *cols: int) -> list[Img]:
    return [body(sheet.crop((c * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL))) for c in cols]


def grain(x: int, y: int) -> float:
    """A fixed random number from 0 to 1 for a pixel."""
    n = (x * 374761393 + y * 668265263) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 65535


def crumbled(im: Img, k: float) -> Img:
    """Her picture `k` of the way (0 to 1) to dust: it goes from the top down, and what is about to go turns to ash."""
    box = im.getbbox()
    assert box
    out, src = Image.new('RGBA', im.size, (0, 0, 0, 0)), im.load()
    op = out.load()
    for y in range(im.height):
        for x in range(im.width):
            if not src[x, y][3]:
                continue
            left = (y - box[1]) / (box[3] - box[1]) * 0.6 + grain(x // 2, y // 2) * 0.4 - k * 1.1
            if left <= 0:
                continue
            op[x, y] = (201, 188, 196, 255) if left < 0.05 else (138, 118, 144, 255) if left < 0.12 else src[x, y]
    return out


kneel = row(10, 8) + row(11, 2, 3, 4)  # (the row's first frame has a wisp of steam joined to her hat)
LOOP, HOLD, ONCE = 'loops', 'its first frames once, then the rest again and again for as long as the warning lasts', 'played once, and held on its last frame'
# name, frames, fps, the frame it goes round again from (None: all of it), what it is
clips: list[tuple[str, list[Img], int, int | None, str]] = [
    ('idle', row(0, 1, 2, 3, 4), 5, None, f'standing between spells: {LOOP}'),
    ('walk', row(1, 1, 2, 3, 4, 3, 2), 7, None, f'gliding to another spot: {LOOP}'),
    ('talk', row(14, 1, 2, 3, 4, 5, 6, 5, 4), 6, 2, 'speaking, a hand at her chest'),
]
for el, up, down, what in (('fire', row(2, 1, 2, 3, 4, 5, 6, 5), 6, 'one hand raised, and brought down to point'),
                           ('water', row(3, 1, 2, 3, 4, 5, 6, 5), 7, 'both arms spread, and swept forward'),
                           ('wind', row(4, 1, 2, 3, 4, 5, 6, 5), 8, 'arms crossed tight, and let go with her hair blown out'),
                           ('earth', row(5, 1, 2, 3, 4, 5, 6, 7, 8), 9, 'both fists raised over her hat, and slammed down')):
    clips.append((f'{el}-windup', up, 8, 4 if el == 'earth' else 3, f'her {el} spell, {what}: {HOLD}'))
    clips.append((f'{el}-attack', row(down, 1, 2, 3, 4, 5, 6), 14, 5, f'her {el} spell let go: {ONCE}'))
sink = row(10, 1, 2, 3, 4, 5, 6, 7, 8)
clips += [
    ('hurt', row(13, 1, 2, 3, 4), 14, 3, f'a spell of hers broken, or a hit while she stands: {ONCE}'),
    ('sink', sink, 14, 7, f'her knees giving way: {ONCE}'),
    ('open', kneel, 5, None, f'on the floor, out of breath, open to every hit: {LOOP}'),
    ('open-hurt', row(12, 1, 2, 3, 4), 14, 3, f'hit while she is down: {ONCE}'),
    ('rise', sink[::-1], 14, 7, f'getting up again (the fall, backwards): {ONCE}'),
    ('death', [crumbled(kneel[0], i / 11) for i in range(12)], 9, 11, 'coming apart into dust, played once by the scene where she fell, after `open` has gone on for `after.steps`'),
]
# PixelLab left her mouth out of some frames, so it came and went as she stood. One frame's face goes on every frame she
# stands or glides in, and on the few of her other clips where the mouth was lost; elsewhere her face is meant to change.
FACE, EYES, MOUTH = inside([(50, 30, 61, 39)]), inside([(51, 31, 60, 35)]), inside([(52, 36, 59, 38)])
ACROSS = range(-1, 2)
frames_of = {name: frames for name, frames, *_ in clips}
calm = frames_of['idle'][3].copy()


def steady(name: str, at: list[int], face: Img, features: list[tuple[int, int]], reach: int = 7) -> None:
    for i in at:
        im = frames_of[name][i]
        _, dx, dy = find(face, im, EYES, reach, ACROSS)
        frames_of[name][i] = copy_over(face, im, features, (dx, dy))


steady('idle', [0, 1, 2, 3], calm, FACE)
steady('walk', [0, 1, 2, 3, 4, 5], calm, FACE)
steady('talk', [3, 7], calm, FACE)
steady('wind-attack', [0], calm, MOUTH)
steady('earth-attack', [2, 3, 4, 5], calm, MOUTH)
shout = frames_of['water-windup'][1].copy()
steady('water-windup', [2, 5], shout, inside([(51, 31, 60, 38)]))

data: dict = {
    'note': f'The mage queen, the last boss, facing south only. PixelLab picture and animations (art-src/queen/), cut into strips by scripts/queenart.py. The feet sit at {FOOT} in a {CELL}px cell. One strip per action, frames left to right. `from` is the frame a clip goes round again from once it has played through.',
    'cell': CELL, 'foot': {'x': FOOT[0], 'y': FOOT[1]}, 'rows': ['south'],
}
for name, frames, fps, again, note in clips:
    strip = Image.new('RGBA', (CELL * len(frames), CELL), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        strip.paste(f, (i * CELL, 0))
    save(strip, f'mage-queen/{name}.png')
    data[name] = {'sheet': f'monsters/mage-queen/{name}.png', 'frames': len(frames), 'fps': fps, **({} if again is None else {'from': again}), 'note': note}
data['death']['after'] = {'clip': 'open', 'steps': 200}
(OUT / 'mage-queen' / 'mage-queen.json').write_text(json.dumps(data, indent=2) + '\n')
save(Image.open(SRC / 'queen.png').convert('RGBA').crop((8, 8, 104, 104)), 'mage-queen.png')

# --- the stones ----------------------------------------------------------------------------------------------------
# a lit sign's colours, from its bright middle to its edge
SIGN = {'fire': ('ffe37a', 'f26b3a'), 'water': ('bfe8ff', '2f8fe0'), 'earth': ('c6ea7a', '3fa04a'), 'wind': ('ffffff', '9fdfe0')}
# how pale a pixel must be to be part of the sign
PALE = {'fire': 150, 'water': 135, 'earth': 135, 'wind': 150}
stones, split = Image.open(SRC / 'stones.png').convert('RGBA'), Image.open(SRC / 'stones-split.png').convert('RGBA')


def rgba(h: str) -> tuple[int, int, int, int]:
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


for i, (el, (bright, edge)) in enumerate((e, SIGN[e]) for e in ('fire', 'water', 'earth', 'wind')):
    at = (i * 32, 0, i * 32 + 32, 32)
    stone = stones.crop(at)
    lit, px = stone.copy(), stone.load()
    lp = lit.load()
    # the carved sign is the palest joined-up thing on the face of the stone, away from its rim
    pale = Image.new('RGBA', stone.size, (0, 0, 0, 0))
    for y in range(7, 26):
        for x in range(8, 25):
            if px[x, y][3] and min(px[x, y][:3]) > PALE[el]:
                pale.putpixel((x, y), px[x, y])
    sign = body(pale).load()
    for y in range(6, 27):
        for x in range(7, 26):
            if sign[x, y][3]:
                lp[x, y] = rgba(bright)
            elif px[x, y][3] and min(px[x, y][:3]) > 60 and any(sign[x + dx, y + dy][3] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                lp[x, y] = rgba(edge)
    save(stone, f'mage-queen/stone-{el}.png')
    save(lit, f'mage-queen/stone-{el}-lit.png')
    save(split.crop(at), f'mage-queen/stone-{el}-split.png')

# --- her hall ------------------------------------------------------------------------------------------------------
for name, box in (('pillar', (7, 1, 47, 113)), ('brazier', (0, 0, 40, 52)), ('throne', (0, 0, 80, 112))):
    piece = Image.open(SRC / f'{name}.png').convert('RGBA')
    # the background is what joins up with the picture's edge: the same colour inside the drawing stays
    px, todo = piece.load(), [(x, y) for x in range(piece.width) for y in range(piece.height) if x in (0, piece.width - 1) or y in (0, piece.height - 1)]
    while todo:
        x, y = todo.pop()
        if 0 <= x < piece.width and 0 <= y < piece.height and px[x, y][3] and px[x, y][:3] == BG:
            px[x, y] = (0, 0, 0, 0)
            todo += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    save(piece.crop(box), f'../props/hall-{name}.png')

for path, size in made:
    print(path, *size)
