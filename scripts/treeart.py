#!/usr/bin/env python3
"""Builds the wood cutting art: each tree's animated sheet and stump, the wood chips and leaf burst effects, and
the Wood icon.

usage: npm run treeart        (Python with Pillow)

The trees' shake and fall are PixelLab animations of the tree and pine props, kept in art-src/trees/ as PixelLab's
inspect view returned them (a grid of frames, each under an 18-pixel label, on a flat dark background). This cuts
the frames out, clears the background, draws the cuts a wind spell has made into the trunk, and lays them out in
strips of square cells per tree (assets/props/trees/<id>-<clip>.png, layout in <id>.json):

  cut1, cut2      a still each: the tree with one cut in its trunk, and with two
  shake1, shake2  the shake as the first and the second cut land, 6 frames each
  fall            12 frames: it tips to the east and crashes, leaving its stump

The stump is cut out of the last frame of the fall. PixelLab's pine fell without leaving one, so the pine's stump
is made here from the foot of its trunk and set under the frames where it has fallen (which are moved east to lie
beside it). The game inks the outlines (assets/ink.json), and mirrors the sheet for a tree that falls west.

The chips, the leaves and the icon are drawn here the way scripts/hitfx.py draws its sheets. Stand-ins until they
are made in PixelLab's effects workbench.
"""
import json
import math
import random
from pathlib import Path
from PIL import Image

