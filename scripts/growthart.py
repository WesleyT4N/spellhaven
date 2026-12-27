"""Builds the art of the growing town (npm run growthart): the huts the homes start as, the stone houses they become,
the newcomers' buildings, the run-down tower's looks, and what grows wild on the tower's hill.

Only the two travellers and the stall's two other looks are generated (PixelLab, art-src/growth/). Every other picture is cut, repainted or drawn by this script from the buildings' own pictures in
assets/props/ (scripts/buildings.py makes those), so the new looks keep their lines, their scale and their colours.
The stone houses keep today's outline to the pixel, which is why they can wear the same models (art-src/models/growth.ts).

Writes into assets/props/. Run it again after changing a building's picture, then `npm run models`.
"""
import math
import random
from pathlib import Path

import numpy as np
from PIL import Image

from buildings import fill_inside

ROOT = Path(__file__).resolve().parent.parent
PROPS = ROOT / 'assets' / 'props'
INK = (23, 18, 28)


def load(name):
    return np.array(Image.open(PROPS / f'{name}.png').convert('RGBA'))


def save(name, a):
    Image.fromarray(a.astype(np.uint8), 'RGBA').save(PROPS / f'{name}.png')


def hexa(h):
    return np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)


def lum(a):
    return a[..., 0] * 0.3 + a[..., 1] * 0.59 + a[..., 2] * 0.11


# --- masonry -------------------------------------------------------------------------------------------------------
# (mortar, shadow, stone, stone lighter, highlight): each building has a stone of its own
GREY = ['#3d3a50', '#6f7084', '#8f92a2', '#a1a4b2', '#c0c3cd']
SAND = ['#5a4238', '#a5896a', '#cbb088', '#d8c19b', '#ecdcb8']
MOSS = ['#3b4340', '#6d7a6c', '#92a08a', '#a3b09a', '#c3ceb4']
OCHRE = ['#4f3a30', '#93745a', '#b89672', '#c8a985', '#e0c8a4']
CREAM = ['#83654e', '#d3c2a2', '#ecdfc2', '#f4ead0', '#fffaea']


def masonry(w, h, tones, seed=1, course=10):
    """Courses of cut stone: blocks of uneven width, each lit along its top and left and shaded at its foot."""
    rnd, a = random.Random(seed), np.zeros((h, w, 3))
    mortar, dark, mid, light, high = (hexa(t) for t in tones)
    a[:] = mortar
    y, row = 0, 0
    while y < h:
        x = -rnd.randrange(3, 14)
        while x < w:
            bw = rnd.randrange(12, 24)
            face = light if rnd.random() < 0.4 else mid
            x0, x1, y0, y1 = max(0, x), min(w, x + bw - 1), y, min(h, y + course - 1)
            if x1 > x0 and y1 > y0:
                a[y0:y1, x0:x1] = face
                a[y0:y0 + 1, x0:x1] = high
                if x >= 0: a[y0:y1, x0:x0 + 1] = high
                a[max(y0, y1 - 2):y1, x0:x1] = dark
                if x + bw - 1 <= w: a[y0 + 1:y1, x1 - 1:x1] = dark
                for _ in range(rnd.randrange(0, 3)):
                    px, py = rnd.randrange(x0, x1), rnd.randrange(y0, y1)
                    a[py, px:min(x1, px + 2)] = dark
            x += bw
        y += course
        row += 1
    return a


def restone(a, mask, tones, seed, keep=1.0):
    """The masked part of a picture turned to masonry, keeping how light or dark it was painted there."""
    out, l = a.astype(float).copy(), lum(a[..., :3].astype(float))
    if not mask.any(): return out
    ref = np.percentile(l[mask], 85)
    k = np.clip(l / ref, 0.55, 1.04)[..., None]
    wall = masonry(a.shape[1], a.shape[0], tones, seed)
    out[..., :3] = np.where(mask[..., None], wall * (1 - keep + keep * k), out[..., :3])
    return np.clip(out, 0, 255)


def tidy(mask, n=2):
    """A mask with specks and hairlines (the drawing's own small strokes on the plaster) closed over."""
    m = mask.copy()
    for grow in [True] * n + [False] * n:
        p = np.pad(m, 1, constant_values=not grow)
        near = [p[1:-1, 1:-1], p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]]
        m = np.logical_or.reduce(near) if grow else np.logical_and.reduce(near)
    return m


