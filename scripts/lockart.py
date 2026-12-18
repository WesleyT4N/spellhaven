#!/usr/bin/env python3
"""Draws the aim lock's art: the mark under a locked target, the touch button and the key hint.

usage: python3 scripts/lockart.py        (needs Pillow)

- assets/fx/lock-on.png, listed in assets/fx/effects.json: a gold ring of four arcs on the ground under the
  target, closing in and turning. Eight frames, looping.
- assets/ui/kit/touch_lock.png and touch_lock_on.png: the cream and the lit yellow round touch buttons with a
  crosshair on them (the rune buttons' faces, so the sizes match).
- assets/ui/kit/key_lock.png: the 11px crosshair for the keyboard hints, cream with an ink outline like the others.

Stand-ins drawn by code in the Inkwell palette, like scripts/hitfx.py, whose frame tools this uses.
"""
import json
import math
from pathlib import Path
from PIL import Image

from hitfx import Frame, RAMPS, entry

ROOT = Path(__file__).resolve().parent.parent
FX = ROOT / 'assets' / 'fx'
KIT = ROOT / 'assets' / 'ui' / 'kit'
INK = (0, 0, 0, 255)
CREAM = (255, 246, 230, 255)


def ring() -> list:
    """Four arcs round the target's feet, 52x30: they start wide, close in, and turn an eighth of a turn a loop."""
    out = []
    n = 8
    for t in range(n):
        f = Frame(52, 30)
        squeeze = [4, 2, 0, 0, 0, 0, 1, 2][t]
        rx, ry = 19 + squeeze, 9 + squeeze / 2
        turn = t / n * (math.tau / 4)
        for q in range(4):
            a0 = q * math.tau / 4 + turn + 0.25
            steps = 10
            for i in range(steps):
                b0 = a0 + (math.tau / 4 - 0.5) * i / steps
                b1 = a0 + (math.tau / 4 - 0.5) * (i + 1) / steps
                f.line(26 + math.cos(b0) * rx, 15 + math.sin(b0) * ry, 26 + math.cos(b1) * rx, 15 + math.sin(b1) * ry, 3, 3)
        out.append(f.render(RAMPS['gold']))
    # a darker pass under the bright one would be lost on grass: the ink outline carries it
    return out


def crosshair(colour: tuple, ink: tuple | None, scale: int = 1) -> Image.Image:
    """A ring with a dot in the middle and four ticks pointing out. With `ink`, it gets a 1px outline."""
    s = 11
    f = Frame(s, s)
    c = s // 2
    f.d.ellipse((c - 3, c - 3, c + 3, c + 3), outline=1)
    for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
        f.line(c + dx * 3, c + dy * 3, c + dx * 5, c + dy * 5, 1)
    f.d.point((c, c), fill=1)
    im = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    src, dst = f.im.load(), im.load()
    for y in range(s):
        for x in range(s):
            if src[x, y]:
                dst[x, y] = colour
            elif ink and any(0 <= x + dx < s and 0 <= y + dy < s and src[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                dst[x, y] = ink
    return im.resize((s * scale, s * scale), Image.NEAREST) if scale > 1 else im


def buttons() -> None:
    mark = crosshair(INK, None, 2)
    for face, name in (('touch_rune', 'touch_lock'), ('touch_rune_on', 'touch_lock_on')):
        im = Image.open(KIT / f'{face}.png').convert('RGBA')
        r = im.width // 2  # the face's radius: the 22px mark sits on its middle
        im.alpha_composite(mark, (r - 11 + 1, r - 11 + 1))
        im.save(KIT / f'{name}.png')
    crosshair(CREAM, INK).save(KIT / 'key_lock.png')


def main() -> None:
    made = {'lock-on': entry('lock-on.png', ring(), 8, 12, True, [26, 15], 'behind',
                             'The mark on the ground under the target of the aim lock. Anchor = its feet. Drawn by scripts/lockart.py.')}
    path = FX / 'effects.json'
    data = json.loads(path.read_text())
    data['effects'].update(made)
    path.write_text(json.dumps(data, indent=1) + '\n')
    buttons()
    print('lock art written')


if __name__ == '__main__':
    main()
