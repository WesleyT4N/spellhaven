#!/usr/bin/env python3
"""Builds the wood cutting art: each tree's cut trunk and stump, and the Wood icon.

usage: npm run treeart        (Python with Pillow)

For each tree this draws the cuts a wind spell has made into the trunk of its prop, a square still each
(assets/props/trees/<id>-cut1.png and <id>-cut2.png, layout in <id>.json), which the game lays on the tree's model. The
game shakes and fells the model itself.

The stumps: the oak's is cut out of the last frame of a PixelLab animation of it falling, kept in art-src/trees/ as
PixelLab's inspect view returned it (a grid of frames, each under an 18-pixel label, on a flat dark background).
PixelLab's pine fell without leaving one, so the pine's is made here from the foot of its trunk.

The icon is drawn here pixel by pixel. The chips and leaves a cut throws are toon particles: src/features/timber/look/look.ts.
"""
import json
import math
import random
from pathlib import Path
from PIL import Image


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
    # id: the prop's still, its foot there, the cell of the sheet and the foot in it, how high the cuts are, the inside
    # of the wood (dark, pale), and the stump: how many rows of the trunk it is made of, or the frame size of the fall it is cut from and the foot there
    'oak': dict(still='tree.png', foot=(32, 74), cell=(128, 96), cfoot=(36, 90), up=17, wood=('dd9a55', 'f3cfa0'), fall=(128, 96), ffoot=(36, 90)),
    'pine': dict(still='pine.png', foot=(32, 90), cell=(160, 112), cfoot=(36, 106), up=6, wood=('dd9a55', 'f3cfa0'), stump=9),
}


def build_tree(tid: str, t: dict) -> None:
    still = Image.open(ASSETS / 'props' / t['still']).convert('RGBA')
    cell, cfoot = t['cell'], t['cfoot']
    if 'stump' in t:
        stump_img = place(pine_stump(still, t['foot'], t['stump']), cell, cfoot, t['foot'])
    else:
        # the stump is what stands at the foot in the last frame: everything west of the first clear column east of the foot
        last = place(frames(f'{tid}-fall.png', *t['fall'])[12], cell, cfoot, t['ffoot'])
        px = last.load()
        x = cfoot[0]
        while any(px[x, y][3] for y in range(cell[1] - 40, cell[1])): x += 1
        stump_img = Image.new('RGBA', cell, (0, 0, 0, 0))
        stump_img.alpha_composite(last.crop((0, 0, x, cell[1])))
    size = max(cell)
    square = lambda f: place(f, (size, size), (cfoot[0], size - (cell[1] - cfoot[1])), cfoot)
    foot = {'x': cfoot[0], 'y': size - (cell[1] - cfoot[1])}

    def cut(n: int) -> str:
        path = f'props/trees/{tid}-cut{n}.png'
        square(place(notch(still, t['foot'], t['up'], n, t['wood']), cell, cfoot, t['foot'])).save(ASSETS / path)
        return path

    # the stump, trimmed, with a clear pixel all round for the ink
    box = stump_img.getbbox()
    box = (box[0] - 1, box[1] - 1, box[2] + 1, box[3] + 1)
    stump_img.crop(box).save(OUT / f'{tid}-stump.png')
    data = {
        'note': f"The {tid} as a wind spell cuts it down (src/features/timber/): its trunk with the cuts in it, laid on its model, and its stump. Laid out like a character sheet so the asset lab shows it: one square cell each. The foot is where the trunk meets the ground. Whole, the tree is the prop's own picture (props/{t['still']}). Built by scripts/treeart.py.",
        'cell': size, 'foot': foot, 'rows': ['east'],
        'cut1': {'sheet': cut(1), 'frames': 1, 'fps': 1, 'note': 'standing with one cut in the trunk'},
        'cut2': {'sheet': cut(2), 'frames': 1, 'fps': 1, 'note': 'standing with two cuts'},
        'stump': {'file': f'props/trees/{tid}-stump.png', 'w': box[2] - box[0], 'h': box[3] - box[1], 'foot': {'x': cfoot[0] - box[0], 'y': cfoot[1] - box[1]}},
    }
    (OUT / f'{tid}.json').write_text(json.dumps(data, indent=1) + '\n')


WOOD = ['#6a3d1f', '#dd9a55', '#f3cfa0']
LEAF = ['#2f8a4a', '#6fc45a', '#c6ea7a']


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
    print('wrote the cut trunks, stumps and layouts and icon_wood')


if __name__ == '__main__':
    main()