def plaster(a):
    """Where a wall is plastered: pale and warm, wherever the drawing is not timber, stone, glass or roof."""
    r, g, b = (a[..., i].astype(int) for i in range(3))
    return (a[..., 3] > 0) & (r > 150) & (g > 125) & (b > 95) & (r - b < 85) & (r - b > 12)


def recolour(a, mask, dark, light, lo=None, hi=None, ink=42):
    """The masked part repainted between two colours by how light it was."""
    l = lum(a[..., :3].astype(float))
    lo = np.percentile(l[mask], 3) if lo is None else lo
    hi = np.percentile(l[mask], 97) if hi is None else hi
    k = np.clip((l - lo) / max(1, hi - lo), 0, 1)[..., None]
    out = a.astype(float).copy()
    line = (l < ink)[..., None] # the drawn lines stay as they are
    out[..., :3] = np.where(mask[..., None] & ~line, hexa(dark) * (1 - k) + hexa(light) * k, out[..., :3])
    return out


def poly(shape, points):
    """A filled polygon as a mask."""
    from PIL import ImageDraw
    im = Image.new('1', (shape[1], shape[0]))
    ImageDraw.Draw(im).polygon(points, fill=1)
    return np.array(im)


def box(shape, x0, y0, x1, y1):
    m = np.zeros(shape[:2], bool)
    m[y0:y1, x0:x1] = True
    return m


# --- the four homes in stone ---------------------------------------------------------------------------------------
def stone_houses():
    inn = load('inn')
    walls = tidy(plaster(inn) & (box(inn.shape, 6, 98, 214, 184)), 1) & (inn[..., 3] > 0)
    save('stone-inn', restone(inn, walls & (lum(inn[..., :3].astype(float)) > 95), SAND, 3))

    cot = load('cottage')
    walls = plaster(cot) & box(cot.shape, 14, 84, 160, 172)
    # the thatch comes down over the porch: only what is under the eaves is wall
    under = poly(cot.shape, [(85, 84), (122, 134), (122, 178), (50, 178), (50, 134)]) | box(cot.shape, 14, 114, 50, 172) | box(cot.shape, 122, 114, 160, 172)
    save('stone-cottage', restone(cot, walls & under, MOSS, 5))

    # the smithy was half stone already: its timber gable goes to stone too, on a paler stone than before
    smi = load('smithy')
    r, g, b = (smi[..., i].astype(int) for i in range(3))
    grey = (abs(r - g) < 22) & (b >= r - 4) & (r > 62) & (smi[..., 3] > 0)
    under = poly(smi.shape, [(111, 82), (208, 156), (212, 222), (12, 222), (16, 156)])
    keep = box(smi.shape, 82, 158, 142, 222) | box(smi.shape, 98, 88, 126, 134) | box(smi.shape, 50, 205, 64, 227) | box(smi.shape, 160, 205, 176, 227)
    save('stone-smithy', restone(smi, tidy(grey & under & ~keep, 2) & under & ~keep & ((r - b) < 18), GREY, 7, 0.4))

    farm = load('farmhouse')
    gable = poly(farm.shape, [(99, 67), (184, 137), (184, 195), (14, 195), (14, 137)])
    cut = [(84, 90, 115, 120), (28, 150, 58, 180), (141, 150, 171, 180), (64, 139, 135, 199), (17, 132, 181, 142), (17, 186, 66, 197), (133, 186, 181, 197), (10, 138, 19, 199), (179, 138, 189, 199)]
    keep = np.logical_or.reduce([box(farm.shape, *c) for c in cut])
    save('stone-farmhouse', farm_stone(farm, gable & ~keep & (farm[..., 3] > 0)))


