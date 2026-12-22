#!/usr/bin/env python3
"""Builds the art for raising the tower (npm run raisingart): what the ruin's room looks like inside, the four rune
stones round the tower, the plans by its door, and the boss heart's icon. (The deepstone is scripts/mineart.py's.)

Every picture is repainted from one the game already has, or drawn here from text; nothing is generated.

  assets/props/tower-room-ruin.png  the tower's room (scripts/tower.py) with a hole in its back wall, boards gone and moss
  assets/props/tower-ruin-sky.png   the sky through that hole four times over: at dawn, by day, at dusk and at night
  assets/props/tower-stone.png      a stone asleep, from the forest's rune stone with its carving grown over
  assets/props/tower-stone-<element>.png, ...-lit.png   the same awake, its moss shaken off and its rune showing, and burning
  assets/props/tower-plans.png      the request board's frame with a drawing of the tower pinned up
  assets/ui/kit/icon_boss_heart.png

Needs Pillow. Running it again gives the same files.
"""
import json
import math
import random
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets'
PROPS = OUT / 'props'
INK = (0, 0, 0, 255)


def rgb(h: str) -> tuple[int, int, int, int]:
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def load(name: str) -> Image.Image:
    return Image.open(PROPS / f'{name}.png').convert('RGBA')


# --- the ruined room ---------------------------------------------------------------------------------------------
# The hole's box on the back wall. src/scenes/towerView.ts draws the sky at the same corner.
HX, HY, HW, HH = 46, 5, 76, 52
MOSS = [rgb('3f6b3a'), rgb('5a8a48'), rgb('7fae5c')]
SKIES = {
    'dawn': [(126, 138, 204), (214, 150, 170), (255, 190, 140), (255, 224, 160)],
    'day': [(92, 170, 232), (120, 190, 238), (150, 208, 242), (186, 226, 246)],
    'dusk': [(74, 60, 136), (150, 74, 130), (232, 110, 84), (255, 170, 80)],
    'night': [(20, 26, 62), (26, 38, 84), (36, 54, 108), (48, 72, 130)],
}
HILLS = {'dawn': ('7a6a92', '574a72'), 'day': ('7fae8c', '4f8458'), 'dusk': ('6a3f6a', '40284e'), 'night': ('1c2a50', '121a36')}


