#!/usr/bin/env python3
"""Makes the placeholder spell effect sheets in assets/fx/ by swapping the colours of the sheets that exist.

usage: python3 scripts/fx_recolor.py        (needs Pillow)

Only three spells have effect art of their own (fireball, sprinkle, heal). Until the others get theirs, each
borrows the sheet of the nearest shape and swaps its colours for another ramp of the Inkwell palette, so a
gust is the sprinkle in grey-white and a mist ring is the heal ring in blue. The black outline is kept. This
writes the PNGs and adds their entries to assets/fx/effects.json (same layout as the sheet they came from).
Delete a line here, and its files, once that spell has real art.
"""
import json
from pathlib import Path
from PIL import Image

FX = Path(__file__).resolve().parent.parent / 'assets' / 'fx'
hexrgb = lambda h: tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))

# the colours each source sheet uses, dark to light (the outline, #000000, is left alone)
FIRE = ['#c8352f', '#f26b3a', '#ffb04a', '#ffe37a']
WATER = ['#2f6fc0', '#5ab6e8', '#fff6e6']
HEAL = ['#c6ea7a']

# new sheet: (source sheet, the source's colours, the colours to put in their place, note)
SHEETS = {
    'sprout-spray': ('water-sprinkle', WATER, ['#2f8a4a', '#6fc45a', '#c6ea7a'], 'Sprout'),
    'gust-spray': ('water-sprinkle', WATER, ['#8a7690', '#c9bcc4', '#fff6e6'], 'Gust'),
    'flame-spray': ('water-sprinkle', WATER, ['#c8352f', '#f26b3a', '#ffe37a'], 'Flame Gust'),
    'mist-ring': ('heal-ring', HEAL, ['#5ab6e8'], 'Mist'),
    'gale-ring': ('heal-ring', HEAL, ['#c9bcc4'], 'Steam'),
    'dust-ring': ('heal-ring', HEAL, ['#dd9a55'], 'Sandstorm'),
    'magma-shot': ('fireball-shot', FIRE, ['#6a3d1f', '#7a1f2b', '#c8352f', '#ffb04a'], 'Magma'),
    'magma-impact': ('fireball-impact', FIRE, ['#6a3d1f', '#7a1f2b', '#c8352f', '#ffb04a'], 'Magma'),
    'fizzle-puff': ('fireball-impact', FIRE, ['#54435a', '#8a7690', '#c9bcc4', '#fff6e6'], 'a fizzled cast'),
}


def main() -> None:
    meta_path = FX / 'effects.json'
    meta = json.loads(meta_path.read_text())
    for name, (source, old, new, what) in SHEETS.items():
        swap = {hexrgb(a): hexrgb(b) for a, b in zip(old, new)}
        img = Image.open(FX / f'{source}.png').convert('RGBA')
        px = img.load()
        for y in range(img.height):
            for x in range(img.width):
                r, g, b, a = px[x, y]
                if a and (r, g, b) in swap:
                    px[x, y] = (*swap[(r, g, b)], a)
        img.save(FX / f'{name}.png', optimize=True)
        entry = dict(meta['effects'][source])
        entry['file'] = f'fx/{name}.png'
        entry['note'] = f'Placeholder for {what}: {source} with its colours swapped by scripts/fx_recolor.py.'
        meta['effects'][name] = entry
        print(f'{name}.png from {source}.png')
    meta_path.write_text(json.dumps(meta, indent=1) + '\n')


if __name__ == '__main__':
    main()