def bare_walls():
    """The same buildings while they go up: the walls alone, with stone where the eaves and the roof's edge hung over them."""
    porch = lambda a, top, l, r, eave, foot: poly(a.shape, [((l + r) // 2, top), (r, eave), (r, foot), (l, foot), (l, eave)])
    for name, tones, seed, roof, shape in (
        ('stone-inn', SAND, 3, lambda r, g, b: r - g > 52, lambda a: box(a.shape, 8, 98, 212, 193) | porch(a, 110, 71, 149, 150, 198)),
        ('stone-cottage', MOSS, 5, lambda r, g, b: (r - b > 70) & (g > 100), lambda a: box(a.shape, 8, 106, 166, 173) | porch(a, 84, 49, 123, 133, 179)),
        ('bathhouse', CREAM, 9, lambda r, g, b: b - r > 28, lambda a: box(a.shape, 8, 106, 166, 173) | porch(a, 84, 49, 123, 133, 179)),
        ('stone-smithy', GREY, 7, lambda r, g, b: b - r > 11, lambda a: poly(a.shape, [(111, 76), (212, 152), (212, 226), (12, 226), (12, 152)])),
        ('stone-farmhouse', OCHRE, 11, lambda r, g, b: (r - b > 88) & (r > 150), lambda a: poly(a.shape, [(99, 66), (188, 140), (188, 199), (11, 199), (11, 140)]))):
        a, short = load(name), name.replace('stone-', '')
        r, g, b = (a[..., i].astype(int) for i in range(3))
        inside, wall = shape(a), masonry(a.shape[1], a.shape[0], tones, seed)
        out = a.astype(float)
        over = inside & ((a[..., 3] == 0) | roof(r, g, b))
        out[over] = np.dstack([wall, np.full(a.shape[:2], 255)])[over]
        out[~inside] = 0
        save(f'walls-{short}', out)
    save('walls-waygate', gate())
    boards = np.zeros((32, 32, 4))
    boards[:] = [*hexa('#a87f52'), 255]
    for x in range(0, 32, 8):
        boards[:, x] = [*hexa('#5e4030'), 255]
        boards[:, x + 1] = [*hexa('#c09a68'), 255]
        boards[(x * 5 + 6) % 32, x:x + 8] = [*hexa('#6d4c36'), 255]
    save('boards', boards)


def farm_stone(farm, mask):
    out = restone(farm, mask, OCHRE, 11, 0.0)
    # shade it under the eaves, as the boards were
    h, w = farm.shape[:2]
    yy, xx = np.mgrid[0:h, 0:w]
    under = yy - (67 + 0.83 * abs(xx - 99))
    k = np.where(under < 5, 0.62, np.where(under < 9, 0.82, 1.0))[..., None]
    out[..., :3] = np.where(mask[..., None], out[..., :3] * k, out[..., :3])
    return out


# --- the huts ------------------------------------------------------------------------------------------------------
HUT_W, FAR_CUT = 120, 16
# How far the hut's walls stand in from the edges of its roof, and how wide the post at each corner is.
HUT_EAVE, HUT_POST = 8, 8


def hut(name, roof, wall, patches, seed):
    """A small gabled hut: the middle of the farmhouse, brought down lower, its boards greyed and its roof patched."""
    farm = load('farmhouse')
    x0 = 40
    a = farm[:, x0:x0 + HUT_W].copy()
    # no window in the gable: the boards under it carried up
    boards = a[120:131, 44:78]
    a[88:120, 44:78] = np.concatenate([boards[::-1], boards, boards[::-1]], axis=0)[-32:]
    slope = lambda x: 0.86 * abs(x - 59.5)
    a = np.concatenate([a[:118], a[134:]], axis=0)
    # the roof reaches out past the walls, as the farmhouse's does: nothing under it but the farmhouse's own corner posts,
    # which stand where the crop cut its windows in half
    beam = 125
    for x in range(HUT_EAVE):
        under = int(62 + slope(x)) + 1 + x // 2
        a[under:, [x, HUT_W - 1 - x]] = 0
    left, right = HUT_EAVE + HUT_POST, HUT_W - HUT_EAVE - HUT_POST
    a[beam:, HUT_EAVE:left] = farm[beam + 16:, 11:11 + HUT_POST]
    a[beam:, right - 1:HUT_W - HUT_EAVE] = farm[beam + 16:, 187 - HUT_POST:188]
    # the join between two boards that fell right beside each post
    a[beam:, left + 1] = a[beam:, left + 4]
    a[beam:, right - 3] = a[beam:, right - 5]
    h = a.shape[0]
    yy, xx = np.mgrid[0:h, 0:HUT_W]
    a[yy < slope(xx) + FAR_CUT] = 0
    is_roof = (yy < 62 + 0.86 * abs(xx - 59.5) + 3) & (a[..., 3] > 0) & (a[..., 0].astype(int) - a[..., 2] > 60)
    out = recolour(a, is_roof, *roof)
    is_wall = ~is_roof & (a[..., 3] > 0)
    out = recolour(out, is_wall, *wall)
    rnd = random.Random(seed)
    # patches nailed over the holes in the roof, lying along its slope
    for (px, py, pw, ph, tone) in patches:
        s = -0.86 if px < 60 else 0.86
        for i in range(pw):
            for j in range(ph):
                x, y = px + i, int(py + j + s * i)
                if 0 <= x < HUT_W and 0 <= y < h and is_roof[y, x]:
                    edge = i in (0, pw - 1) or j in (0, ph - 1)
                    out[y, x, :3] = INK if edge else hexa(tone) * (0.9 if j % 4 == 3 else 1)
    # loose straw hanging over the front edge of the roof
    for x in range(2, HUT_W - 2, 3):
        y = int(62 + 0.86 * abs(x - 59.5)) + 3
        for k in range(rnd.randrange(0, 5)):
            if y + k < h: out[y + k, x, :3] = hexa(roof[0])
    out = out[FAR_CUT:]
    save(name, out)


def huts():
    grey = ('#3a2c28', '#8d7660')
    hut('hut-inn', ('#6b3626', '#b06a45'), ('#40302a', '#9a8064'), [(20, 74, 16, 12, '#8d7660'), (78, 34, 14, 10, '#c89a5a')], 1)
    hut('hut-cottage', ('#8a6a2c', '#d9bc62'), grey, [(74, 40, 16, 12, '#a08a5c'), (28, 70, 12, 9, '#7c6a4a')], 2)
    hut('hut-smithy', ('#3a3640', '#6e6a78'), ('#3a2c28', '#7a6a60'), [(16, 80, 18, 12, '#8d7660'), (82, 48, 14, 12, '#585464')], 3)
    hut('hut-farmhouse', ('#7a5a28', '#bb9448'), ('#4a3626', '#a07a52'), [(24, 72, 16, 11, '#a08a5c'), (76, 34, 15, 11, '#8a6a3c')], 4)


# --- the newcomers' buildings --------------------------------------------------------------------------------------
def newcomers():
    # the bathhouse: the cottage's shape in pale stone, under blue slates
    cot = load('cottage')
    r, g, b = (cot[..., i].astype(int) for i in range(3))
    thatch = (r - b > 70) & (g > 104) & (r > 150) & (cot[..., 3] > 0) & (np.mgrid[0:cot.shape[0], 0:cot.shape[1]][0] < 134)
    walls = plaster(cot) & ~thatch
    under = poly(cot.shape, [(85, 84), (122, 134), (122, 178), (50, 178), (50, 134)]) | box(cot.shape, 14, 114, 50, 172) | box(cot.shape, 122, 114, 160, 172)
    out = restone(cot, walls & under, CREAM, 9)
    out = recolour(out.astype(np.uint8), thatch, '#1d5674', '#74c4d8')
    save('bathhouse', out)

    # its pool, empty, full and hot: a wide low ring of the same stone (the well's shape, drawn anew)
    for name, water in (('pool', None), ('pool-full', ('#2c6fb4', '#5aa6e0', '#c4ecff')), ('pool-hot', ('#3f9aa8', '#86d8d2', '#ffffff'))):
        save(name, pool(water))
    save('waygate', gate())


POOL = (104, 66) # its size; the rim is an oval 51 by 27 about (52, 28), standing 10 pixels high


def pool(water):
    w, h = POOL
    a = np.zeros((h, w, 4))
    yy, xx = np.mgrid[0:h, 0:w]
    wall = masonry(w, h, CREAM, 4, 9)
    o = lambda cx, cy, rx, ry: ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2 <= 1
    side = (o(51.5, 38, 51, 27) | ((yy >= 28) & (yy <= 38) & (abs(xx - 51.5) <= 51))) & (yy > 27)
    a[side] = np.dstack([wall * 0.86, np.full((h, w), 255)])[side]
    rim, hole = o(51.5, 28, 51, 27), o(51.5, 28, 41, 20)
    a[rim] = [*hexa(CREAM[2]), 255]
    ang = np.arctan2((yy - 28) / 27, (xx - 51.5) / 51)
    a[rim & (np.abs((ang * 9 / math.pi) % 1 - 0.5) > 0.46)] = [*hexa(CREAM[0]), 255] # the joins between its stones
    a[rim & ~o(51.5, 29, 50, 26.5) & (yy < 40)] = [*hexa(CREAM[4]), 255]
    a[hole] = [*hexa('#8f7d68'), 255]
    a[hole & ~o(51.5, 32, 40, 19)] = [*hexa('#5c4c42'), 255]
    if water:
        dark, mid, light = (hexa(t) for t in water)
        level = o(51.5, 30, 40, 18.5) & hole
        a[level] = [*mid, 255]
        a[level & ~o(51.5, 33, 38, 17)] = [*dark, 255]
        for cx, cy, l in ((36, 27, 11), (60, 34, 14), (66, 24, 8), (42, 38, 9)):
            for i in range(l):
                y = cy + round(1.4 * math.sin(i * 0.8))
                if level[y, cx + i]: a[y, cx + i] = [*light, 255]
    edge = np.pad(a[..., 3] > 0, 1)
    solid = edge[1:-1, 1:-1]
    rimline = solid & ~(edge[:-2, 1:-1] & edge[2:, 1:-1] & edge[1:-1, :-2] & edge[1:-1, 2:])
    a[rimline] = [*INK, 255]
    a[hole & ~o(51.5, 28, 40, 19)] = [*INK, 255]
    return a


GATE = (112, 122) # its size; the ring's middle is at (56, 58), 52 across its half outside and 34 inside


def gate():
    """The way gate: a standing ring of carved stones on a stepped base, one rune stone for each element."""
    w, h = GATE
    a = np.zeros((h, w, 4))
    yy, xx = np.mgrid[0:h, 0:w]
    mortar, dark, mid, light, high = (hexa(t) for t in GREY)
    r, ang = np.hypot(xx - 55.5, yy - 58), np.arctan2(yy - 58, xx - 55.5)
    ring = (r <= 52) & (r >= 33) & (yy < 108)
    n = 14
    part = (ang / (2 * math.pi) * n) % n
    a[ring] = [*mid, 255]
    lit = np.cos(ang + 2.3)
    a[ring & (lit > 0.35)] = [*light, 255]
    a[ring & (lit < -0.45)] = [*(mid * 0.86), 255]
    a[ring & (r > 49)] = [*high, 255]
    a[ring & (r > 49) & (lit < 0)] = [*dark, 255]
    a[ring & (r < 36)] = [*dark, 255]
    a[ring & (np.abs(part % 1 - 0.5) > 0.47)] = [*mortar, 255]
    # the four rune stones: a coloured gem at each quarter of the ring
    for k, tone in ((-0.75, '#f26b3a'), (-0.25, '#6fc45a'), (-1.02, '#3f8fd8'), (0.02, '#c8904a')):
        cx, cy = 55.5 + 42.5 * math.cos(k * math.pi), 58 + 42.5 * math.sin(k * math.pi)
        d = abs(xx - cx) + abs(yy - cy)
        a[d <= 7] = [*INK, 255]
        a[d <= 5.5] = [*hexa(tone), 255]
        a[(d <= 3) & (yy < cy) & (xx <= cx)] = [*(hexa(tone) * 0.4 + 153), 255]
    # the base it stands on
    base = masonry(w, h, GREY, 12, 9)
    for x0, x1, y0, y1 in ((12, 100, 100, 110), (4, 108, 109, 121)):
        m = box((h, w), x0, y0, x1, y1)
        a[m] = np.dstack([base, np.full((h, w), 255)])[m]
        a[y0, x0:x1] = [*high, 255]
    edge = np.pad(a[..., 3] > 0, 1)
    solid = edge[1:-1, 1:-1]
    a[solid & ~(edge[:-2, 1:-1] & edge[2:, 1:-1] & edge[1:-1, :-2] & edge[1:-1, 2:])] = [*INK, 255]
    return a


# --- the tower's looks ---------------------------------------------------------------------------------------------
# How high the ruin's wall still stands at each of the 15 edges between its 14 pieces, left to right: the near half
# and the far one. art-src/models/growth.ts has the same numbers: the model's top follows them.
RUIN_NEAR = [150, 158, 140, 146, 124, 128, 112, 116, 104, 92, 98, 80, 86, 70, 78]
RUIN_FAR = [150, 172, 166, 182, 170, 176, 152, 160, 138, 144, 120, 126, 104, 96, 78]
FX, FY = 85, 334


def at_profile(heights, x, rx):
    """A profile's height above the column x: its pieces are even steps round the half circle."""
    c = max(-1, min(1, (x - FX) / rx))
    t = (1 - math.acos(c) / math.pi) * (len(heights) - 1)
    i = min(len(heights) - 2, int(t))
    return heights[i] + (heights[i + 1] - heights[i]) * (t - i)


def weather(a, seed, much):
    """Age on stone: cracks, stains running down, and moss about the foot and in the joints."""
    rnd = random.Random(seed)
    h, w = a.shape[:2]
    stone = (a[..., 0].astype(int) > 120) & (a[..., 3] > 0) & (a[..., 0].astype(int) - a[..., 2] < 90)
    a = a.astype(float)
    a[..., :3] = np.where(stone[..., None], a[..., :3] * (1 - 0.12 * much) * np.array([0.98, 0.99, 0.96]), a[..., :3])
    for _ in range(int(10 * much)): # a crack: a dark line that wanders down
        x, y = rnd.randrange(20, w - 20), rnd.randrange(60, h - 90)
        for _ in range(rnd.randrange(12, 34)):
            if 0 <= x < w and y < h and stone[y, x]: a[y, x, :3] = hexa('#4a3830')
            y += 1
            x += rnd.choice([-1, 0, 0, 1])
    greens = ['#3f6b3a', '#5a8a48', '#7fae5c']
    for _ in range(int(34 * much)): # ivy: runs of leaves hanging from a point
        x, y = rnd.randrange(14, w - 14), rnd.randrange(110, h - 40)
        for _ in range(rnd.randrange(6, 20)):
            lx, ly, t = x + rnd.randrange(-3, 4), y, hexa(rnd.choice(greens))
            for dx, dy in ((0, 0), (1, 0), (0, 1), (1, 1)):
                if 0 <= lx + dx < w and ly + dy < h and stone[ly + dy, lx + dx]: a[ly + dy, lx + dx, :3] = t
            y += 2
            x += rnd.choice([-1, 0, 1])
    return a


def tower_looks():
    tower = load('tower')
    h, w = tower.shape[:2]
    inside = masonry(w, h, ['#3a2a28', '#5a453c', '#74594a', '#80644f', '#8d705a'], 21, 11)

    # 0: a ruin. The near wall up to its broken edge, and behind it the far wall seen from inside
    a = weather(tower, 5, 1.0)
    out = np.zeros((h, w, 4))
    for x in range(w):
        for rx, prof, far in ((70, RUIN_FAR, True), (70, RUIN_NEAR, False)):
            if abs(x - FX) > rx: continue
            back = 27 + (1 if far else -1) * 27 * math.sqrt(max(0, 1 - ((x - FX) / 70) ** 2))
            top = round(FY - back - at_profile(prof, x, rx))
            if far: out[max(0, top):FY - 20, x] = np.concatenate([inside[max(0, top):FY - 20, x], np.full((FY - 20 - max(0, top), 1), 255)], axis=1)
            else: out[top:, x] = a[top:, x]
            rim = hexa('#fff6dc') if not far else hexa('#b79c80')
            out[top + 1:top + 4, x] = [*rim, 255]
            out[top:top + 1, x] = [*INK, 255]
    foot = np.zeros((h, w), bool) # the flared foot and the steps reach out past the shaft
    foot[272:, :] = True
    m = foot & (a[..., 3] > 0) & (out[..., 3] == 0)
    out[m] = a[m]
    # a board nailed across the door's top, and one across the window that is left
    save('tower-ruin', out)

    # 1: the wall made good to two floors, under a makeshift cone of boards
    a = weather(tower, 6, 0.55)
    out = np.zeros((h, w, 4))
    for x in range(w):
        if abs(x - FX) > 70: continue
        back = 27 - 27 * math.sqrt(max(0, 1 - ((x - FX) / 70) ** 2))
        top = round(FY - back - 128)
        out[top:, x] = a[top:, x]
    m = foot & (a[..., 3] > 0) & (out[..., 3] == 0)
    out[m] = a[m]
    cone = tower[0:128, 21:149].copy()
    r, g, b = (cone[..., i].astype(int) for i in range(3))
    yy, xx = np.mgrid[0:128, 0:128]
    blue = (yy <= 118 - 24 * (1 - np.sqrt(np.clip(1 - ((xx - 64) / 64) ** 2, 0, 1)))) & (abs(xx - 64) <= 1 + yy * 0.62) & (cone[..., 3] > 0) & ((b > r) | (r + g + b < 90))
    cone = recolour(cone, blue, '#5e4030', '#b58a58', 8, 70, 7)
    cone[..., 3] = np.where(blue, 255, 0)
    cone = np.array(Image.fromarray(cone.astype(np.uint8), 'RGBA').crop((0, 0, 128, 118)).resize((156, 104), 0)).astype(float)
    # boards, not slates: up and down lines, and two of another colour
    for i in range(0, 156, 9):
        for y in range(104):
            x = round(78 + (i - 78) * y / 104)
            if cone[y, min(155, max(0, x)), 3]: cone[y, min(155, max(0, x)), :3] = hexa('#3c2a24')
    y0 = 106
    part, holed = out[y0:y0 + 104, FX - 78:FX + 78], cone[..., 3] > 0
    part[holed] = cone[holed]
    save('tower-mended', out)

    # 2: the full height and its battlements, still open to the sky
    a = weather(tower, 7, 0.2)
    out = a.copy()
    out[:, :, 3] = a[..., 3]
    yy, xx = np.mgrid[0:h, 0:w]
    r, g, b = (tower[..., i].astype(int) for i in range(3))
    cy = FY - 27 - 205
    inner = ((xx - FX) / 74) ** 2 + ((yy - cy) / 27) ** 2 <= 1
    slate = (b > r + 8) | ((yy < 124) & (r + g + b < 95) & inner)
    out[(yy < 130) & (slate | (yy < 47))] = 0
    out[(yy < 82) & (abs(xx - FX) < 50)] = 0 # the roof's own lines, against the sky
    out[(yy < 66) & (abs(xx - FX) < 62) & (r + g + b < 95)] = 0
    boards = np.zeros((h, w, 3))
    boards[:] = hexa('#a87f52')
    boards[xx % 11 == 0] = hexa('#5e4030')
    boards[(yy + (xx // 11) * 7) % 23 == 0] = hexa('#7c5a3c')
    hole = inner & (out[..., 3] == 0)
    out[hole] = np.dstack([boards, np.full((h, w), 255)])[hole]
    # the far side's battlements, which the roof hid, seen from inside
    for x in range(FX - 76, FX + 77):
        back = 27 + 29 * math.sqrt(max(0, 1 - ((x - FX) / 78) ** 2))
        foot_row, merlon = round(FY - back - 205), (x - FX + 200) // 13 % 2 == 0
        top = foot_row - (24 if merlon else 13)
        for y in range(top, foot_row + 1):
            if out[y, x, 3] and not hole[y, x]: continue
            t = hexa('#fff6dc') if y < top + 3 else hexa('#8d6f5a') if merlon and (x - FX + 200) % 13 < 11 else hexa('#6d4c42')
            out[y, x] = [*t, 255]
        out[foot_row, x] = [*INK, 255] if hole[foot_row, x] or out[foot_row, x, 3] else out[foot_row, x]
    save('tower-open', out)


# --- what grows wild on the hill ---------------------------------------------------------------------------------
def outline(a):
    edge = np.pad(a[..., 3] > 0, 1)
    solid = edge[1:-1, 1:-1]
    around = ~solid & (edge[:-2, 1:-1] | edge[2:, 1:-1] | edge[1:-1, :-2] | edge[1:-1, 2:])
    a[around] = [*INK, 255]
    return a


def wild():
    # tall dead grass: long blades bending out from the foot, each a line of its own with gaps between
    for n, seed in ((1, 3), (2, 8)):
        rnd, a = random.Random(seed), np.zeros((40, 48, 4))
        blades = [(-1.05, 20), (-0.8, 28), (-0.5, 33), (-0.22, 36), (0.06, 31), (0.3, 36), (0.58, 32), (0.86, 27), (1.1, 19)]
        for i, (lean, tall) in enumerate(blades):
            tone, tall = hexa(['#a89c58', '#8f8a4a', '#d2c27e', '#b8a862'][(i + seed) % 4]), tall - rnd.randrange(0, 6)
            for k in range(tall):
                px, py = round(23 + lean * 4 + lean * k * (0.35 + 0.65 * k / tall) * 0.62), 37 - k
                wide = 3 if k < tall * 0.45 else 2 if k < tall * 0.8 else 1
                for d in range(wide):
                    if 1 <= px + d < 47: a[py, px + d] = [*(tone * (0.68 + 0.4 * k / tall) * (0.86 if d else 1)), 255]
            if i % 3 == seed % 3: # a dry seed head
                a[max(1, 37 - tall):40 - tall + 2, max(1, px - 1):px + 2] = [*hexa('#c98f4a'), 255]
        save(f'weeds-{n}', outline(a))
    # a heap of fallen tower blocks, half sunk
    rnd, a = random.Random(4), np.zeros((44, 60, 4))
    for x, y, bw, bh in ((8, 26, 18, 13), (30, 28, 21, 12), (20, 15, 19, 14), (41, 19, 13, 12), (2, 33, 11, 8), (46, 34, 11, 7)):
        t = [hexa(c) for c in CREAM]
        a[y:y + bh, x:x + bw] = [*(t[2] * 0.93), 255]
        a[y:y + 4, x:x + bw] = [*t[4], 255]
        a[y + bh - 3:y + bh, x:x + bw] = [*t[1], 255]
        a[y + 4:y + bh, x + bw - 3:x + bw] = [*t[1], 255]
        a[[y, y + bh - 1], x:x + bw] = [*INK, 255]
        a[y:y + bh, [x, x + bw - 1]] = [*INK, 255]
        for _ in range(4):
            mx, my = rnd.randrange(x + 1, x + bw - 3), rnd.randrange(y + 1, y + 6)
            a[my:my + 2, mx:mx + 3] = [*hexa('#5a8a48'), 255]
    save('rubble', a)
    # a stack of cut stone and a few beams, waiting by a building site
    a = np.zeros((40, 58, 4))
    t = [hexa(c) for c in GREY]
    for x, y in ((3, 26), (19, 26), (35, 26), (11, 15), (27, 15), (19, 4)):
        a[y:y + 12, x:x + 17] = [*t[2], 255]
        a[y:y + 4, x:x + 17] = [*t[4], 255]
        a[y + 9:y + 12, x:x + 17] = [*t[1], 255]
        a[[y, y + 4, y + 11], x:x + 17] = [*INK, 255]
        a[y:y + 12, [x, x + 16]] = [*INK, 255]
    save('stone-stack', a)
    # one picket fence panel gone to ruin: half its pickets lost, the rest leaning
    f = load('fence').copy()
    rnd = random.Random(2)
    for x0 in range(8, 52, 6):
        if rnd.random() < 0.5: f[:12, x0:x0 + 6] = 0
    f[:, 24:34] = 0
    f = recolour(f, f[..., 3] > 0, '#54463c', '#a3917a')
    save('fence-broken', f)
    # the lamp, dark
    lamp = load('lamp')
    r, g, b = (lamp[..., i].astype(int) for i in range(3))
    save('lamp-dark', recolour(lamp, (r - b > 60) & (lamp[..., 3] > 0), '#2c2a34', '#565264'))


def travellers():
    # the two newcomers, standing: PixelLab characters as they came (art-src/growth/)
    for name in ('sela', 'orrin'):
        Image.open(ROOT / 'art-src' / 'growth' / f'{name}.png').convert('RGBA').save(PROPS / f'{name}.png')


def stalls():
    # the store's stall as the town finds it, and as it is once the town has grown: PixelLab states of the stall itself, trimmed
    # and filled in as that one is (scripts/buildings.py), so all three have one outline and one model
    for name in ('stall-poor', 'stall-fine'):
        im = Image.open(ROOT / 'art-src' / 'growth' / f'{name}.png').convert('RGBA')
        fill_inside(im.crop(im.getbbox())).save(PROPS / f'{name}.png')


# --- the town's plans ----------------------------------------------------------------------------------------------
# a house drawn in blue on the request board's paper, as the tower's plans are (scripts/raisingart.py)
PLAN = [
    '......b......',
    '.....b.b.....',
    '....b...b....',
    '...b.....b...',
    '..b.......b..',
    '.bbbbbbbbbbb.',
    '..b.......b..',
    '..b.bb.bb.b..',
    '..b.bb.bb.b..',
    '..b....bb.b..',
    '..b....bb.b..',
    '.bbbbbbbbbbb.',
]


def town_plans():
    im = Image.open(PROPS / 'board.png').convert('RGBA')
    for y, row in enumerate(PLAN):
        for x, ch in enumerate(row):
            if ch == 'b': im.putpixel((15 + x, 18 + y), (0x3f, 0x6f, 0xb0, 255))
    im.save(PROPS / 'town-plans.png')


if __name__ == '__main__':
    travellers()
    stone_houses()
    huts()
    newcomers()
    bare_walls()
    tower_looks()
    wild()
    town_plans()
    stalls()
    print('wrote the growing town, tower and hill to assets/props/')