def hole() -> set[tuple[int, int]]:
    """The pixels where the wall is gone: a ragged round, broken along the courses of brick, which are 8 high."""
    rnd, out = random.Random(8), set()
    for row in range(HH // 4 + 1):
        mid = (row * 4 + 2 - HH / 2) / (HH / 2)
        wide = math.sqrt(max(0, 1 - mid * mid)) * HW / 2
        left, right = HW / 2 - wide + rnd.uniform(-1, 6), HW / 2 + wide - rnd.uniform(-1, 6)
        for y in range(row * 4, min(HH, row * 4 + 4)):
            for x in range(max(0, round(left)), min(HW, round(right))):
                out.add((x, y))
    return out


def room() -> None:
    im, rnd = load('tower-room'), random.Random(4)
    px, gone = im.load(), hole()
    # worn: everything a little greyer and darker
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            grey = (r + g + b) / 3
            px[x, y] = tuple(round((c * 0.72 + grey * 0.28) * 0.9) for c in (r, g, b)) + (a,)
    # cracks running down the wall
    for x0 in (136, 160, 214, 240):
        x = x0
        for y in range(rnd.randrange(2, 14), rnd.randrange(36, 58)):
            px[x, y] = rgb('2a2230')
            x = min(254, max(33, x + rnd.choice((-1, 0, 0, 1))))
    # the hole: dark behind (the game paints the sky there), with the broken ends of the bricks lit round it
    for x, y in gone:
        px[HX + x, HY + y] = rgb('2a2230')
    for x, y in gone:
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy) in gone:
                continue
            px[HX + x + dx, HY + y + dy] = rgb('a896ae') if dy >= 0 else rgb('4a3e54')
    # boards that have rotted through, each a run of one plank (they are 16 high)
    for bx, by, bw in ((60, 116, 34), (150, 132, 40), (196, 180, 30), (92, 212, 26), (168, 244, 22), (40, 180, 18)):
        for y in range(by + 2, by + 13):
            jag = rnd.randrange(0, 5)
            for x in range(bx + jag, bx + bw - rnd.randrange(0, 5)):
                px[x, y] = rgb('1c141c') if y > by + 4 else rgb('120c12')
        for x in range(bx + 3, bx + bw - 4):
            px[x, by + 13] = rgb('8a5a34')
    # moss along the foot of the wall and in the corners, thickest under the hole
    for _ in range(620):
        x = rnd.choice((rnd.gauss(84, 26), rnd.uniform(33, 254)))
        y = 62 + abs(rnd.gauss(0, 7 if 50 < x < 120 else 3))
        if rnd.random() < 0.25:
            x, y = rnd.choice((33 + abs(rnd.gauss(0, 5)), 254 - abs(rnd.gauss(0, 5)))), rnd.uniform(66, 260)
        if 33 <= x < 254 and y < 262:
            for dx in (0, 1):
                px[int(x) + dx, int(y)] = rnd.choice(MOSS)
    im.save(PROPS / 'tower-room-ruin.png')

    sheet = Image.new('RGBA', (HW * 4, HH), (0, 0, 0, 0))
    sp, stars = sheet.load(), random.Random(3)
    lights = {(stars.randrange(HW), stars.randrange(30)) for _ in range(16)}
    for i, (name, bands) in enumerate(SKIES.items()):
        far, near = (rgb(h) for h in HILLS[name])
        for x, y in gone:
            at = y / HH * 4.4 + (0.25 if (x + y) % 2 else 0)
            c = bands[min(3, int(at))] + (255,)
            if name == 'night' and (x, y) in lights:
                c = rgb('fff6e6')
            if y > 36 + 4 * math.sin(x * 0.09 + 1):
                c = far
            if y > 43 + 3 * math.sin(x * 0.15 + 4):
                c = near
            # the wall is thick: its inside shows in shadow down the left and along the top
            if (x - 3, y) not in gone or (x, y - 3) not in gone:
                c = rgb('3a3044')
            sp[i * HW + x, y] = c
    sheet.save(PROPS / 'tower-ruin-sky.png')


# --- the rune stones ---------------------------------------------------------------------------------------------
GLYPHS = {
    'fire': ['....x....', '...xx....', '...xxx...', '..xxxx.x.', '.xxx.xxx.', '.xx...xx.', 'xxx.x.xxx', 'xx.xxx.xx', 'xx.xxx.xx', '.xx.x.xx.', '..xxxxx..'],
    'water': ['....x....', '....x....', '...xxx...', '...x.x...', '..xx.xx..', '..x...x..', '.xx...xx.', '.x.....x.', '.x.x...x.', '.xx.x.xx.', '..xxxxx..'],
    'earth': ['....x....', '...xxx...', '..xx.xx..', '.xx.x.xx.', 'xx..x..xx', 'x.x.x.x.x', 'x..xxx..x', 'xx..x..xx', '.xx.x.xx.', '..xxxxx..', '....x....'],
    'wind': ['..xxxxx..', '.xx...xx.', 'xx.....xx', 'x...xx..x', 'x..x..x.x', 'x..x.xx.x', '...x....x', '....xxxx.', 'xxxxxxx..', '.........', '..xxxxxxx'],
}
# (dim, bright, brightest) for each element
TONES = {'fire': ('a8452c', 'ff8a3a', 'ffe37a'), 'water': ('2f5f9a', '5ab6e8', 'e4f6ff'), 'earth': ('2f7a42', '7fd860', 'e8ffb8'), 'wind': ('8a98a8', 'dff2f6', 'ffffff')}
GX, GY = 20, 17  # the glyph's corner on the stone


def green(p: tuple[int, int, int, int]) -> bool:
    return p[3] > 0 and p[1] > p[0] and p[1] > p[2] + 6


