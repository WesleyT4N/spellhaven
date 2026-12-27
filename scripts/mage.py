#!/usr/bin/env python3
"""Builds the mage's sheets with his staff in hand from the frames in art-src/mage/clips/.

usage: python3 scripts/mage.py        (needs Pillow)

Each file there is one clip, in 64px cells with his feet at (32, 52): one direction per row (south, east, north,
south-east, north-east, north-west, south-west), one frame per column. There is no west row: facing west he is his
east self mirrored, so the staff is never in front of his face on one side only.

Every frame gets the face of the standing frame that faces the same way (scripts/steady.py), except where he winces or
falls in `knockout`, and is then made larger, to a 72px cell with his feet at (36, 59).

- assets/characters/mage/<clip>.png: the clip with its west row, in the row order of mage.json ("rows").
- assets/characters/mage/idle.png: the standing frames cut to 54px, in a row, in mage.json's column order.

The clips without the staff (carrying and levitating) are built by scripts/carry.py.
"""
from pathlib import Path
from PIL import Image
from steady import BIG, BLACK, CELL, FACE, Box, copy_over, enlarge, find, give_face, inside, mirrored, pixels

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'mage' / 'clips'
OUT = ROOT / 'assets' / 'characters' / 'mage'
IDLE = 54
SOURCE = ['south', 'east', 'north', 'south-east', 'north-east', 'north-west', 'south-west']
ROWS = ['south', 'east', 'north', 'west', 'south-east', 'north-east', 'north-west', 'south-west']
COLUMNS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']

# While he drinks, the cup and his hand are in front of his face: in these frames the art's own are left as they are ...
IN_FRONT: dict[tuple[str, int], list[Box]] = {
    ('south-east', 2): [(34, 32, 39, 40), (33, 33, 39, 40), (31, 34, 39, 40)],
    ('south-east', 3): [(34, 31, 39, 40), (33, 33, 39, 40), (32, 34, 39, 40)],
    ('south-east', 4): [(34, 32, 39, 40), (33, 33, 39, 40), (31, 34, 39, 40)],
    ('east', 2): [(36, 33, 42, 40)],
    ('east', 3): [(36, 33, 42, 40), (37, 27, 42, 40)],
    ('east', 4): [(36, 33, 42, 40)],
}
# (facing south-east they go a pixel lower, as his mouth there is a pixel lower than in PixelLab's face)
LOWER = {'south-east': 1}
# ... and in these the art lost the cup, so the one he lifts in the frame before is put at his mouth: what it is, and its top left
CUP_FRONT = ['..######', '###cccc#', '#hhbbbb#', '#hhbbbb#', '#ssvvvv#', '.#######']
CUP_SIDE = ['..#####', '##cccc#', '#hbbbb#', '#hbbbb#', '#svvvv#', '.######']
CUPS: dict[tuple[str, int], tuple[list[str], int, int]] = {
    ('south', 2): (CUP_FRONT, 27, 33), ('south', 3): (CUP_FRONT, 27, 30), ('south', 4): (CUP_FRONT, 27, 33),
    ('south-west', 2): (CUP_SIDE, 20, 32), ('south-west', 3): (CUP_SIDE, 21, 31), ('south-west', 4): (CUP_SIDE, 20, 31),
}
# the cup's lit rim, side and shade, and his hand and its shade
CUP_COLOURS = {'#': BLACK, 'c': (161, 98, 49, 255), 'b': (128, 78, 47, 255), 'v': (105, 63, 38, 255), 'h': (244, 206, 156, 255), 's': (217, 155, 89, 255)}


def frame(clip: Image.Image, direction: str, i: int) -> Image.Image:
    x, y = i * CELL, SOURCE.index(direction) * CELL
    return clip.crop((x, y, x + CELL, y + CELL))


def falling(name: str, direction: str, i: int) -> bool:
    return name == 'knockout' and i > (0 if direction == 'south' else 2)


def finished(name: str, clip: Image.Image, idle: Image.Image, direction: str, i: int) -> Image.Image:
    """One frame with its steady face, at the size the game draws."""
    if direction == 'west':
        return mirrored(finished(name, clip, idle, 'east', i))
    own = frame(clip, direction, i)
    if direction not in FACE or falling(name, direction, i):
        return enlarge(own, direction, None)
    standing = frame(idle, direction, 0)
    _, dx, dy = find(standing, own, pixels(FACE[direction]))
    drinks = name == 'consume'
    hand_at_chin = drinks and direction == 'east' and 2 <= i <= 4
    in_front = IN_FRONT.get((direction, i), []) if drinks else []
    lower = LOWER.get(direction, 0)
    out = give_face(standing, own, direction, (dx, dy), [] if lower else in_front, line=hand_at_chin)
    if lower:
        out = copy_over(own, out, inside(in_front), (0, lower))
    if drinks and (direction, i) in CUPS:
        art, left, top = CUPS[direction, i]
        for y, row in enumerate(art):
            for x, c in enumerate(row):
                if c != '.':
                    out.putpixel((left + x, top + y), CUP_COLOURS[c])
    return enlarge(out, direction, (dx, dy))


def build(path: Path, idle: Image.Image) -> None:
    clip = Image.open(path).convert('RGBA')
    if path.stem == 'idle':
        edge = (BIG - IDLE) // 2
        sheet = Image.new('RGBA', (len(COLUMNS) * IDLE, IDLE))
        for i, d in enumerate(COLUMNS):
            sheet.paste(finished(path.stem, clip, idle, d, 0).crop((edge, edge, edge + IDLE, edge + IDLE)), (i * IDLE, 0))
    else:
        frames = clip.width // CELL
        sheet = Image.new('RGBA', (frames * BIG, len(ROWS) * BIG))
        for r, d in enumerate(ROWS):
            for i in range(frames):
                sheet.paste(finished(path.stem, clip, idle, d, i), (i * BIG, r * BIG))
    sheet.save(OUT / path.name)
    print(f'wrote {path.name}')


def main() -> None:
    idle = Image.open(SRC / 'idle.png').convert('RGBA')
    for path in sorted(SRC.glob('*.png')):
        build(path, idle)


if __name__ == '__main__':
    main()
