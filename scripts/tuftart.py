#!/usr/bin/env python3
"""The tufts of grass that stand on the lawn (src/engine/meadow.ts): eight small pictures side by side, 16 by 14
pixels each, foot at the bottom. They are grey: how light a pixel is says how much of the light it catches, and the
colour is the ground's own under each tuft.

    python3 scripts/tuftart.py
"""
from pathlib import Path
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / 'assets' / 'stage' / 'tufts.png'
W, H = 16, 14
# each blade: the column of its foot, how tall it is, and how far its tip leans
TUFTS = [
    [(4, 7, -2), (6, 10, -1), (8, 12, 1), (10, 8, 2), (12, 5, 2)],
    [(3, 5, -2), (6, 9, -2), (7, 13, 0), (9, 10, 2), (11, 6, 3)],
    [(2, 5, -1), (5, 8, -1), (8, 10, 0), (10, 11, 2), (13, 6, 1)],
    [(5, 8, -3), (7, 12, -1), (8, 9, 1), (10, 7, 3)],
    [(4, 9, -1), (6, 6, -2), (8, 11, 1), (11, 9, 2)],
    [(3, 6, -2), (5, 9, 0), (7, 7, 1), (9, 12, 1), (12, 7, 2)],
    [(5, 11, -2), (7, 8, 0), (9, 13, 1), (11, 7, 3)],
    [(4, 6, -1), (6, 11, -1), (8, 7, 1), (10, 9, 1), (12, 8, 3)],
]


def main():
    im = Image.new('RGBA', (W * len(TUFTS), H))
    for n, blades in enumerate(TUFTS):
        for i, (x, tall, lean) in enumerate(blades):
            for h in range(tall):
                k = h / max(1, tall - 1)
                at = x + round(lean * k * k)
                # dark at the foot, light at the tip; every other blade a little further back
                v = int(255 * min(1, 0.16 + 0.62 * k - (0.12 if i % 2 else 0) + (0.2 if h >= tall - 2 else 0)))
                if 0 <= at < W:
                    im.putpixel((n * W + at, H - 1 - h), (v, v, v, 255))
                    if h < tall * 0.7 and at + 1 < W:
                        s = int(v * 0.7)
                        im.putpixel((n * W + at + 1, H - 1 - h), (s, s, s, 255))
    OUT.parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT)


main()
