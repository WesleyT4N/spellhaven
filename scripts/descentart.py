#!/usr/bin/env python3
"""Builds what stands in the rooms on the way down to the mage queen (npm run descentart).

The pictures in art-src/descent/ are PixelLab images (ids in docs/ASSETS.md). This script cuts them to size and builds the rest
out of them and out of the interface's rune icons:

  assets/props/way-down.png            the old stair under the seal: PixelLab's shaft in the violet of the doors, with steps drawn in
  assets/props/stone-door.png, -open   the slab that shuts a way, and its frame once the slab is up
  assets/props/camp-<name>.png         what the last mage left in her camp: `kettle`, `bed`, `books` and `slate`
  assets/props/camp-chalk.png          her chalk marks on the floor: which element answers which
  assets/props/orb-stone.png, -lit     the target beyond the gap
  assets/props/small-stone.png, -lit   one of the crowd of stones
  assets/props/stone-ring.png          the ring cut into the floor between them
  assets/props/root-wall.png, -dead    the roots across the passage, and what is left of them
  assets/props/chasm.png               the gap: the picture's cliff, laid side by side over the width of the room
  assets/props/stone-bridge.png        the bridge that comes up over it, out of the picture's nearest slab
  assets/props/stone-dam.png           the boulders that hold the stream back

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


# --- cut to size: the box of the picture that is kept (the same for two looks of one thing) -------------------------
for out, name, box in (
    ('stone-door', 'stone-door', (3, 6, 93, 90)), ('stone-door-open', 'stone-door-open', (3, 6, 93, 90)),
    ('camp-kettle', 'kettle', (3, 1, 59, 61)), ('camp-bed', 'bedroll', (15, 5, 49, 57)), ('camp-books', 'books', (1, 5, 47, 45)), ('camp-slate', 'slate', (0, 0, 48, 56)),
    ('orb-stone', 'orb-stone', (2, 2, 38, 62)), ('orb-stone-lit', 'orb-stone-lit', (2, 2, 38, 62)),
    ('small-stone', 'small-stone', (2, 6, 32, 42)), ('small-stone-lit', 'small-stone-lit', (2, 6, 32, 42)),
    ('root-wall', 'roots', (0, 0, 160, 72)), ('root-wall-dead', 'roots-withered', (0, 0, 160, 72)), ('stone-dam', 'dam', (6, 1, 74, 54)),
):
    im = load(name)
    im = im.crop(box)
    if out.startswith('root-wall'):
        # PixelLab's roots fill their whole square: a rough top and sides where they go into the rock, and what is left
        # of the dead ones slopes down to the way through
        px = im.load()
        for x in range(im.width):
            side = min(x, im.width - 1 - x)
            bump = 5 * math.sin(x / 7.3) + 4 * math.sin(x / 3.1 + 1) + 3 * grain(x // 2, 7)
            top = 9 + bump
            if side < 9:
                top += (9 - side) * 2.2
            if out.endswith('dead'):
                top = 26 + bump + 30 * min(1, side / 46) ** 1.5
            for y in range(im.height):
                if y < top or (out.endswith('dead') and side > 44 + 5 * grain(y // 3, 9)) or side < 2 * grain(y // 3, 4):
                    px[x, y] = (0, 0, 0, 0)
    save(im, out)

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
save(chalk, 'camp-chalk')

# --- the ring cut into the floor between the small stones -------------------------------------------------------------
ring = Image.new('RGBA', (104, 80), CLEAR)
rp = ring.load()
for y in range(ring.height):
    for x in range(ring.width):
        d, turn = math.hypot((x - 51.5) / 48, (y - 39.5) / 36), math.degrees(math.atan2((y - 39.5) / 36, (x - 51.5) / 48)) % 60
        near = math.hypot((x - 51.5) / 12, (y - 39.5) / 9)
        for v, w in ((d, 48), (near, 12)):
            if abs(v - 0.94) * w < 1.3 and not (w == 48 and 26 < turn < 34):
                rp[x, y] = rgb('2f2738')
            elif 0 < (v - 0.94) * w - 1.3 < 1 and y > 39 and not (w == 48 and 26 < turn < 34):
                rp[x, y] = rgb('a79db3')
save(ring, 'stone-ring')

# --- the gap: the cliff of the picture, side by side and every other one turned over, over the dark ---------------------
WIDE, DEEP = 352, 100
cliff = load('chasm').crop((134, 25, 252, 78))
for y in range(cliff.height):
    for x in range(cliff.width):
        if not cliff.getpixel((x, y))[3]:
            cliff.putpixel((x, y), INK)
gap = Image.new('RGBA', (WIDE, DEEP), CLEAR)
gp = gap.load()
rim = [round(3 + 3 * grain(x // 9, 5) + 2 * grain(x // 4, 9)) for x in range(WIDE)]
near = [round(DEEP - 3 - 4 * grain(x // 11, 21) - 2 * grain(x // 5, 27)) for x in range(WIDE)]
for x in range(WIDE):
    turn, at = divmod(x, cliff.width)
    cx = cliff.width - 1 - at if turn % 2 else at
    for y in range(rim[x], near[x]):
        c = cliff.getpixel((cx, y - rim[x])) if y - rim[x] < cliff.height else INK
        # the lower it is, the less light reaches it
        dark = max(0.0, (y - rim[x] - 24) / 34)
        gp[x, y] = (round(c[0] * max(0, 1 - dark)), round(c[1] * max(0, 1 - dark)), round(c[2] * max(0, 1 - dark)), 255)
    # a lit edge where the floor breaks off on the far side, a dark line all round
    gp[x, rim[x]] = INK
    if near[x] + 1 < DEEP:
        gp[x, near[x]] = INK
        gp[x, near[x] + 1] = rgb('b9aeb8')
save(gap, 'chasm')

# --- the bridge over it: the picture's nearest slab, again and again, in the floor's violet grey --------------------------
slab = load('bridge').crop((8, 89, 71, 107))
sp = slab.load()
for y in range(slab.height):
    for x in range(slab.width):
        r, g, b, a = sp[x, y]
        if a:
            sp[x, y] = (round(r * 0.80), round(g * 0.76), round(b * 0.88), 255)
bridge = Image.new('RGBA', (slab.width, 112), CLEAR)
for i in range(7):
    piece = slab.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if i % 2 else slab
    bridge.alpha_composite(piece, (0, i * 15 + 1))
save(bridge, 'stone-bridge')