from hitfx import Frame, entry

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'trees'
ASSETS = ROOT / 'assets'
OUT = ASSETS / 'props' / 'trees'
BG = (31, 37, 44, 255)
LABEL = 18
rgb = lambda h: (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def frames(name: str, w: int, h: int) -> list:
    """The frames of a PixelLab inspect view, background cleared. Empty cells at the end of the grid are dropped."""
    im = Image.open(SRC / name).convert('RGBA')
    out = []
    for r in range(im.height // (h + LABEL)):
        for c in range(im.width // w):
            f = im.crop((c * w, r * (h + LABEL) + LABEL, c * w + w, r * (h + LABEL) + LABEL + h))
            px, solid = f.load(), 0
            for y in range(h):
                for x in range(w):
                    if px[x, y] == BG: px[x, y] = (0, 0, 0, 0)
                    else: solid += 1
            if solid: out.append(f)
    return out


def trunk(im: Image.Image, x: int, y: int):
    """The run of solid pixels on row y nearest column x: the trunk at that height, as (left, right)."""
    px = im.load()
    best = None
    for start in sorted(range(im.width), key=lambda c: abs(c - x)):
        if px[start, y][3]:
            best = start
            break
    if best is None: return None
    l = r = best
    while l > 0 and px[l - 1, y][3]: l -= 1
    while r < im.width - 1 and px[r + 1, y][3]: r += 1
    return l, r


def notch(im: Image.Image, foot: tuple, up: int, cuts: int, wood: tuple) -> Image.Image:
    """Draw the cuts into the trunk `up` pixels above the foot: one wedge on the west side, then a deeper one and a nick on the east."""
    im = im.copy()
    px = im.load()
    depth, half = (3, 1) if cuts == 1 else (5, 2)
    for dy in range(-half, half + 1):
        y = foot[1] - up + dy
        run = trunk(im, foot[0], y)
        if not run or run[1] - run[0] > 16: continue  # not the trunk (the crown has swung over this row)
        l, r = run
        d = max(1, depth - abs(dy) * (1 if cuts == 1 else 1))
        for i in range(d):
            x = l + i
            if x < r: px[x, y] = (0, 0, 0, 0) if i < d - 2 else rgb(wood[1] if dy <= 0 else wood[0])
        if cuts == 2 and abs(dy) <= 1:
            for i in range(2 - abs(dy)):
                if r - i > l + d: px[r - i, y] = (0, 0, 0, 0) if i == 0 and dy == 0 else rgb(wood[0])
    return im


def place(f: Image.Image, cell: tuple, foot: tuple, at: tuple) -> Image.Image:
    """A frame on a clear cell, with the point `at` of the frame on the cell's `foot`."""
    c = Image.new('RGBA', cell, (0, 0, 0, 0))
    c.alpha_composite(f, (foot[0] - at[0], foot[1] - at[1]))
    return c


def pine_stump(still: Image.Image, foot: tuple, tall: int) -> Image.Image:
    """A stump from the foot of the pine's trunk: its lowest rows, under a pale cut top."""
    w, h = still.size
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    src, dst = still.load(), out.load()
    top = foot[1] - tall
    for y in range(top, h):
        run = trunk(still, foot[0], y)
        if not run or run[1] - run[0] > 20: continue
        for x in range(run[0], run[1] + 1): dst[x, y] = src[x, y]
    run = trunk(out, foot[0], top)
    for x in range(run[0], run[1] + 1):
        dst[x, top] = rgb('f3cfa0')
        dst[x, top + 1] = rgb('dd9a55') if (x - run[0]) % 3 else rgb('a8642f')
    return out


TREES = {
    # id: the prop's still, its foot there, the cell of the sheet and the foot in it, the fall view's frame size and
    # foot, how high the cuts are, the inside of the wood (dark, pale), and how far east the fallen frames move
    'oak': dict(still='tree.png', foot=(32, 74), cell=(128, 96), cfoot=(36, 90), fall=(128, 96), ffoot=(36, 90), up=17, wood=('dd9a55', 'f3cfa0'), stump=None, shift=0, down=99),
    'pine': dict(still='pine.png', foot=(32, 90), cell=(160, 112), cfoot=(36, 106), fall=(144, 112), ffoot=(36, 106), up=6, wood=('dd9a55', 'f3cfa0'), stump=9, shift=14, down=6),
}
COLUMNS = 12


def build_tree(tid: str, t: dict) -> None:
    still = Image.open(ASSETS / 'props' / t['still']).convert('RGBA')
    shake = frames(f'{tid}-shake.png', *still.size)[1:7]   # frame 0 is the still itself
    fall = frames(f'{tid}-fall.png', *t['fall'])[1:13]
    assert len(shake) == 6 and len(fall) == 12, (tid, len(shake), len(fall))
    cell, cfoot = t['cell'], t['cfoot']
    rows = [
        [place(notch(still, t['foot'], t['up'], n, t['wood']), cell, cfoot, t['foot']) for n in (1, 2)],
        [place(notch(f, t['foot'], t['up'], 1, t['wood']), cell, cfoot, t['foot']) for f in shake],
        [place(notch(f, t['foot'], t['up'], 2, t['wood']), cell, cfoot, t['foot']) for f in shake],
    ]
    if t['stump']:
        stump_cell = place(pine_stump(still, t['foot'], t['stump']), cell, cfoot, t['foot'])
        out = []
        for i, f in enumerate(fall):
            c = place(f, cell, cfoot, t['ffoot'])
            if i >= t['down']:  # it is down: the stump stands, and the tree lies just east of it
                moved = Image.new('RGBA', cell, (0, 0, 0, 0))
                moved.alpha_composite(c, (t['shift'], 0))
                c = stump_cell.copy()
                c.alpha_composite(moved)
            out.append(c)
        fall = out
        stump_img = stump_cell
    else:
        fall = [place(f, cell, cfoot, t['ffoot']) for f in fall]
        # the stump is what stands at the foot in the last frame: everything west of the first clear column east of the foot
        last = fall[-1]
        px = last.load()
        x = cfoot[0]
        while any(px[x, y][3] for y in range(cell[1] - 40, cell[1])): x += 1
        stump_img = Image.new('RGBA', cell, (0, 0, 0, 0))
        stump_img.alpha_composite(last.crop((0, 0, x, cell[1])))
    rows.append(fall)
    size = max(cell)
    square = lambda f: place(f, (size, size), (cfoot[0], size - (cell[1] - cfoot[1])), cfoot)
    foot = {'x': cfoot[0], 'y': size - (cell[1] - cfoot[1])}

    def strip(name: str, fs: list) -> str:
        im = Image.new('RGBA', (size * len(fs), size), (0, 0, 0, 0))
        for i, f in enumerate(fs): im.alpha_composite(square(f), (i * size, 0))
        im.save(OUT / f'{tid}-{name}.png')
        return f'props/trees/{tid}-{name}.png'

    # the stump, trimmed, with a clear pixel all round for the ink
    box = stump_img.getbbox()
    box = (box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1)
    stump_img.crop(box).save(OUT / f'{tid}-stump.png')
    data = {
        'note': f"The {tid} as a wind spell cuts it down (src/game/data/trees.ts, drawn by src/scenes/timberView.ts). Laid out like a character sheet so the asset lab plays it: square cells, one row, facing a tree that falls east; the game mirrors it for one that falls west. The foot is where the trunk meets the ground. Whole, the tree is the prop's own picture (props/{t['still']}). Built by scripts/treeart.py from PixelLab animations.",
        'cell': size, 'foot': foot, 'rows': ['east'],
        'cut1': {'sheet': strip('cut1', rows[0][:1]), 'frames': 1, 'fps': 1, 'note': 'standing with one cut in the trunk'},
        'cut2': {'sheet': strip('cut2', rows[0][1:]), 'frames': 1, 'fps': 1, 'note': 'standing with two cuts'},
        'shake1': {'sheet': strip('shake1', rows[1]), 'frames': 6, 'fps': 12, 'note': 'played once as the first cut lands'},
        'shake2': {'sheet': strip('shake2', rows[2]), 'frames': 6, 'fps': 12, 'note': 'played once as the second cut lands'},
        'fall': {'sheet': strip('fall', rows[3]), 'frames': 12, 'fps': 12, 'note': 'played once as it comes down; the last frame blinks out and leaves the stump'},
        'stump': {'file': f'props/trees/{tid}-stump.png', 'w': box[2] - box[0], 'h': box[3] - box[1], 'foot': {'x': cfoot[0] - box[0], 'y': cfoot[1] - box[1]}},
    }
    (OUT / f'{tid}.json').write_text(json.dumps(data, indent=1) + '\n')


WOOD = ['#6a3d1f', '#dd9a55', '#f3cfa0']
LEAF = ['#2f8a4a', '#6fc45a', '#c6ea7a']


def chips() -> list:
    """Wood chips where a cut lands, 48x48, seven frames. Frame 0 is the hit frame: a bright slash across the trunk. Then chips fly east and fall."""
    rng = random.Random(41)
    bits = [(rng.uniform(-1.1, 0.5), rng.uniform(1.6, 3.4), rng.choice([1, 2, 2, 3])) for _ in range(9)]
    out = []
    for t in range(7):
        f = Frame(48, 48)
        if t == 0:
            f.line(12, 30, 36, 18, 2, 5)
            f.line(13, 29, 35, 19, 3, 2)
            f.disc(24, 24, 4, 3)
        else:
            if t == 1:
                f.line(16, 28, 32, 20, 3, 1)
            for a, v, c in bits:
                x = 24 + math.cos(a) * v * t * 2.0
                y = 24 + math.sin(a) * v * t * 2.0 + 0.55 * t * t
                if t >= 5 and c == 1: continue
                f.d.rectangle((round(x), round(y), round(x) + (1 if t < 4 else 0), round(y) + (1 if c > 1 and t < 6 else 0)), fill=c)
        out.append(f.render(WOOD))
    return out


def leaves() -> list:
    """Leaves shaken out of a crown, 64x64, ten frames: they burst out and drift down, rocking as they go."""
    rng = random.Random(77)
    bits = [(rng.uniform(0, math.tau), rng.uniform(1.2, 3.0), rng.uniform(0, math.tau), rng.choice([1, 2, 2, 3])) for _ in range(14)]
    out = []
    for t in range(10):
        f = Frame(64, 64)
        for a, v, ph, c in bits:
            k = 1 - math.exp(-t / 2.2)          # fast out, then hanging in the air
            x = 32 + math.cos(a) * v * 9 * k + math.sin(ph + t * 0.9) * 1.5
            y = 26 + math.sin(a) * v * 6 * k + 0.32 * t * t
            if t >= 7 and c == 1: continue
            if t >= 9 and c == 2: continue
            flat = (math.floor(t + ph) % 2) == 0
            f.d.rectangle((round(x), round(y), round(x) + (2 if flat else 1), round(y) + (0 if flat else 1)), fill=c)
        out.append(f.render(LEAF))
    return out


ICON = ({'k': '000000', 'b': 'a8642f', 'd': '6a3d1f', 't': 'dd9a55', 'w': 'f3cfa0'}, [
    '      kkkkkkk   ',
    '    kkbbbbbbbkk ',
    '   kbbtbbbbtbkwk',
    '  kdbbbbtbbbbkwtk',
    '  kddbbbbbbbbktwk',
    ' kkkkkkkkbbdkwk ',
    'kbbbbbbbbkkkkk  ',
    'kbtbbbtbbkwk    ',
    'kbbbtbbbbkwtk   ',
    'kdbbbbbbdktwk   ',
    ' kkkkkkkkkwk    ',
    '         kk     ',
])


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    for tid, t in TREES.items(): build_tree(tid, t)

    made = {
        'wood-chips': entry('wood-chips.png', chips(), 7, 18, False, [24, 24], 'front', 'Chips where a wind spell cuts into a tree. Anchor = the cut in the trunk. Frame 0 is the hit frame. Faces a cut made from the west. Drawn by scripts/treeart.py.'),
        'leaf-burst': entry('leaf-burst.png', leaves(), 5, 12, False, [32, 26], 'front', 'Leaves shaken out of a tree that was cut or has come down. Anchor = the middle of the crown. Drawn by scripts/treeart.py.'),
    }
    path = ASSETS / 'fx' / 'effects.json'
    data = json.loads(path.read_text())
    data['effects'].update(made)
    path.write_text(json.dumps(data, indent=1) + '\n')

    colors, rows = ICON
    w = max(len(r) for r in rows)
    im = Image.new('RGBA', (w, len(rows)), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != ' ': im.putpixel((x, y), rgb(colors[ch]))
    im.save(ASSETS / 'ui' / 'kit' / 'icon_wood.png')
    kit_path = ASSETS / 'ui' / 'kit.json'
    kit = json.loads(kit_path.read_text())
    kit['sprites']['icon_wood'] = {'w': w, 'h': len(rows)}
    kit_path.write_text(json.dumps(kit, indent=1))
    print('wrote the tree strips, stumps and layouts, two effect sheets and icon_wood')


if __name__ == '__main__':
    main()
