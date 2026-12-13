#!/usr/bin/env python3
"""Builds the tower room's art and the alchemy effects from the sources in art-src/tower/.

usage: python3 scripts/tower.py        (needs Pillow)

- assets/tiles/planks.png: the floor atlas (all 16 cells the one plank tile). It lies under the room's picture.
- assets/props/tower-room.png: the whole round room as one picture (288x256): a round plank floor, the curved brick
  wall behind it with one window, and dark outside.
- assets/characters/mage/consume.png: the eating and drinking clip, from PixelLab's rows (one direction per row,
  56px frames with the still reference frame first) cut into the mage's 64px cells.
- assets/fx/: bubbles and a glint for the bench, dust for the repair, and the marks over the mage when he eats or
  drinks, drawn the way scripts/hitfx.py draws its sheets and listed in effects.json.
"""
import json
import math
import random
from pathlib import Path
from PIL import Image

from hitfx import Frame, entry

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'tower'
INK = (0, 0, 0, 255)

RAMPS = {
    'brew': ['#2f8a4a', '#6fc45a', '#c6ea7a'],
    'gold': ['#a8642f', '#ffb04a', '#ffe37a'],
    'dust': ['#8a7690', '#c9bcc4', '#fff6e6'],
    'heal': ['#c8352f', '#f76e7a', '#fff6e6'],
    'mana': ['#2f6fc0', '#5ab6e8', '#fff6e6'],
    'food': ['#a8642f', '#dd9a55', '#f3cfa0'],
}


