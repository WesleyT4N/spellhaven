#!/usr/bin/env python3
"""Draws the hit-feel effect sheets in assets/fx/ and lists them in assets/fx/effects.json.

usage: python3 scripts/hitfx.py        (needs Pillow)

These are the small effects a fight needs: impact sparks (one per element, plus a tick for light hits), the
ground ring under a big hit, the puff when a monster dies, the warning rings under a wind-up, the Capling's glob
and its shadow, and the "!" over a monster that has noticed someone. They follow Spell VS Steel's effect rules
(docs/FX.md there): frame 0 of an impact is the hit frame, the brightest and biggest; solid pixels come from one
palette (Inkwell here); and every shape gets a 1px black outline like the characters.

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


def spark(el: str, seed: int) -> list:
    """An impact spark, 48x48, six frames. Frame 0 is the hit frame: a full bright star. Then it flies apart."""
    rng = random.Random(seed)
    n = 8
    angles = [i / n * math.tau + rng.uniform(-0.18, 0.18) for i in range(n)]
    lens = [rng.uniform(0.8, 1.15) for _ in range(n)]
    bits = [(rng.uniform(0, math.tau), rng.uniform(0.6, 1.1)) for _ in range(6)]
    out = []
    C = 24
    for t in range(6):
        f = Frame(48, 48)
        if t == 0:
            for a, k in zip(angles, lens):
                f.ray(C, C, a, 0, 14 * k, 2, 3)
            for a, k in zip(angles, lens):
                f.ray(C, C, a, 0, 11 * k, 3, 1)
            f.disc(C, C, 6, 3)
        else:
            # streaks fly out and shorten; the colour cools as they go
            r0 = 6 + t * 3.6
            length = max(1.5, 9 - t * 1.9)
            col = 3 if t <= 2 else 2 if t <= 3 else 1
            for i, (a, k) in enumerate(zip(angles, lens)):
                if t >= 4 and i % 2:
                    continue
                if el == 'wind':
                    # wind curls: each streak bends round the centre
                    a2 = a + 0.25 * t
                    f.ray(C, C, a2, r0 * k * 0.8, (r0 + length) * k * 0.8, col, 2 if t <= 2 else 1)
                    f.ray(C, C, a2 + 0.3, (r0 + length) * k * 0.8, (r0 + length + 2) * k * 0.8, col, 1)
                else:
                    f.ray(C, C, a, r0 * k, (r0 + length) * k, col, 2 if t <= 2 else 1)
            if t <= 2:
                f.ellipse(C, C, 5 + t * 3.5, 5 + t * 3.5, 2 if t == 1 else 1, 2 if t == 1 else 1)
                f.disc(C, C, 4 - t * 1.5, 3)
            # element bits: embers rise, drops and chunks fall, force and wind just scatter
            for a, k in bits:
                d = (5 + t * 3.4) * k
                x, y = C + math.cos(a) * d, C + math.sin(a) * d
                if el == 'fire':
                    y -= t * t * 0.5
                elif el in ('water', 'earth'):
                    y += t * t * 0.45
                size = {'earth': 1.4, 'water': 1.0, 'fire': 0.8}.get(el, 0.6) * (1 if t <= 3 else 0.5)
                if t <= 4 or el in ('fire', 'water', 'earth'):
                    f.disc(x, y, size, 3 if t <= 1 else 2 if t <= 3 else 1)
        out.append(f.render(RAMPS[el]))
    return out


def light() -> list:
    """The tick for a light hit, 24x24, four frames."""
    out = []
    C = 12
    for t in range(4):
        f = Frame(24, 24)
        for i in range(4):
            a = i / 4 * math.tau + math.pi / 4
            if t == 0:
                f.ray(C, C, a, 0, 7, 3, 1)
            else:
                f.ray(C, C, a, 3 + t * 2, 6 + t * 1.6, 3 if t == 1 else 2, 1)
        if t == 0:
            f.disc(C, C, 2.6, 3)
        elif t == 1:
            f.disc(C, C, 1, 3)
        out.append(f.render(RAMPS['force']))
    return out


def ring() -> list:
    """The ground ring under a big hit, 88x48, six frames: a squashed circle running outward."""
    out = []
    for t in range(6):
        f = Frame(88, 48)
        r = 9 + t * 6.2
        f.ellipse(44, 24, r, r * 0.5, 3 if t <= 1 else 2 if t <= 3 else 1, 3 if t <= 1 else 2 if t <= 3 else 1,
                  None if t <= 2 else (5, 3) if t <= 4 else (3, 5))
        out.append(f.render(RAMPS['force']))
    return out


def puff() -> list:
    """The puff a monster leaves when it dies, 56x56, eight frames: dust balls spread, rise and shrink."""
    rng = random.Random(7)
    balls = [(rng.uniform(0, math.tau), rng.uniform(0.5, 1.0), rng.uniform(4.5, 7.5)) for _ in range(7)]
    out = []
    for t in range(8):
        f = Frame(56, 56)
        k = t / 7
        for a, sp, size in balls:
            d = (4 + 17 * (1 - (1 - k) ** 2)) * sp
            x, y = 28 + math.cos(a) * d, 34 + math.sin(a) * d * 0.6 - k * 10
            r = size * (1 - k ** 1.6)
            if r < 0.5:
                continue
            f.disc(x, y, r, 1 if k > 0.6 else 2)
            if r > 2.5 and k < 0.6:
                f.disc(x - r * 0.3, y - r * 0.3, r * 0.45, 3)
        if t == 0:
            f.disc(28, 32, 9, 3)
        out.append(f.render(RAMPS['dust']))
    return out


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


def spore() -> list:
    """The Capling's glob, 16x16, four frames: it wobbles as it flies."""
    out = []
    for t in range(4):
        f = Frame(16, 16)
        sx, sy = [(4.5, 4.5), (5, 4), (4.5, 4.5), (4, 5)][t]
        f.d.ellipse((round(8 - sx), round(8 - sy), round(8 + sx), round(8 + sy)), fill=2)
        f.d.ellipse((round(8 - sx), round(8), round(8 + sx), round(8 + sy)), fill=1)
        f.disc(6.5, 6, 1, 3)
        out.append(f.render(RAMPS['earth']))
    return out


