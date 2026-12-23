#!/usr/bin/env python3
"""Builds the mine's art (npm run mineart).

The pictures in art-src/mine/ are PixelLab images (ids in docs/ASSETS.md). This script cuts them into what the
game reads:

  assets/props/mine-stone.png, mine-ore.png, mine-crystal.png, mine-deepstone.png   the four rocks to break, trimmed (the stone's
                                                                sandy footing taken off)
  assets/props/mine-stone-cracked.png, ...                      each rock split by a crack, its look once it has
                                                                taken half the hits it can take (drawn here)
  assets/props/mine-hole.png        the way down, a round hole in the floor (PixelLab drew it square: cut round here)
  assets/props/mine-ladder.png      the ladder back up, in the room each floor starts in
  assets/props/mine-lift.png        the lift on the mountain, down to the deepest fifth floor reached
  assets/props/mine-mouth.png       the mine's mouth on the mountain
  assets/props/mountain.png         the rock the mountain's model wears: the cliff's face above, its ledges below, each laid as tiles
  assets/monsters/rubble-mite/, drip-slime/   the two monsters of the upper floors: one strip per action and a
                                    layout like the other monsters', cut from PixelLab animations (56px cells, one
                                    action per row, each row starting with the still frame, on a flat background)
  assets/monsters/rubble-mite.png, drip-slime.png   their stills (48px)
  assets/ui/kit/icon_stone.png, icon_crystal.png, icon_deepstone.png    the new items' icons, drawn here in the kit's style

Needs Pillow. Running it again gives the same files.
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'mine'
OUT = ROOT / 'assets'
BG = (31, 37, 44)  # the flat background PixelLab's sheet views come on
CELL = 56


def rgb(h: str) -> tuple[int, int, int, int]:
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def keyed(im: Image.Image) -> Image.Image:
    out = im.convert('RGBA')
    out.putdata([(0, 0, 0, 0) if p[:3] == BG else p for p in out.get_flattened_data()])
    return out


def trimmed(im: Image.Image, pad: int = 1) -> Image.Image:
    """Cut to its pixels with `pad` clear pixels round it, so the ink pass has room for its outline."""
    box = im.getbbox()
    assert box, 'an empty picture'
    part = im.crop(box)
    out = Image.new('RGBA', (part.width + 2 * pad, part.height + 2 * pad), (0, 0, 0, 0))
    out.paste(part, (pad, pad))
    return out


made: list[tuple[str, tuple[int, int]]] = []


def save(im: Image.Image, path: str) -> None:
    im.save(OUT / path)
    made.append((path, im.size))


# --- the rocks ---------------------------------------------------------------------------------------------------
def no_sand(im: Image.Image) -> Image.Image:
    """The stone came sitting on a patch of sand: every warm (sandy) pixel goes."""
    out = im.convert('RGBA')
    out.putdata([(0, 0, 0, 0) if p[3] and p[0] - p[2] > 18 else p for p in out.get_flattened_data()])
    return out


# a crack down each rock, from near its top to near its foot, as offsets from the middle of its picture
CRACK = [(0, -9), (1, -8), (1, -7), (0, -6), (-1, -5), (-1, -4), (0, -3), (1, -2), (2, -1), (2, 0), (1, 1), (0, 2), (0, 3), (-1, 4), (3, 0), (4, 1), (-2, -4), (-3, -3)]


def cracked(im: Image.Image, dark: tuple[int, int, int, int], light: tuple[int, int, int, int]) -> Image.Image:
    out = im.copy()
    px = out.load()
    box = im.getbbox()
    assert box
    cx, cy = (box[0] + box[2]) // 2, (box[1] + box[3]) // 2 + 2
    for dx, dy in CRACK:
        x, y = cx + dx, cy + dy
        if px[x, y][3]:
            px[x, y] = dark
            if px[x + 1, y][3] and (dx + 1, dy) not in CRACK:
                px[x + 1, y] = light  # a lit lip on the crack's right side
    return out


INK = rgb('2a2230')
rocks = {
    'stone': trimmed(no_sand(Image.open(SRC / 'stone.png'))),
    'ore': trimmed(Image.open(SRC / 'ore.png').convert('RGBA')),
    'crystal': trimmed(Image.open(SRC / 'crystal.png').convert('RGBA')),
}
# deepstone is the ore's rock in near black, its veins a dull violet that glows
def deep(p: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    r, g, b, a = p
    if not a:
        return p
    if b > r + 40:
        return (round(120 + r * 0.45), round(60 + g * 0.3), round(150 + b * 0.35), a)
    k = (r + g + b) / 3 / 255
    return (round(18 + 96 * k), round(14 + 78 * k), round(30 + 120 * k), a)


dark = rocks['ore'].copy()
dark.putdata([deep(p) for p in dark.get_flattened_data()])
rocks['deepstone'] = dark
for name, im in rocks.items():
    save(im, f'props/mine-{name}.png')
    save(cracked(im, INK, rgb('b3a9b2')), f'props/mine-{name}-cracked.png')

# the hole: PixelLab drew it on a square of stone; only the round of its rim is kept
hole = Image.open(SRC / 'hole.png').convert('RGBA')
hx, hy = (hole.width - 1) / 2, (hole.height - 1) / 2
hpx = hole.load()
for y in range(hole.height):
    for x in range(hole.width):
        if ((x - hx) / (hole.width / 2 - 0.5)) ** 2 + ((y - hy) / (hole.height / 2 - 0.5)) ** 2 > 1:
            hpx[x, y] = (0, 0, 0, 0)
save(trimmed(hole, 0), 'props/mine-hole.png')
for name in ('ladder', 'lift', 'mouth'):
    save(trimmed(Image.open(SRC / f'{name}.png').convert('RGBA')), f'props/mine-{name}.png')


# --- the mountain's rock -------------------------------------------------------------------------------------------
def seam(a: Image.Image, b: Image.Image) -> list[int]:
    """Where to cut from `a` over to `b`, two pictures of the same strip: for each row the column where they are most alike, never more than one along from the row above."""
    w, h = a.size
    pa, pb = a.load(), b.load()
    cost = [[sum((pa[x, y][k] - pb[x, y][k]) ** 2 for k in range(3)) for x in range(w)] for y in range(h)]
    for y in range(1, h):
        for x in range(w):
            cost[y][x] += min(cost[y - 1][max(0, x - 1):x + 2])
    x = min(range(w), key=lambda i: cost[h - 1][i])
    cuts = [x]
    for y in range(h - 2, -1, -1):
        x = min(range(max(0, x - 1), min(w, x + 2)), key=lambda i: cost[y][i])
        cuts.append(x)
    return cuts[::-1]


def looped(im: Image.Image, lap: int) -> Image.Image:
    """The picture made to repeat from side to side: its last `lap` columns laid over its first ones, cut along the line where the two are most alike."""
    w = im.width - lap
    out = im.crop((0, 0, w, im.height))
    end = im.crop((w, 0, im.width, im.height))
    for y, cut in enumerate(seam(end, im.crop((0, 0, lap, im.height)))):
        if cut:
            out.paste(end.crop((0, y, cut, y + 1)), (0, y))
    return out


def looped_both(im: Image.Image, lap: int) -> Image.Image:
    side = looped(im, lap)
    return looped(side.transpose(Image.Transpose.TRANSPOSE), lap).transpose(Image.Transpose.TRANSPOSE)


# PixelLab's slate is a night blue: lifted and greyed to sit with the stone of the shelf
ROCK = {'23263a': '2b2d3c', '33384e': '464a5c', '454b63': '5e6375', '575e78': '7a7f8f', '6b7289': '9296a2', '81889c': 'adb0b8', '9aa0b0': 'c6c8cc'}
CLIFF_LAP = 24  # so a tile of the cliff is 104 by 72 (art-src/models/mountain.ts)


def lifted(im: Image.Image) -> Image.Image:
    to = {rgb(a): rgb(b) for a, b in ROCK.items()}
    out = im.convert('RGBA')
    out.putdata([to.get(p, p) for p in out.get_flattened_data()])
    return out


cliff = looped_both(lifted(Image.open(SRC / 'cliff.png')), CLIFF_LAP)
ledge = Image.open(SRC / 'ledge.png').convert('RGBA')
rock = Image.new('RGBA', (cliff.width * 2, cliff.height * 2 + ledge.height * 2), (0, 0, 0, 0))
for ty in range(2):
    for tx in range(2):
        rock.paste(cliff, (tx * cliff.width, ty * cliff.height))
    for tx in range(5):
        rock.paste(ledge, (tx * ledge.width, cliff.height * 2 + ty * ledge.height))
save(rock, 'props/mountain.png')


# --- the monsters ------------------------------------------------------------------------------------------------
def frame(sheet: Image.Image, row: int, col: int) -> Image.Image:
    return sheet.crop((col * CELL, row * CELL, (col + 1) * CELL, (row + 1) * CELL))


def strip(frames: list[Image.Image]) -> Image.Image:
    out = Image.new('RGBA', (CELL * len(frames), CELL), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        out.paste(f, (i * CELL, 0))
    return out


# how many frames each action's row holds after its still: idle, walk, wind-up, attack, hurt, death
ROWS = (('idle', 4, 6), ('walk', 6, 10), ('windup', 8, 8), ('attack', 6, 16), ('hurt', 4, 15), ('death', 8, 12))
NOTES = {
    'idle': 'loops while it stands: idle, noticing, and catching its breath after an attack',
    'walk': 'loops while it moves',
    'windup': 'played once across the whole wind-up, however long that monster\'s is (fps is only for previews)',
    'attack': 'played once from the strike on, running into the recovery',
    'hurt': 'played once across a stagger',
    'death': 'played once by the scene where it died, after the rules have removed it',
}
MONSTERS = {
    'rubble-mite': ('mite', 'The Rubble Mite, a rock beetle with amber crystals on its back'),
    'drip-slime': ('slime', 'The Drip Slime, a teal cave slime'),
}


def melted(f: Image.Image, high: float, wide: float) -> Image.Image:
    """A frame squashed down onto its feet and spread out: the slime melting into a puddle."""
    box = f.getbbox()
    assert box
    body = f.crop(box)
    w, h = max(1, round(body.width * wide)), max(1, round(body.height * high))
    body = body.resize((min(w, CELL - 4), h), Image.NEAREST)
    out = Image.new('RGBA', f.size, (0, 0, 0, 0))
    out.paste(body, (CELL // 2 - body.width // 2, box[3] - h))
    return out


# PixelLab's slime only shut its eyes as it died: its last four frames melt it into a puddle instead
DEATHS = {'drip-slime': lambda fs: fs[:4] + [melted(fs[3], hi, wi) for hi, wi in ((0.75, 1.08), (0.5, 1.18), (0.3, 1.25), (0.15, 1.3))]}

for row, (src, what) in MONSTERS.items():
    rows = keyed(Image.open(SRC / f'{src}-rows.png'))
    folder = OUT / 'monsters' / row
    folder.mkdir(parents=True, exist_ok=True)
    sheet = {
        'note': f'{what}, facing south only. PixelLab picture and animations (art-src/mine/{src}*.png), cut into strips by scripts/mineart.py. The feet sit at (28, 47) in a 56px cell. One strip per action, frames left to right.',
        'cell': CELL, 'foot': {'x': 28, 'y': 47}, 'rows': ['south'],
    }
    for r, (name, count, fps) in enumerate(ROWS):
        frames = [frame(rows, r, c) for c in range(1, count + 1)]
        if name == 'death' and row in DEATHS:
            frames = DEATHS[row](frames)
        strip(frames).save(folder / f'{name}.png')
        sheet[name] = {'sheet': f'monsters/{row}/{name}.png', 'frames': count, 'fps': fps, 'note': NOTES[name]}
    (folder / f'{row}.json').write_text(json.dumps(sheet, indent=2) + '\n')
    save(Image.open(SRC / f'{src}.png').convert('RGBA'), f'monsters/{row}.png')


# --- the item icons ------------------------------------------------------------------------------------------------
def text_art(colors: dict[str, str], rows: list[str]) -> Image.Image:
    w, h = len(rows[0]), len(rows)
    assert all(len(r) == w for r in rows)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, line in enumerate(rows):
        for x, ch in enumerate(line):
            if ch != '.':
                im.putpixel((x, y), rgb(colors[ch]))
    return im


icons = {
    'icon_stone': text_art({'a': '000000', 'b': 'b3a9b2', 'c': '8a8087', 'd': '5f5962'}, [
        '...aaaaa...',
        '..abbbcca..',
        '.abbbcccda.',
        'abbccccddda',
        'abcccccddda',
        'acccccdddda',
        '.addddddda.',
        '..aaaaaaa..',
    ]),
    'icon_deepstone': text_art({'a': '000000', 'b': '6a5f86', 'c': '443a5c', 'd': '2a2240', 'e': 'c88af0'}, [
        '..aaaaaaa..',
        '.abbbbbbca.',
        'abbbebbbcda',
        'accccecccda',
        'accecccccda',
        'accccceccda',
        '.addddddda.',
        '..aaaaaaa..',
    ]),
    'icon_crystal': text_art({'a': '000000', 'b': 'e6fbff', 'c': '8fe3ef', 'd': '3fa7c4', 'e': '5f5962'}, [
        '....a......',
        '...aba..a..',
        '...abca.aba',
        '.a.acda.aca',
        'abaacdaaada',
        'acdacdaacda',
        'aeeeeeeeeea',
        '.aaaaaaaaa.',
    ]),
}
kit_path = OUT / 'ui' / 'kit.json'
kit = json.loads(kit_path.read_text())
for name, im in icons.items():
    im.save(OUT / 'ui' / 'kit' / f'{name}.png')
    kit['sprites'][name] = {'w': im.width, 'h': im.height}
    made.append((f'ui/kit/{name}.png', im.size))
kit_path.write_text(json.dumps(kit, indent=1))

for path, size in made:
    print(path, *size)
