#!/usr/bin/env python3
"""Builds every sprite sheet of the mage from the PixelLab sources in art-src/mage/.

usage: python3 scripts/mage.py        (needs Pillow)

The mage is PixelLab character a943e1d4-f329-462f-83bf-7e0eecf8278b, drawn on a 52px canvas so that under his hat
he is as tall as the villagers. Its states "Carry" (no staff, both hands up) and "Levitate" (no staff, both arms held
out toward floating furniture) are the same character with his hands busy.

Sources, all with PixelLab's direction order (south, east, north, west, south-east, north-east, north-west,
south-west):
- rotations.png, carry-rotations.png, levitate-rotations.png: the eight standing frames in a row, 52px each.
- <clip>-rows.png: one direction per row, its frames left to right. A row's height is the frame's size; the frames
  are centred on the 52px character, so they are centred again in the 80px cells here.

Writes to assets/characters/mage/:
- idle.png, carry-idle.png, levitate-idle.png: the standing frames in mage.json's idle column order, 52px each.
- one sheet per clip in CLIPS: 80px cells, one row per direction in mage.json's "rows" order, the feet at (40, 64).
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'mage'
OUT = ROOT / 'assets' / 'characters' / 'mage'
PIXELLAB = ['south', 'east', 'north', 'west', 'south-east', 'north-east', 'north-west', 'south-west']
IDLE = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west']
ROWS = PIXELLAB
SIZE = 52
CELL = 80

# clip: (source, sheet, frames kept, west row = east row mirrored)
CLIPS = {
    'walk': ('walk-rows.png', 'walk.png', 6, False),
    'cast': ('cast-rows.png', 'cast.png', 6, False),
    'knockout': ('knockout-rows.png', 'knockout.png', 7, False),
    'dodge': ('dodge-rows.png', 'dodge.png', 4, False),
    'channel': ('channel-rows.png', 'channel.png', 6, False),
    'castWalk': ('cast-walk-rows.png', 'cast-walk.png', 6, False),
    'castStrafe': ('cast-strafe-rows.png', 'cast-strafe.png', 6, False),
    'guardStep': ('guard-step-rows.png', 'guard-step.png', 6, False),
    'consume': ('consume-rows.png', 'consume.png', 6, False),
    'carryWalk': ('carry-walk-rows.png', 'carry-walk.png', 6, False),
    'levitateWalk': ('levitate-walk-rows.png', 'levitate-walk.png', 8, False),
}


def idle(name: str) -> None:
    rot = Image.open(SRC / f'{name}rotations.png').convert('RGBA')
    out = Image.new('RGBA', (8 * SIZE, SIZE))
    for i, d in enumerate(IDLE):
        at = PIXELLAB.index(d)
        out.paste(rot.crop((at * SIZE, 0, at * SIZE + SIZE, SIZE)), (i * SIZE, 0))
    out.save(OUT / f'{name}idle.png')


def clip(source: str, sheet: str, frames: int, mirror_west: bool) -> None:
    rows = Image.open(SRC / source).convert('RGBA')
    size = rows.height // 8
    if rows.width < frames * size:
        raise SystemExit(f'{source}: {rows.width // size} frames, {frames} wanted')
    out = Image.new('RGBA', (frames * CELL, 8 * CELL))
    pad = (CELL - size) // 2
    for r, d in enumerate(ROWS):
        src = PIXELLAB.index('east' if mirror_west and d == 'west' else d)
        for f in range(frames):
            frame = rows.crop((f * size, src * size, f * size + size, src * size + size))
            if mirror_west and d == 'west':
                frame = frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            if pad < 0:
                # a frame drawn on a bigger canvas than the cell: keep the cell round the same centre
                box = frame.getbbox()
                if box and (box[0] < -pad or box[1] < -pad or box[2] > size + pad or box[3] > size + pad):
                    raise SystemExit(f'{source} {d} frame {f}: drawn outside the {CELL}px cell')
                frame = frame.crop((-pad, -pad, size + pad, size + pad))
                out.paste(frame, (f * CELL, r * CELL))
            else:
                out.paste(frame, (f * CELL + pad, r * CELL + pad))
    out.save(OUT / sheet)


def main() -> None:
    for name in ('', 'carry-', 'levitate-'):
        idle(name)
    for source, sheet, frames, mirror in CLIPS.values():
        clip(source, sheet, frames, mirror)
    print(f'wrote the three standing sheets and {len(CLIPS)} clips')


if __name__ == '__main__':
    main()
