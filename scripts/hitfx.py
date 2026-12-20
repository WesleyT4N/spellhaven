#!/usr/bin/env python3
"""Draws the fight's ground marks in assets/fx/ and lists them in assets/fx/effects.json.

usage: python3 scripts/hitfx.py        (needs Pillow)

These are the warning rings under a wind-up and the shadow of the Capling's glob. (The sparks, the ground ring under a
big hit, the puff when a monster dies and the glob itself are toon particles: src/scenes/worldRecipes.ts. The "!" over
a monster that notices someone is built by markart.py.) Its frame tools (Frame, sheet, entry) are shared by the other
art scripts. Solid pixels come from one palette (Inkwell here), and every shape gets a 1px black outline like the characters.

Each frame is drawn as palette indices with hard edges (no smoothing), then outlined. The numbers are seeded, so
running this again gives the same files. Stand-ins until the art thread makes these in PixelLab's effects workbench.
"""
import json
import math
import random
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'fx'

# Inkwell (art-style/palettes.json): ramps run dark to bright
INK = (0, 0, 0, 255)
RAMPS = {
    'force': ['#8a7690', '#c9bcc4', '#fff6e6'],
    'fire': ['#c8352f', '#f26b3a', '#ffe37a'],
    'water': ['#2f6fc0', '#5ab6e8', '#fff6e6'],
    'earth': ['#2f8a4a', '#6fc45a', '#c6ea7a'],
    'wind': ['#5ab6e8', '#c9bcc4', '#fff6e6'],
    'warn': ['#7a1f2b', '#c8352f', '#f26b3a'],
    'dust': ['#8a7690', '#c9bcc4', '#fff6e6'],
    'gold': ['#a8642f', '#ffb04a', '#ffe37a'],
}


def rgba(hex_: str, a: int = 255) -> tuple:
    return (int(hex_[1:3], 16), int(hex_[3:5], 16), int(hex_[5:7], 16), a)


class Frame:
    """One frame as palette indices: 0 is empty, 1..n index the ramp (dark to bright)."""

    def __init__(self, w: int, h: int):
        self.w, self.h = w, h
        self.im = Image.new('L', (w, h), 0)
        self.d = ImageDraw.Draw(self.im)

    def disc(self, x: float, y: float, r: float, c: int) -> None:
        if r >= 0.5:
            self.d.ellipse((round(x - r), round(y - r), round(x + r), round(y + r)), fill=c)
        else:
            self.d.point((round(x), round(y)), fill=c)

    def line(self, x0: float, y0: float, x1: float, y1: float, c: int, width: int = 1) -> None:
        self.d.line((round(x0), round(y0), round(x1), round(y1)), fill=c, width=width)

    def ray(self, cx: float, cy: float, a: float, r0: float, r1: float, c: int, width: int = 1, squash: float = 1) -> None:
        self.line(cx + math.cos(a) * r0, cy + math.sin(a) * r0 * squash, cx + math.cos(a) * r1, cy + math.sin(a) * r1 * squash, c, width)

    def ellipse(self, cx: float, cy: float, rx: float, ry: float, c: int, width: int = 1, dash: tuple | None = None, turn: float = 0) -> None:
        """An ellipse outline. dash = (on, off) in steps of 1/96 of a turn; `turn` slides the dashes round."""
        n = 96
        for i in range(n):
            if dash and (i + round(turn * (dash[0] + dash[1]))) % (dash[0] + dash[1]) >= dash[0]:
                continue
            a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
            self.line(cx + math.cos(a0) * rx, cy + math.sin(a0) * ry, cx + math.cos(a1) * rx, cy + math.sin(a1) * ry, c, width)

    def render(self, ramp: list, outline: bool = True, alpha: int = 255) -> Image.Image:
        out = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        src, dst = self.im.load(), out.load()
        cols = [rgba(h, alpha) for h in ramp]
        for y in range(self.h):
            for x in range(self.w):
                v = src[x, y]
                if v:
                    dst[x, y] = cols[min(v, len(cols)) - 1]
                elif outline and any(0 <= x + dx < self.w and 0 <= y + dy < self.h and src[x + dx, y + dy]
                                     for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    dst[x, y] = INK
        return out


def sheet(frames: list, columns: int) -> Image.Image:
    w, h = frames[0].size
    rows = math.ceil(len(frames) / columns)
    im = Image.new('RGBA', (w * columns, h * rows), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        im.paste(f, ((i % columns) * w, (i // columns) * h))
    return im


def warn(rx: int, ry: int, w: int, h: int) -> list:
    """A warning ring on the ground where a hit will land: a dashed ellipse whose dashes run round, six frames."""
    out = []
    for t in range(6):
        f = Frame(w, h)
        f.ellipse(w / 2, h / 2, rx, ry, 3 if t % 3 == 0 else 2, 2, (8, 4), t / 6)
        # a sparse fill so the danger zone reads as an area and not just an edge
        for y in range(h):
            for x in range(w):
                inside = ((x - w / 2) / (rx - 3)) ** 2 + ((y - h / 2) / (ry - 3)) ** 2 < 1
                if inside and (x + 2 * y + t) % 6 == 0 and y % 2 == 0:
                    f.d.point((x, y), fill=1)
        out.append(f.render(RAMPS['warn'], outline=False, alpha=235))
    return out


def shadow() -> list:
    f = Frame(12, 6)
    f.d.ellipse((1, 1, 10, 4), fill=1)
    return [f.render(['#000000'], outline=False, alpha=90)]


def entry(file: str, frames: list, columns: int, fps: int, loop: bool, anchor: list, layer: str, note: str) -> dict:
    w, h = frames[0].size
    sheet(frames, columns).save(OUT / file)
    return {'file': f'fx/{file}', 'frameWidth': w, 'frameHeight': h, 'frames': len(frames), 'columns': columns, 'fps': fps,
            'loop': loop, 'anchor': anchor, 'layer': layer, 'note': note}


def main() -> None:
    made = {}
    made['warn-ring-large'] = entry('warn-ring-large.png', warn(34, 17, 76, 42), 6, 12, True, [38, 21], 'behind',
                                    'Warning on the ground where a slam will land (radius 34). Anchor = its centre. Drawn by scripts/hitfx.py.')
    made['warn-ring-small'] = entry('warn-ring-small.png', warn(18, 9, 42, 24), 6, 12, True, [21, 12], 'behind',
                                    'Warning on the ground where a glob will land (radius 18). Anchor = its centre. Drawn by scripts/hitfx.py.')
    made['warn-ring-mid'] = entry('warn-ring-mid.png', warn(30, 15, 68, 38), 6, 12, True, [34, 19], 'behind',
                                  "Warning on the ground where a boss's boulder will land (radius 30). Anchor = its centre. Drawn by scripts/hitfx.py.")
    made['warn-ring-boss'] = entry('warn-ring-boss.png', warn(50, 25, 108, 58), 6, 12, True, [54, 29], 'behind',
                                   "Warning on the ground where a boss's slam or stomp will land (radius 50). Anchor = its centre. Drawn by scripts/hitfx.py.")
    made['spore-shadow'] = entry('spore-shadow.png', shadow(), 1, 1, True, [6, 3], 'behind', "The glob's shadow on the ground. Drawn by scripts/hitfx.py.")

    path = OUT / 'effects.json'
    data = json.loads(path.read_text())
    data['effects'].update(made)
    path.write_text(json.dumps(data, indent=1) + '\n')
    print(f'wrote {len(made)} sheets to {OUT.relative_to(ROOT)} and listed them in effects.json')


if __name__ == '__main__':
    main()
