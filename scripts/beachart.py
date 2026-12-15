#!/usr/bin/env python3
"""Builds the beach's art (npm run beachart).

The pictures in art-src/beach/ are PixelLab images made with the palette of the existing art. This script trims
the props to their pixels and makes each gathering spot's "picked" look, so the two line up:

  assets/props/rowboat.png, driftlog.png, sea-rock.png, dune-grass.png   the props, trimmed
  assets/plants/shell.png, salt.png, driftwood.png                       the gathering spots as PixelLab drew them (32px)
  assets/plants/salt-picked.png        the same rock with its salt crust gone grey
  assets/plants/shell-picked.png       a chip of shell and two dents in the sand, drawn here
  assets/plants/driftwood-picked.png   two twigs, drawn here
  assets/ui/kit/icon_shell.png         the seashell's item icon, drawn here in the kit's style and listed in kit.json

Needs Pillow. Running it again gives the same files.
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'beach'
OUT = ROOT / 'assets'


def rgb(h: str) -> tuple[int, int, int, int]:
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def text_art(colors: dict[str, str], rows: list[str], size: tuple[int, int] | None = None, at: tuple[int, int] = (0, 0)) -> Image.Image:
    """A picture from text: one letter per pixel, '.' for nothing. With `size`, it is put at `at` on a clear canvas."""
    w, h = len(rows[0]), len(rows)
    assert all(len(r) == w for r in rows)
    im = Image.new('RGBA', size or (w, h), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                im.putpixel((at[0] + x, at[1] + y), rgb(colors[ch]))
    return im


INK, CREAM, PINK, TAN, WET = '2a2230', 'fff6e6', 'd5aead', 'ca976f', 'cdb47f'

made = []
for src, name in (('rowboat', 'rowboat'), ('driftlog', 'driftlog'), ('searock', 'sea-rock'), ('dunegrass', 'dune-grass')):
    im = Image.open(SRC / f'{src}.png').convert('RGBA')
    im = im.crop(im.getbbox())
    im.save(OUT / 'props' / f'{name}.png')
    made.append((f'props/{name}.png', im.size))

for src, name in (('shell', 'shell'), ('saltrock', 'salt'), ('driftwood', 'driftwood')):
    im = Image.open(SRC / f'{src}.png').convert('RGBA')
    im.save(OUT / 'plants' / f'{name}.png')
    made.append((f'plants/{name}.png', im.size))

# the salt rock scraped clean: its white crust takes the rock's own greys
bare = Image.open(SRC / 'saltrock.png').convert('RGBA')
swap = {rgb('fdfaf8'): rgb('c9bcc4'), rgb('fff6e6'): rgb('c9bcc4'), rgb('b6b6b6'): rgb('8a7690')}
bare.putdata([swap.get(p, p) for p in bare.get_flattened_data()])
bare.save(OUT / 'plants' / 'salt-picked.png')

text_art({'a': INK, 'b': CREAM, 'c': PINK, 'w': WET}, [
    '..........ww.',
    '.aaa.........',
    'abcba........',
    'abbca....ww..',
    '.aaa....w....',
], (32, 32), (9, 20)).save(OUT / 'plants' / 'shell-picked.png')

text_art({'a': INK, 'b': CREAM, 'c': TAN}, [
    '......aa....',
    '.....abca...',
    '.aa.abca....',
    'abcaaca.....',
    '.abbca...aa.',
    '..aaa...abca',
    '.........aa.',
], (32, 32), (10, 19)).save(OUT / 'plants' / 'driftwood-picked.png')

icon = text_art({'a': '000000', 'b': CREAM, 'c': PINK, 'd': 'c9bcc4'}, [
    '...aaaaa...',
    '.aabcbcbaa.',
    'abcbcbcbcba',
    'abcbcbcbcba',
    'abcbcbcbcba',
    '.abcbcbcba.',
    '..abcbcba..',
    '...adddda..',
    '....aaaa...',
])
icon.save(OUT / 'ui' / 'kit' / 'icon_shell.png')
kit_path = OUT / 'ui' / 'kit.json'
kit = json.loads(kit_path.read_text())
kit['sprites']['icon_shell'] = {'w': icon.width, 'h': icon.height}
kit_path.write_text(json.dumps(kit, indent=1))

for path, size in made:
    print(path, *size)


# --- the Shell Crab -------------------------------------------------------------------------------------------
# art-src/beach/crab.png is the PixelLab picture of the crab (48px). crab-rows.png and crab-tuck.png are PixelLab
# animations of it in 56px cells, one action per row, each row starting with the still frame:
#   crab-rows: idle, walk, wind-up, attack, hurt, death        crab-tuck: tucking in, burrowing (not used)
# The strips the game draws (assets/monsters/shell-crab/) are cut from those rows. Two are put together here:
#   windup   the tuck played backwards (it unfolds its pincers: the tell that it can be hurt), then pincers high
#   scuttle  the tucked frame rocking from side to side with a little hop, for walking while tucked in. A
#            stand-in: PixelLab's take of a tucked walk opened the pincers again.
CELL = 56
CRAB = OUT / 'monsters' / 'shell-crab'
CRAB.mkdir(parents=True, exist_ok=True)
rows = Image.open(SRC / 'crab-rows.png').convert('RGBA')
tuck = Image.open(SRC / 'crab-tuck.png').convert('RGBA')


def frame(sheet: Image.Image, row: int, col: int) -> Image.Image:
    return sheet.crop((col * CELL, row * CELL, (col + 1) * CELL, (row + 1) * CELL))


def strip(frames: list[Image.Image]) -> Image.Image:
    out = Image.new('RGBA', (CELL * len(frames), CELL), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        out.paste(f, (i * CELL, 0))
    return out


def shifted(f: Image.Image, dx: int, dy: int) -> Image.Image:
    out = Image.new('RGBA', f.size, (0, 0, 0, 0))
    out.alpha_composite(f, (max(0, dx), max(0, dy)), (max(0, -dx), max(0, -dy)))
    return out


dazed = Image.open(SRC / 'crab-dazed.png').convert('RGBA')
tucked = frame(tuck, 0, 5)
clips = {
    'idle': ([frame(rows, 0, c) for c in range(1, 5)], 6, 'it standing open and breathing. Not shown while it has dazed: kept for the asset lab'),
    'dazed': ([frame(dazed, 0, c) for c in (5, 6, 7, 6)], 5, 'loops while it rests after an attack, slumped with its pincers on the sand: this is when it can be hurt'),
    'walk': ([frame(rows, 1, c) for c in range(1, 7)], 10, 'loops while it walks with its pincers out (not used while it is tucked in: see scuttle)'),
    'windup': ([frame(tuck, 0, c) for c in (5, 4, 3, 2, 1, 0)] + [frame(rows, 2, 4), frame(rows, 2, 5)], 8,
               'played once across the whole wind-up: it unfolds out of its shell and raises its pincers. From here it can be hurt'),
    'attack': ([frame(rows, 3, c) for c in range(1, 7)], 16, 'played once from the strike on, running into the recovery'),
    'hurt': ([frame(rows, 4, c) for c in range(1, 5)], 15, 'played once across a stagger'),
    'death': ([frame(rows, 5, c) for c in range(1, 9)], 12, 'played once by the scene where it died, after the rules have removed it'),
    'tuck': ([frame(tuck, 0, c) for c in range(1, 6)], 12, 'played once and held while it stands tucked in its shell: nothing hurts it'),
    'scuttle': ([shifted(tucked, dx, dy) for dx, dy in ((0, 0), (-1, -1), (-1, 0), (0, 0), (1, -1), (1, 0))], 12, 'loops while it walks tucked in its shell'),
}
sheet = {
    'note': 'The Shell Crab, facing south only. PixelLab picture and animations (art-src/beach/crab*.png), cut into strips by scripts/beachart.py. The feet sit at (28, 47) in a 56px cell. One strip per action, frames left to right.',
    'cell': CELL, 'foot': {'x': 28, 'y': 47}, 'rows': ['south'],
}
for name, (frames, fps, note) in clips.items():
    strip(frames).save(CRAB / f'{name}.png')
    sheet[name] = {'sheet': f'monsters/shell-crab/{name}.png', 'frames': len(frames), 'fps': fps, 'note': note}
(CRAB / 'shell-crab.json').write_text(json.dumps(sheet, indent=2) + '\n')
Image.open(SRC / 'crab.png').convert('RGBA').save(OUT / 'monsters' / 'shell-crab.png')

# the glint where a hit bounces off the shell: a four-point star that opens and fades, with two chips flying off
INKC, WHITE, STEEL = rgb('2a2230'), rgb('fff6e6'), rgb('c9bcc4')
CL = 32
clink = Image.new('RGBA', (CL * 5, CL), (0, 0, 0, 0))
for i, (arm, chips) in enumerate(((3, 0), (7, 3), (9, 6), (6, 9), (3, 11))):
    px = set()
    for k in range(-arm, arm + 1):
        px.add((16 + k, 16)); px.add((16, 16 + k))
        if abs(k) <= arm // 3:
            px.add((16 + k, 15)); px.add((16 + k, 17)); px.add((15, 16 + k)); px.add((17, 16 + k))
    if chips:
        for sx in (-1, 1):
            px.add((16 + sx * chips, 16 - chips)); px.add((16 + sx * (1 + chips), 16 - chips))
    for x, y in px:  # an ink line round it, then the light itself
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            if (x + dx, y + dy) not in px:
                clink.putpixel((i * CL + x + dx, y + dy), INKC)
    for x, y in px:
        clink.putpixel((i * CL + x, y), WHITE if i < 3 or (x, y) == (16, 16) else STEEL)
clink.save(OUT / 'fx' / 'shell-clink.png')
fx_path = OUT / 'fx' / 'effects.json'
fx = json.loads(fx_path.read_text())
fx['effects']['shell-clink'] = {'file': 'fx/shell-clink.png', 'frameWidth': CL, 'frameHeight': CL, 'frames': 5, 'columns': 5, 'fps': 20, 'loop': False,
                                'anchor': [16, 16], 'layer': 'front', 'note': 'A glint where a hit bounces off a shell. Anchor = hit point. Frame 0 is the hit frame. Drawn by scripts/beachart.py.'}
# the stars that circle over a monster whose shell is open after its attack: three rows of twelve frames, with one,
# two and three stars, so the scene can count them down as its time runs out
import math
YEL = rgb('ffe37a')
SW, SH, SN = 32, 16, 12
STAR = ['  #  ', ' #y# ', '#yyy#', ' #y# ', '  #  ']
stars = Image.new('RGBA', (SW * SN, SH * 3), (0, 0, 0, 0))
for row in range(3):
    for f in range(SN):
        spots = []
        for i in range(row + 1):
            turn = 2 * math.pi * (f / SN + i / (row + 1))
            spots.append((math.sin(turn), round(16 + math.cos(turn) * 12), round(8 + math.sin(turn) * 4)))
        for _, cx, cy in sorted(spots):  # the ones at the back first
            for y, line in enumerate(STAR):
                for x, ch in enumerate(line):
                    if ch != ' ':
                        stars.putpixel((f * SW + cx - 2 + x, row * SH + cy - 2 + y), INKC if ch == '#' else YEL)
stars.save(OUT / 'fx' / 'open-stars.png')
fx['effects']['open-stars'] = {'file': 'fx/open-stars.png', 'frameWidth': SW, 'frameHeight': SH, 'frames': SN * 3, 'columns': SN, 'fps': 10, 'loop': True,
                               'anchor': [16, 8], 'layer': 'front', 'note': 'Stars circling over a monster whose shell is open after its attack. Anchor = the middle of the circle, above its head. Three rows of 12 frames: one, two and three stars; the scene picks the row by how much of its rest is left. Drawn by scripts/beachart.py.'}
fx_path.write_text(json.dumps(fx, indent=1) + '\n')
print('monsters/shell-crab:', ', '.join(f'{n} {len(f)}' for n, (f, _, _) in clips.items()))
