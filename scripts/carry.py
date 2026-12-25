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

Every frame gets the face he has with his staff in hand, from art-src/mage/clips/idle.png, and is then made larger, to a
72px cell with his feet at (36, 59) (scripts/steady.py).

- assets/characters/mage/levitate-idle.png and levitate-walk.png: as the two carry files below.
- assets/characters/mage/carry-idle.png: the standing frames in idle.png's column order.
- assets/characters/mage/carry-walk.png: the walk in the mage's 72px cells, one row per direction (mage.json "rows").
"""
from pathlib import Path
from PIL import Image
from steady import BIG, CELL, FACE, enlarge, find, give_face, mirrored, pixels

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'mage'
OUT = ROOT / 'assets' / 'characters' / 'mage'
PIXELLAB = ['south', 'east', 'north', 'west', 'south-east', 'north-east', 'north-west', 'south-west']
IDLE = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']
STANDING = ['south', 'east', 'north', 'south-east', 'north-east', 'north-west', 'south-west']  # the rows of clips/idle.png
FRAMES = 6
IDLE_CELL = 54


def cut(sheet: Image.Image, x: int, y: int, size: int) -> Image.Image:
    """One frame of a source, in the middle of a 64px cell."""
    out = Image.new('RGBA', (CELL, CELL))
    out.paste(sheet.crop((x, y, x + size, y + size)), ((CELL - size) // 2, (CELL - size) // 2))
    return out


def finished(name: str, own: Image.Image, faces: Image.Image, direction: str) -> Image.Image:
    """One frame with his steady face, at the size the game draws."""
    if direction == 'west':
        return mirrored(finished(name, mirrored(own), faces, 'east'))
    if direction not in FACE:
        return enlarge(own, direction, None)
    y = STANDING.index(direction) * CELL
    standing = faces.crop((0, y, CELL, y + CELL))
    _, dx, dy = find(standing, own, pixels(FACE[direction]))
    # from the side, the arm he holds up is in front of his ear; and a hand by his face is no leftover of an old one
    arm = [(20, 20, 31 + dx, 40)] if name == 'carry' and direction == 'east' else []
    return enlarge(give_face(standing, own, direction, (dx, dy), arm, tidy=name != 'carry'), direction, (dx, dy))


def build(name: str) -> None:
    faces = Image.open(SRC / 'clips' / 'idle.png').convert('RGBA')
    rot = Image.open(SRC / f'{name}-rotations.png').convert('RGBA')
    idle, edge = Image.new('RGBA', (8 * IDLE_CELL, IDLE_CELL)), (BIG - IDLE_CELL) // 2
    for i, d in enumerate(IDLE):
        big = finished(name, cut(rot, PIXELLAB.index(d) * 48, 0, 48), faces, d)
        idle.paste(big.crop((edge, edge, edge + IDLE_CELL, edge + IDLE_CELL)), (i * IDLE_CELL, 0))
    idle.save(OUT / f'{name}-idle.png')

    rows = Image.open(SRC / f'{name}-walk-rows.png').convert('RGBA')
    walk = Image.new('RGBA', (FRAMES * BIG, 8 * BIG))
    for r, d in enumerate(PIXELLAB):
        for f in range(FRAMES):
            walk.paste(finished(name, cut(rows, f * 56, r * 56, 56), faces, d), (f * BIG, r * BIG))
    walk.save(OUT / f'{name}-walk.png')
    print(f'wrote {name}-idle.png and {name}-walk.png')


def main() -> None:
    build('carry')
    build('levitate')


if __name__ == '__main__':
    main()
