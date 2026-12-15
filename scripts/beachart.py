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


INK, CREAM, PINK, TAN, WET = '2a2230', 'fff6e6', 'd5aead', 'ca976f', 'e4ce86'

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
