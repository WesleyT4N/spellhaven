#!/usr/bin/env python3
"""Builds the mage's carry and levitate sprites from the PixelLab sources in art-src/mage/.

usage: python3 scripts/carry.py        (needs Pillow)

He holds anything that is not his staff up over his head. The sources come from the PixelLab character state
"Carry" (no staff, both hands up):
- art-src/mage/carry-rotations.png: the eight standing frames, 48px, in PixelLab's order
  (south, east, north, west, south-east, north-east, north-west, south-west).
- art-src/mage/carry-walk-rows.png: the walk, one direction per row in that same order, six 56px frames across
  (animation group 7ec31d28-ecc6-4254-8b1e-310fff4a0b8e).

He floats a piece of furniture with both arms held out toward it, from the PixelLab character state "Levitate"
(made from the Carry state), laid out the same way:
- art-src/mage/levitate-rotations.png: the eight standing frames.
- art-src/mage/levitate-walk-rows.png: the walk (animation group 84208d0c-795a-46b7-92d0-2054a2ba23c2).

- assets/characters/mage/levitate-idle.png and levitate-walk.png: as the two carry files below.
- assets/characters/mage/carry-idle.png: the standing frames in idle.png's column order.
- assets/characters/mage/carry-walk.png: the walk in the mage's 64px cells, one row per direction (mage.json "rows").
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'mage'
OUT = ROOT / 'assets' / 'characters' / 'mage'
PIXELLAB = ['south', 'east', 'north', 'west', 'south-east', 'north-east', 'north-west', 'south-west']
IDLE = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']
FRAMES = 6


def build(name: str) -> None:
    rot = Image.open(SRC / f'{name}-rotations.png').convert('RGBA')
    idle = Image.new('RGBA', (8 * 48, 48))
    for i, d in enumerate(IDLE):
        at = PIXELLAB.index(d)
        idle.paste(rot.crop((at * 48, 0, at * 48 + 48, 48)), (i * 48, 0))
    idle.save(OUT / f'{name}-idle.png')

    rows = Image.open(SRC / f'{name}-walk-rows.png').convert('RGBA')
    walk = Image.new('RGBA', (FRAMES * 64, 8 * 64))
    for r in range(8):
        for f in range(FRAMES):
            walk.paste(rows.crop((f * 56, r * 56, f * 56 + 56, r * 56 + 56)), (f * 64 + 4, r * 64 + 4))
    walk.save(OUT / f'{name}-walk.png')
    print(f'wrote {name}-idle.png and {name}-walk.png')


def main() -> None:
    build('carry')
    build('levitate')


if __name__ == '__main__':
    main()
