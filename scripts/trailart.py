#!/usr/bin/env python3
"""Builds the last mage as she shows in the scenes at her old spells (npm run trailart).

art-src/trail/talk-rows.png and wait-rows.png are two PixelLab animations of her facing south (ids in docs/ASSETS.md), as
PixelLab's inspect view returned them: a grid of frames at twice their size, each under an 18-pixel label, on a flat
dark background. This cuts the frames out into assets/characters/last-mage/talk.png (talking, one hand going) and
wait.png (tapping a foot between lines), in pale blues, since she is a memory held in her own magic and not there.
The last frame of each is its first again, so it is left out. Her eyes are the same in every frame (scripts/steady.py):
only her mouth moves as she talks. Needs Pillow; the same files every time.
"""
import json
from pathlib import Path
from PIL import Image
from steady import copy_over, find, inside

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'characters' / 'last-mage'
BG = (31, 37, 44, 255)
CELL, ZOOM, LABEL, COLS, FRAMES = 68, 2, 18, 3, 8
# dark to light, and how much of it goes over her own colours
RAMP = [(23, 32, 66), (47, 111, 192), (90, 182, 232), (191, 232, 255), (255, 255, 255)]
PALE = 0.62
# her eyes in the first frame of `wait`, and the hat over them, which is what they are found by
EYES, HAT = inside([(29, 25, 40, 27)]), inside([(26, 18, 42, 24)])


def ghost(p: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    if p == BG:
        return (0, 0, 0, 0)
    at = min(0.999, (0.3 * p[0] + 0.59 * p[1] + 0.11 * p[2]) / 255 * 1.35) * (len(RAMP) - 1)
    lo, hi = RAMP[int(at)], RAMP[int(at) + 1]
    mix = [lo[i] + (hi[i] - lo[i]) * (at - int(at)) for i in range(3)]
    return (*(round(mix[i] * PALE + p[i] * (1 - PALE)) for i in range(3)), 255)


def frame(rows: Image.Image, i: int) -> Image.Image:
    size = CELL * ZOOM
    x, y = i % COLS * size, i // COLS * (size + LABEL) + LABEL
    return rows.crop((x, y, x + size, y + size)).resize((CELL, CELL), Image.Resampling.NEAREST)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    layout: dict[str, object] = {'cell': CELL, 'foot': {'x': 34, 'y': 55}, 'rows': ['south']}
    still = frame(Image.open(ROOT / 'art-src' / 'trail' / 'wait-rows.png').convert('RGBA'), 0)
    for clip, fps in (('talk', 9), ('wait', 10)):
        rows = Image.open(ROOT / 'art-src' / 'trail' / f'{clip}-rows.png').convert('RGBA')
        sheet = Image.new('RGBA', (CELL * FRAMES, CELL), (0, 0, 0, 0))
        for i in range(FRAMES):
            f = frame(rows, i)
            _, dx, dy = find(still, f, HAT, 3)
            f = copy_over(still, f, EYES, (dx, dy))
            f.putdata([ghost(p) for p in f.get_flattened_data()])
            sheet.paste(f, (i * CELL, 0))
        sheet.save(OUT / f'{clip}.png')
        layout[clip] = {'sheet': f'characters/last-mage/{clip}.png', 'frames': FRAMES, 'fps': fps}
        print(f'characters/last-mage/{clip}.png', sheet.size)
    (OUT / 'last-mage.json').write_text(json.dumps(layout, indent=2) + '\n')


if __name__ == '__main__':
    main()
