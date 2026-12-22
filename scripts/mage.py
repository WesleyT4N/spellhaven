#!/usr/bin/env python3
"""Builds the mage's sheets with his staff in hand from the frames in art-src/mage/clips/.

usage: python3 scripts/mage.py        (needs Pillow)

Each file there is one clip, in 64px cells with his feet at (32, 52): one direction per row (south, east, north,
south-east, north-east, north-west, south-west), one frame per column. There is no west row: facing west he is his
east self mirrored, so the staff is never in front of his face on one side only.

- assets/characters/mage/<clip>.png: the clip with its west row, in the row order of mage.json ("rows").
- assets/characters/mage/idle.png: the standing frames cut to 48px, in a row, in mage.json's column order.

The clips without the staff (carrying and levitating) are built by scripts/carry.py.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'mage' / 'clips'
OUT = ROOT / 'assets' / 'characters' / 'mage'
CELL = 64
IDLE = 48
SOURCE = ['south', 'east', 'north', 'south-east', 'north-east', 'north-west', 'south-west']
ROWS = ['south', 'east', 'north', 'west', 'south-east', 'north-east', 'north-west', 'south-west']
COLUMNS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']


def frame(clip: Image.Image, direction: str, i: int) -> Image.Image:
    if direction == 'west':
        return frame(clip, 'east', i).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
    x, y = i * CELL, SOURCE.index(direction) * CELL
    return clip.crop((x, y, x + CELL, y + CELL))


def build(path: Path) -> None:
    clip = Image.open(path).convert('RGBA')
    if path.stem == 'idle':
        edge = (CELL - IDLE) // 2
        sheet = Image.new('RGBA', (len(COLUMNS) * IDLE, IDLE))
        for i, d in enumerate(COLUMNS):
            sheet.paste(frame(clip, d, 0).crop((edge, edge, edge + IDLE, edge + IDLE)), (i * IDLE, 0))
    else:
        sheet = Image.new('RGBA', (clip.width, len(ROWS) * CELL))
        for r, d in enumerate(ROWS):
            for i in range(clip.width // CELL):
                sheet.paste(frame(clip, d, i), (i * CELL, r * CELL))
    sheet.save(OUT / path.name)
    print(f'wrote {path.name}')


def main() -> None:
    for path in sorted(SRC.glob('*.png')):
        build(path)


if __name__ == '__main__':
    main()