def planks() -> None:
    tile = Image.open(SRC / 'planks.png').convert('RGBA')
    atlas = Image.new('RGBA', (128, 128))
    for i in range(16):
        atlas.paste(tile, ((i % 4) * 32, (i // 4) * 32))
    atlas.save(ROOT / 'assets' / 'tiles' / 'planks.png')


# The round room. These numbers are mirrored in src/game/areas/tower.ts.
ROOM_W, ROOM_H = 288, 256
CX, CY, R = 144, 152, 100
WALL_H = 48


def room() -> None:
    """The whole inside of the tower as one picture: a round plank floor, the curved wall behind it, dark outside."""
    plank = Image.open(SRC / 'planks.png').convert('RGBA')
    brick = Image.open(SRC / 'wall.png').convert('RGBA').crop((0, 0, 64, 32))
    window = Image.open(SRC / 'window.png').convert('RGBA')
    out = Image.new('RGBA', (ROOM_W, ROOM_H), (0, 0, 0, 255))
    px, pp, bp = out.load(), plank.load(), brick.load()
    dark = lambda c, k: (int(c[0] * k), int(c[1] * k), int(c[2] * k), 255)

    def inside(x: float, y: float, r: float = R) -> bool:
        return (x + 0.5 - CX) ** 2 + (y + 0.5 - CY) ** 2 < r * r

    for y in range(ROOM_H):
        for x in range(ROOM_W):
            if inside(x, y):
                c = pp[x % 32, y % 32]
                # the wall's shadow falls on the boards nearest it
                px[x, y] = dark(c, 0.72) if y < CY and not inside(x, y - 7) else c
            elif y < CY and inside(x, y + WALL_H):
                # the wall: the floor's upper edge lifted by the wall's height, bricks bending round with it
                lift = next(d for d in range(WALL_H + 1) if inside(x, y + d))
                u = int((math.atan2(CY - y - lift, x - CX) / math.pi) * 320) % 64
                c = bp[u, (WALL_H - lift) % 32]
                px[x, y] = dark(c, 0.8 + 0.2 * math.sin(math.atan2(CY - y - lift, x - CX)))
    # ink round the floor and along the top of the wall, and a skirting board where they meet
    for y in range(ROOM_H):
        for x in range(ROOM_W):
            edge = inside(x, y, R + 2) and not inside(x, y)
            top = y < CY and inside(x, y + WALL_H + 2) and not inside(x, y + WALL_H)
            skirt = y < CY and not inside(x, y) and inside(x, y + 4)
            if skirt:
                px[x, y] = (106, 61, 31, 255) if inside(x, y + 2) else (168, 100, 47, 255)
            if y >= CY and inside(x, y, R + 6) and not inside(x, y, R + 1):
                # the top of the near wall, seen from above
                px[x, y] = (96, 84, 110, 255) if inside(x, y, R + 5) else (58, 48, 70, 255)
            if (edge and y >= CY) or top or (y < CY and not inside(x, y) and inside(x, y + 1)):
                px[x, y] = INK
    # one window, in the middle of the back wall where the wall faces the room straight on, so it is drawn square
    pane = window.crop(window.getbbox())
    out.alpha_composite(pane, (CX - pane.width // 2, CY - R - WALL_H + 3))
    # the doorway at the bottom: a gap in the edge with a stone step
    for y in range(CY + R - 6, ROOM_H):
        for x in range(CX - 18, CX + 18):
            px[x, y] = pp[x % 32, y % 32] if abs(x - CX) < 16 else INK
    out.save(ROOT / 'assets' / 'props' / 'tower-room.png')


def broken_bench() -> None:
    """The bench before it is mended, made from the mended one so both stand the same way: bottles gone, a split top, dust and a cobweb."""
    im = Image.open(ROOT / 'assets' / 'props' / 'bench.png').convert('RGBA')
    px = im.load()
    for y in range(24):
        for x in range(28, 64):
            px[x, y] = (0, 0, 0, 0)  # the bottles
    for y in range(64):
        for x in range(64):
            r, g, b, a = px[x, y]
            if a and (r, g, b) != INK[:3]:
                grey = (r + g + b) // 3
                px[x, y] = (int(r * 0.6 + grey * 0.3 + 10), int(g * 0.6 + grey * 0.3 + 10), int(b * 0.6 + grey * 0.3 + 14), 255)
    # a split through the top, with a bite out of the front edge
    for x, y in ((38, 24), (38, 25), (37, 26), (37, 27), (36, 28), (37, 29), (37, 30), (38, 31), (38, 32), (36, 31), (36, 32), (37, 31), (37, 32)):
        px[x, y] = INK
    for x in range(36, 39):
        px[x, 32] = (0, 0, 0, 0)
    # a cobweb in the corner under the top, and one strand down to the shelf
    web = (201, 188, 196, 255)
    for i in range(9):
        px[52 - i, 34 + i] = web
    for i in range(0, 9, 2):
        px[52 - i, 34] = web
        px[52, 34 + i] = web
    for i in range(5):
        px[49 - i // 2, 36 + i] = web
    im.save(ROOT / 'assets' / 'props' / 'bench-broken.png')


def consume() -> None:
    rows = Image.open(SRC / 'consume-rows.png').convert('RGBA')
    rows = rows.crop((0, rows.height - 448, 392, rows.height))
    bg = rows.getpixel((0, 0))
    px = rows.load()
    for y in range(rows.height):
        for x in range(rows.width):
            if px[x, y][:3] == bg[:3]:
                px[x, y] = (0, 0, 0, 0)
    out = Image.new('RGBA', (6 * 64, 8 * 64))
    for r in range(8):
        for f in range(6):
            cell = rows.crop(((f + 1) * 56, r * 56, (f + 2) * 56, (r + 1) * 56))
            out.paste(cell, (f * 64 + 4, r * 64 + 4))
    out.save(ROOT / 'assets' / 'characters' / 'mage' / 'consume.png')


def bubbles() -> list:
    """Over the cauldron while it brews, 32x40, twelve frames that loop: bubbles rise, swell and pop."""
    rng = random.Random(3)
    bubs = [(rng.uniform(-7, 7), rng.randrange(12), rng.uniform(1.2, 2.6), rng.uniform(-0.5, 0.5)) for _ in range(6)]
    out = []
    for t in range(12):
        f = Frame(32, 40)
        for x0, start, size, drift in bubs:
            k = ((t - start) % 12) / 12
            x, y = 16 + x0 + drift * k * 8 + math.sin(k * math.tau) * 1.5, 34 - k * 26
            if k > 0.86:
                for a in range(4):
                    f.ray(x, y, a / 4 * math.tau + 0.8, size + 1, size + 2.5, 3)
                continue
            r = size * (0.5 + k)
            f.disc(x, y, r, 2)
            if r >= 1.5:
                f.disc(x - r * 0.35, y - r * 0.35, r * 0.3, 3)
        out.append(f.render(RAMPS['brew']))
    return out


def glint() -> list:
    """Over the cauldron when the potion is ready, 32x40, eight frames that loop: a star that turns and two small ones."""
    out = []
    for t in range(8):
        f = Frame(32, 40)
        k = math.sin(t / 8 * math.pi)
        for cx, cy, big, lag in ((16, 14, 8, 0), (7, 24, 4, 3), (25, 22, 4, 5)):
            s = math.sin(((t + lag) % 8) / 8 * math.pi)
            r = big * (0.45 + 0.55 * s)
            for i in range(4):
                f.ray(cx, cy, i / 4 * math.tau, 0, r, 2, 3 if big > 4 and s > 0.5 else 1)
            for i in range(4):
                f.ray(cx, cy, i / 4 * math.tau + math.pi / 4, 0, r * 0.45, 2)
            f.disc(cx, cy, 1 + (1.2 if big > 4 else 0) * s, 3)
        f.disc(16, 14 - 0 * k, 1.5, 3)
        out.append(f.render(RAMPS['gold']))
    return out


def mend() -> list:
    """Where the bench is mended, 72x64, eight frames: dust bursts out low, gold stars fly up."""
    rng = random.Random(5)
    balls = [(rng.uniform(math.pi, math.tau), rng.uniform(0.6, 1.0), rng.uniform(4, 7)) for _ in range(8)]
    stars = [(rng.uniform(-22, 22), rng.uniform(0.7, 1.2)) for _ in range(5)]
    frames = []
    for t in range(8):
        k = t / 7
        dust, gold = Frame(72, 64), Frame(72, 64)
        for a, sp, size in balls:
            d = (6 + 24 * (1 - (1 - k) ** 2)) * sp
            r = size * (1 - k ** 1.5)
            if r >= 0.5:
                x, y = 36 + math.cos(a) * d, 50 + math.sin(a) * d * 0.35 - k * 6
                dust.disc(x, y, r, 1 if k > 0.55 else 2)
                if r > 2.5:
                    dust.disc(x - r * 0.3, y - r * 0.3, r * 0.4, 3)
        for x0, sp in stars:
            if k < 0.92:
                x, y = 36 + x0 * (0.4 + 0.6 * k), 40 - 34 * k * sp
                r = 4 * (1 - k) + 1
                for i in range(4):
                    gold.ray(x, y, i / 4 * math.tau, 0, r, 2 if k > 0.5 else 3)
                gold.disc(x, y, 1, 3)
        im = dust.render(RAMPS['dust'])
        im.alpha_composite(gold.render(RAMPS['gold']))
        frames.append(im)
    return frames


def heart(f: Frame, x: float, y: float, s: int, c: int, hi: int) -> None:
    f.disc(x - s * 0.5, y, s * 0.55, c)
    f.disc(x + s * 0.5, y, s * 0.55, c)
    f.d.polygon([(round(x - s), round(y + 1)), (round(x + s), round(y + 1)), (round(x), round(y + s + 1))], fill=c)
    f.d.point((round(x - s * 0.5), round(y - 1)), fill=hi)


def drop(f: Frame, x: float, y: float, s: int, c: int, hi: int) -> None:
    f.disc(x, y + 1, s * 0.6, c)
    f.d.polygon([(round(x - s * 0.5), round(y)), (round(x + s * 0.5), round(y)), (round(x), round(y - s - 1))], fill=c)
    f.d.point((round(x - 1), round(y + 1)), fill=hi)


def rise(shape, ramp: str, seed: int) -> list:
    """Marks rising over the mage's head after a drink, 40x44, eight frames."""
    rng = random.Random(seed)
    bits = [(rng.uniform(-12, 12), rng.randrange(0, 3), rng.choice((3, 4, 4))) for _ in range(4)]
    out = []
    for t in range(8):
        f = Frame(40, 44)
        for x0, lag, s in bits:
            k = (t - lag) / 6
            if 0 <= k <= 1:
                size = s if k < 0.7 else max(1, s - 2)
                shape(f, 20 + x0 + math.sin(k * 5 + x0) * 2, 36 - k * 28, size, 1 if k > 0.75 else 2, 3)
        out.append(f.render(RAMPS[ramp]))
    return out


def crumbs() -> list:
    """Crumbs dropping from a bite, 32x28, six frames."""
    rng = random.Random(9)
    bits = [(rng.uniform(-1, 1), rng.uniform(0.5, 1.2), rng.choice((0.6, 1, 1.4))) for _ in range(7)]
    out = []
    for t in range(6):
        f = Frame(32, 28)
        for vx, vy, size in bits:
            x, y = 16 + vx * t * 2.2, 8 - vy * t * 2.4 + t * t * 0.9
            if y < 26:
                f.disc(x, y, size if t < 4 else 0.4, 3 if t < 2 else 2 if t < 4 else 1)
        out.append(f.render(RAMPS['food']))
    return out


def effects() -> None:
    by = 'Drawn by scripts/tower.py.'
    made = {
        'brew-bubbles': entry('brew-bubbles.png', bubbles(), 6, 10, True, [16, 34], 'front', f'Bubbles over the cauldron while a potion brews. Anchor = the cauldron mouth. {by}'),
        'brew-ready': entry('brew-ready.png', glint(), 4, 10, True, [16, 26], 'front', f'Glint over the cauldron when the potion is ready. Anchor = the cauldron mouth. {by}'),
        'mend-burst': entry('mend-burst.png', mend(), 4, 12, False, [36, 54], 'front', f'Dust and stars when the bench is mended. Anchor = the foot of the bench. {by}'),
        'drink-heal': entry('drink-heal.png', rise(heart, 'heal', 2), 4, 12, False, [20, 40], 'front', f'Hearts rising after a healing potion. Anchor = the top of the head. {by}'),
        'drink-mana': entry('drink-mana.png', rise(drop, 'mana', 4), 4, 12, False, [20, 40], 'front', f'Drops rising after a mana potion. Anchor = the top of the head. {by}'),
        'eat-crumbs': entry('eat-crumbs.png', crumbs(), 6, 14, False, [16, 8], 'front', f'Crumbs from a bite of food. Anchor = the mouth. {by}'),
    }
    path = ROOT / 'assets' / 'fx' / 'effects.json'
    data = json.loads(path.read_text())
    data['effects'].update(made)
    path.write_text(json.dumps(data, indent=1) + '\n')


if __name__ == '__main__':
    planks()
    room()
    broken_bench()
    consume()
    effects()
    print('wrote the plank atlas, the tower room, the consume clip and six effect sheets')
