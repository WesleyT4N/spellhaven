#!/usr/bin/env python3
"""Builds the villagers' standing and walking sheets from the drawings in art-src/villagers/, with steady faces.

usage: python3 scripts/villagers.py        (needs Pillow)

art-src/villagers/<id>/idle.png and walk.png are the sheets as PixelLab drew them, laid out as assets/villagers/villagers.json
says. Each step of the walk there draws the head a little differently, so here every step gets the head of the standing
frame that faces the same way, moved with the step (scripts/steady.py). What counts as the head is in art-src/faces.json:
a new villager needs a row there, and tests/faces.ts fails until it has one.

Facing away (north, north-east, north-west) there is no face, and the walk is left as it was drawn.
"""
import json
from pathlib import Path
from PIL import Image
from steady import CELL, copy_over, find, inside, mirrored

ROOT = Path(__file__).resolve().parent.parent
SRC, OUT = ROOT / 'art-src' / 'villagers', ROOT / 'assets' / 'villagers'
IDLE = 48
EDGE = (CELL - IDLE) // 2
# Old Fen's patch is over his right eye, so it shows when he faces east and not when he faces west. PixelLab drew those two the wrong way round: each is the other one mirrored
TURNED_ROUND = {'fen'}


def main() -> None:
    layout = json.loads((OUT / 'villagers.json').read_text())
    faces = json.loads((ROOT / 'art-src' / 'faces.json').read_text())['faces']
    columns, rows, count = layout['idle']['columns'], layout['rows'], layout['walk']['frames']
    for folder in sorted(p for p in SRC.iterdir() if p.is_dir()):
        about = faces[f'villagers/{folder.name}']
        stand_in, walk_in = (Image.open(folder / f'{clip}.png').convert('RGBA') for clip in ('idle', 'walk'))
        idle, walk = Image.new('RGBA', stand_in.size), Image.new('RGBA', walk_in.size)
        for d in rows:
            turned = folder.name in TURNED_ROUND and d in ('east', 'west')
            own = ('west' if d == 'east' else 'east') if turned else d
            x, y = columns.index(own) * IDLE, rows.index(own) * CELL
            standing = Image.new('RGBA', (CELL, CELL))
            standing.paste(stand_in.crop((x, 0, x + IDLE, IDLE)), (EDGE, EDGE))
            steps = [walk_in.crop((i * CELL, y, (i + 1) * CELL, y + CELL)) for i in range(count)]
            if turned:
                standing, steps = mirrored(standing), [mirrored(s) for s in steps]
            # some were drawn a pixel or two further over when standing, and hopped as they set off
            moved = Image.new('RGBA', (CELL, CELL))
            moved.paste(standing, (about.get('nudge', {}).get(d, 0), 0))
            if d in about['still']:
                head = inside(about['still'][d])
                seen = [p for p in head if moved.getpixel(p)[3] > 127]
                # the head goes up and down with the steps, never sideways
                steps = [copy_over(moved, s, head, find(moved, s, seen, 2, [0])[1:]) for s in steps]
            idle.paste(moved.crop((EDGE, EDGE, EDGE + IDLE, EDGE + IDLE)), (columns.index(d) * IDLE, 0))
            for i, s in enumerate(steps):
                walk.paste(s, (i * CELL, rows.index(d) * CELL))
        idle.save(OUT / folder.name / 'idle.png')
        walk.save(OUT / folder.name / 'walk.png')
        print(f'wrote villagers/{folder.name}/idle.png and walk.png')


if __name__ == '__main__':
    main()