def stones() -> None:
    src = load('rune-stone')
    # asleep: the old carving at its foot is covered with moss
    sleep, sp = src.copy(), src.load()
    px, rnd = sleep.load(), random.Random(2)
    for y in range(30, 52):
        for x in range(18, 34):
            r, g, b, a = sp[x, y]
            if a and r > b + 24 and r > g:
                px[x, y] = rgb('35603a') if rnd.random() < 0.35 else rgb('6f6d78') if y < 44 else rgb('56893c')
    sleep.save(PROPS / 'tower-stone.png')
    # awake: bare rock above the turf
    bare = sleep.copy()
    bp = bare.load()
    for y in range(0, 45):
        for x in range(12, 34):
            if green(bp[x, y]):
                light = (bp[x, y][1] - 90) / 130
                bp[x, y] = rgb('8b8994') if light > 0.75 else rgb('7a7884') if light > 0.3 else rgb('5c5a68')
    for el, rows in GLYPHS.items():
        dim, bright, best = (rgb(t) for t in TONES[el])
        for lit in (False, True):
            im = bare.copy()
            ip = im.load()
            on = {(GX + x, GY + y) for y, row in enumerate(rows) for x, ch in enumerate(row) if ch == 'x'}
            if lit:
                # the light of the rune falls on the whole face of the stone
                for y in range(im.height):
                    for x in range(im.width):
                        r, g, b, a = ip[x, y]
                        if not a or r + g + b < 120:
                            continue
                        k = max(0, 0.55 - math.hypot(x - GX - 4, y - GY - 5) / 46)
                        ip[x, y] = tuple(round(c + (t - c) * k) for c, t in zip((r, g, b), bright)) + (a,)
            for x, y in on:
                if ip[x, y + 1][3] and (x, y + 1) not in on:
                    ip[x, y + 1] = rgb('3a3844') if not lit else dim
            for x, y in on:
                ip[x, y] = (best if (x - GX + y - GY) % 3 else bright) if lit else dim
            im.save(PROPS / f'tower-stone-{el}{"-lit" if lit else ""}.png')


# --- the plans ---------------------------------------------------------------------------------------------------
PLAN = [
    '.......b.......',
    '......bbb......',
    '.....bb.bb.....',
    '....bb...bb....',
    '...bb.....bb...',
    '..bbbbbbbbbbb..',
    '..b.b.b.b.b.b..',
    '..bbbbbbbbbbb..',
    '...b.......b...',
    '...b..bb...b...',
    '...b..bb...b...',
    '...bbbbbbbbb...',
    '...b.......b...',
    '...b..bb...b...',
    '...b..bb...b...',
    '...bbbbbbbbb...',
    '...b..bbb..b...',
    '...b..b.b..b...',
    '.bbbbbbbbbbbbb.',
]


def plans() -> None:
    im = load('board')
    px = im.load()
    for y, row in enumerate(PLAN):
        for x, ch in enumerate(row):
            if ch == 'b':
                px[14 + x, 15 + y] = rgb('3f6fb0')
    im.save(PROPS / 'tower-plans.png')


# --- the boss heart's icon ---------------------------------------------------------------------------------------
def icon() -> None:
    colors = {'a': INK, 'b': rgb('fff0c8'), 'c': rgb('ff9a5a'), 'd': rgb('c8352f'), 'e': rgb('6a1a3a')}
    rows = [
        '..aa...aa..',
        '.addaaadda.',
        'adccdadccda',
        'adcbcdcbcda',
        'aedccbccdea',
        '.aedcbcdea.',
        '..aedcdea..',
        '...aedea...',
        '....aea....',
        '.....a.....',
    ]
    im = Image.new('RGBA', (len(rows[0]), len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                im.putpixel((x, y), colors[ch])
    im.save(OUT / 'ui' / 'kit' / 'icon_boss_heart.png')
    path = OUT / 'ui' / 'kit.json'
    kit = json.loads(path.read_text())
    kit['sprites']['icon_boss_heart'] = {'w': im.width, 'h': im.height}
    path.write_text(json.dumps(kit, indent=1))


room()
stones()
plans()
icon()
print('wrote the ruined room, the rune stones, the plans and the boss heart to assets/')
