"""Draws the garden's art: the soil of a plot, dry and watered, as a sheet of joining cells (Tobin's plots in town
use it too), each crop's freshly sown mound, and the two seed icons. Copies the young redcaps and Tobin's turnips (PixelLab images kept in
art-src/garden/) into place. Run: npm run gardenart (Python with Pillow).

The game inks the sown mounds' outline; the soil draws its own."""
import json, os, random
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
ASSETS = os.path.join(ROOT, 'assets')
rgb = lambda h: (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

# The soil is a sheet of 16 cells, 32 by 32 each, one for every way a plot can have neighbours: cell
# N*1 + E*2 + S*4 + W*8, where a letter is 1 when the tile on that side is a plot too. Toward a neighbour the soil
# runs to the tile's edge, so plots side by side make one bed; an open side has a ragged, crumbly edge with a dark
# lip. The furrows and their wobble repeat every 32 pixels, so they run on unbroken from one plot into the next.
# The game does not ink this sheet (assets/ink.json skips it): its own lip is the outline, only on open sides.
N, E, S, W = 1, 2, 4, 8
T = 32

def _noise(seed, i):
    """A whole number 0..99 for a side and a position along it: the same every run."""
    return random.Random(seed * 7919 + i * 104729).randrange(100)

def _inset(side, t):
    """How far an open side's edge sits in from the tile's edge at position t along it: 2 to 5 pixels, swelling
    slowly (a value every 8 pixels, blended between) with a pixel of grain on top."""
    k, f = divmod(t, 8)
    a, b = _noise(side + 11, k), _noise(side + 11, k + 1)
    swell = (a * (8 - f) + b * f) / 8 / 100 * 2.6
    return 2 + int(swell + (0.6 if _noise(side + 23, t) > 70 else 0))

def soil_cell(mask):
    """Which pixels of a cell are soil, for one set of neighbours."""
    inside = [[True] * T for _ in range(T)]
    for y in range(T):
        for x in range(T):
            if not mask & N and y < _inset(N, x): inside[y][x] = False
            if not mask & S and T - 1 - y < _inset(S, x): inside[y][x] = False
            if not mask & W and x < _inset(W, y): inside[y][x] = False
            if not mask & E and T - 1 - x < _inset(E, y): inside[y][x] = False
            # where two open sides meet, the corner is rounded off
            for (vs, hs, cy, cx) in ((N, W, 0, 0), (N, E, 0, T - 1), (S, W, T - 1, 0), (S, E, T - 1, T - 1)):
                if not mask & vs and not mask & hs:
                    oy, ox = abs(y - cy), abs(x - cx)
                    if oy < 9 and ox < 9 and (9 - oy) ** 2 + (9 - ox) ** 2 > 7 ** 2: inside[y][x] = False
    return inside

def soil(colours, seed, drops=False):
    """The whole sheet. colours: deep (the lip), dark, mid, base, light. Tilled ground is drawn as low ridges in
    rows, lit from the north, broken up by lumps two pixels across, so it reads as turned earth, not planks."""
    import math
    deep, dark, mid, base, light = (rgb(c) for c in colours)
    sheet = Image.new('RGBA', (T * 16, T), (0, 0, 0, 0))
    for mask in range(16):
        inside = soil_cell(mask)
        rnd = random.Random(seed * 31 + mask)
        ox = mask * T
        for y in range(T):
            for x in range(T):
                if not inside[y][x]: continue
                # the ridges waver across the tile; the lumps are the same in every cell, so beds join without a seam
                wob = 1.1 * math.sin(2 * math.pi * x / T + (y // 8) * 1.7)
                slope = -math.sin(2 * math.pi * (y - wob) / 8)  # +1 on a ridge's north face, -1 in its lee
                lump = _noise(seed + 5, (x // 2) * 64 + (y // 2)) / 50 - 1
                grain = _noise(seed + 9, x * 64 + y) / 100 - 0.5
                v = 0.55 * slope + 0.4 * lump + 0.3 * grain
                c = dark if v < -0.55 else mid if v < -0.12 else base if v < 0.45 else light
                # a lip where the soil meets the ground: dark on every open edge
                if any(0 <= y + dy < T and 0 <= x + dx < T and not inside[y + dy][x + dx] for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1))):
                    c = deep
                sheet.putpixel((ox + x, y), c)
        # crumbs kicked out past an open edge
        for _ in range(8):
            x, y = rnd.randrange(1, T - 1), rnd.randrange(1, T - 1)
            if inside[y][x]: continue
            if any(0 <= y + dy < T and 0 <= x + dx < T and inside[y + dy][x + dx] for dy in (-2, 0, 2) for dx in (-2, 0, 2)):
                sheet.putpixel((ox + x, y), mid)
        if drops:
            for _ in range(9):
                x, y = rnd.randrange(3, T - 3), rnd.randrange(3, T - 3)
                if inside[y][x] and sheet.getpixel((ox + x, y))[:3] != deep[:3]: sheet.putpixel((ox + x, y), rgb('5ab6e8'))
    return sheet

def from_text(colors, rows, size=None, at=(0, 0)):
    w, h = size or (len(rows[0]), len(rows))
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.': im.putpixel((at[0] + x, at[1] + y), rgb(colors[ch]))
    return im

props = os.path.join(ASSETS, 'props')
soil(('4e2f1c', '6f4526', '8a5832', 'a06a3c', 'bf8a57'), 12).save(os.path.join(props, 'plot-soil.png'))
soil(('26160d', '3a2215', '4b2e1d', '5e3a24', '774c31'), 12, drops=True).save(os.path.join(props, 'plot-soil-wet.png'))

# a seed just sown, the first picture of its crop: a wide mound of turned earth (base at y 27, filling most of the
# plot's width), each crop its own. Herb seeds: pale seeds pressed in and a two-leaf sprout. Redcap spores: red
# flecks on the soil and fine white threads creeping out of it.
def mound(colours, marks):
    """A 32px picture: an earth mound 24 wide and 9 high, lit from the top left, with marks {(x, y): colour}."""
    dark, rim, mid, base, light = (rgb(c) for c in colours)
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    cx, top, foot, half = 15.5, 18, 27, 12.0
    for y in range(top, foot + 1):
        t = (y - top + 0.5) / (foot - top + 1)              # 0 at the crown, 1 at the foot
        w = half * (0.45 + 0.55 * min(1.0, t * 1.6)) ** 0.8
        for x in range(32):
            d = (x + 0.5 - cx) / w
            if abs(d) > 1: continue
            if y == foot or abs(d) > 0.93: c = dark
            elif y == foot - 1 or (t > 0.7 and abs(d) > 0.75): c = rim
            elif d < -0.1 and t < 0.45: c = light
            elif d > 0.45 or t > 0.65: c = mid
            else: c = base
            if c in (base, mid) and _noise(31, x * 64 + y) > 0.72: c = light if c == base else base
            im.putpixel((x, y), c)
    for (x, y), c in marks.items(): im.putpixel((x, y), rgb(c))
    return im

SEED, SEED_SHADE, LEAF, LEAF_DARK = 'f3cfa0', 'c99a68', '6fc45a', '3f8a3a'
herb_marks = {}
for x, y in [(7, 22), (11, 20), (20, 21), (24, 23), (13, 25), (18, 24), (9, 25), (22, 25)]:
    herb_marks[(x, y)] = SEED; herb_marks[(x + 1, y)] = SEED_SHADE
# the sprout: a stem out of the crown with a leaf to each side
for y in range(14, 19): herb_marks[(15, y)] = LEAF_DARK
for x, y in [(12, 14), (13, 13), (13, 14), (14, 14), (14, 15), (17, 12), (18, 12), (16, 13), (17, 13), (16, 14)]:
    herb_marks[(x, y)] = LEAF
for x, y in [(12, 15), (13, 15), (18, 13), (17, 14)]: herb_marks[(x, y)] = LEAF_DARK
mound(('3a2214', '4a2c1a', '6a4430', '7a4e30', '946240'), herb_marks).save(os.path.join(ASSETS, 'plants', 'herb-sown.png'))

RED, RED_DARK, THREAD = 'c8352f', '8a2420', 'efe6d8'
shroom_marks = {}
for x, y in [(8, 22), (12, 19), (19, 20), (23, 22), (15, 23), (10, 25), (20, 25), (17, 18)]:
    shroom_marks[(x, y)] = RED; shroom_marks[(x, y + 1)] = RED_DARK
# white threads creeping up out of the mound and out along the ground at its sides
for x, y in [(11, 17), (10, 16), (10, 15), (9, 14), (15, 17), (15, 16), (16, 15), (16, 14), (20, 18), (21, 17),
             (21, 16), (22, 15), (3, 26), (2, 25), (1, 25), (28, 26), (29, 25), (30, 25), (4, 27), (27, 27)]:
    shroom_marks[(x, y)] = THREAD
mound(('3a2214', '4a2c1a', '5e3a26', '6a4430', '84583a'), shroom_marks).save(os.path.join(ASSETS, 'plants', 'shroom-sown.png'))
Image.open(os.path.join(ROOT, 'art-src', 'garden', 'shroom-young.png')).convert('RGBA').save(os.path.join(ASSETS, 'plants', 'shroom-young.png'))
# the turnips on Tobin's plots in town, a PixelLab image too
Image.open(os.path.join(ROOT, 'art-src', 'garden', 'turnips.png')).convert('RGBA').save(os.path.join(ASSETS, 'plants', 'turnips.png'))

# the seed icons, in the UI kit's style (black outline, flat colours)
INK, CREAM = '000000', 'fff6e6'
ICONS = {
    'icon_seed_herb': ({'a': INK, 'b': 'f3cfa0', 'c': 'dd9a55', 'g': '4a9a4a', 'h': '2f6a3a'}, [
        '...aaaaa...',
        '..abbbbba..',
        '...acaca...',
        '..abbbbba..',
        '.abbbgbbba.',
        'abbbghgbbba',
        'abbgghggbba',
        'abbbbhbbbca',
        'abbbbhbbbca',
        '.abbbbbcca.',
        '..aaaaaaa..',
    ]),
    'icon_seed_shroom': ({'a': INK, 'b': 'f3cfa0', 'c': 'dd9a55', 'r': 'c8352f', 'w': CREAM}, [
        '...aaaaa...',
        '..abbbbba..',
        '...acaca...',
        '..abbbbba..',
        '.abbrrrbba.',
        'abbrrwrrbba',
        'abbrrrrrbba',
        'abbbbwbbbca',
        'abbbbwbbbca',
        '.abbbbbcca.',
        '..aaaaaaa..',
    ]),
}
kit_path = os.path.join(ASSETS, 'ui', 'kit.json')
kit = json.load(open(kit_path))
for name, (colors, rows) in ICONS.items():
    assert all(len(r) == len(rows[0]) for r in rows), name
    from_text(colors, rows).save(os.path.join(ASSETS, 'ui', 'kit', name + '.png'))
    kit['sprites'][name] = {'w': len(rows[0]), 'h': len(rows)}
json.dump(kit, open(kit_path, 'w'), indent=1)
print('garden art written')