def shadow() -> list:
    f = Frame(12, 6)
    f.d.ellipse((1, 1, 10, 4), fill=1)
    return [f.render(['#000000'], outline=False, alpha=90)]


def notice() -> list:
    """The "!" over a monster that has seen someone, 16x22, six frames: it pops up and settles."""
    out = []
    for dy, tall in [(6, 6), (1, 11), (-1, 12), (1, 10), (0, 11), (0, 11)]:
        f = Frame(16, 22)
        top = 14 - tall + dy
        f.d.rectangle((7, top, 9, top + tall - 4), fill=3)
        f.d.rectangle((7, top + tall - 2, 9, top + tall), fill=3)
        f.d.point((9, top + tall - 4), fill=2)
        out.append(f.render(RAMPS['gold']))
    return out


def entry(file: str, frames: list, columns: int, fps: int, loop: bool, anchor: list, layer: str, note: str) -> dict:
    w, h = frames[0].size
    sheet(frames, columns).save(OUT / file)
    return {'file': f'fx/{file}', 'frameWidth': w, 'frameHeight': h, 'frames': len(frames), 'columns': columns, 'fps': fps,
            'loop': loop, 'anchor': anchor, 'layer': layer, 'note': note}


def main() -> None:
    made = {}
    for i, el in enumerate(['force', 'fire', 'water', 'earth', 'wind']):
        made[f'hit-spark-{el}'] = entry(f'hit-spark-{el}.png', spark(el, 11 + i), 6, 20, False, [24, 24], 'front',
                                        f'Impact spark for a {el} hit. Anchor = hit point. Frame 0 is the hit frame. Drawn by scripts/hitfx.py.')
    made['hit-light'] = entry('hit-light.png', light(), 4, 20, False, [12, 12], 'front', 'Tick for a light hit. Anchor = hit point. Drawn by scripts/hitfx.py.')
    made['hit-ring'] = entry('hit-ring.png', ring(), 6, 20, False, [44, 24], 'behind', 'Ground ring under a big hit. Anchor = the feet of whoever was hit. Drawn by scripts/hitfx.py.')
    made['death-puff'] = entry('death-puff.png', puff(), 4, 14, False, [28, 40], 'front', 'Dust where a monster died. Anchor = its feet. Drawn by scripts/hitfx.py.')
    made['warn-ring-large'] = entry('warn-ring-large.png', warn(34, 17, 76, 42), 6, 12, True, [38, 21], 'behind',
                                    'Warning on the ground where a slam will land (radius 34). Anchor = its centre. Drawn by scripts/hitfx.py.')
    made['warn-ring-small'] = entry('warn-ring-small.png', warn(18, 9, 42, 24), 6, 12, True, [21, 12], 'behind',
                                    'Warning on the ground where a glob will land (radius 18). Anchor = its centre. Drawn by scripts/hitfx.py.')
    made['spore-shot'] = entry('spore-shot.png', spore(), 4, 12, True, [8, 8], 'front', "The Capling's glob in the air. Anchor = its centre. Drawn by scripts/hitfx.py.")
    made['spore-shadow'] = entry('spore-shadow.png', shadow(), 1, 1, True, [6, 3], 'behind', "The glob's shadow on the ground. Drawn by scripts/hitfx.py.")
    made['notice-mark'] = entry('notice-mark.png', notice(), 6, 16, False, [8, 22], 'front', 'The "!" over a monster that noticed someone. Anchor = just above its head. Drawn by scripts/hitfx.py.')

    path = OUT / 'effects.json'
    data = json.loads(path.read_text())
    data['effects'].update(made)
    path.write_text(json.dumps(data, indent=1) + '\n')
    print(f'wrote {len(made)} sheets to {OUT.relative_to(ROOT)} and listed them in effects.json')


if __name__ == '__main__':
    main()
