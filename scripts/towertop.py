#!/usr/bin/env python3
"""Builds the art of the tower's top floor, the room the stormglass stands in.

    python3 scripts/towertop.py   # or: npm run towertop        (needs Pillow)

- assets/props/tower-top-room.png: the whole room as one picture (288x288), laid out as scripts/tower.py lays out the
  tower's room (the same model wears both): dark blue boards with a brass star set into them under the stormglass, the
  brick wall behind, the tops of the other walls, and dark outside. There is no doorway: the stairs come up the floor.
- assets/props/tower-top-window.png: what the three tall windows of its back wall show, over the hills to the sea. One
  picture of all three (200x56), clear between them, for each time of day (left to right: dawn, day, dusk, night) and
  each sky (top to bottom: clear, rain, fog, storm).
- assets/props/tower-top-rain.png: the rain running down those panes, four frames side by side.
- assets/props/tower-stairs.png, stair-hatch.png, telescope.png, star-globe.png, star-desk.png, upgrade-vane.png: the
  PixelLab pictures in art-src/tower-top/, trimmed.
The room, the windows and the rain are drawn here by code, not generated.
"""
import math
import random
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC, TOWER, PROPS = ROOT / 'art-src' / 'tower-top', ROOT / 'art-src' / 'tower', ROOT / 'assets' / 'props'
INK = (0, 0, 0, 255)

# The room. These numbers are mirrored in src/game/areas/towerTop.ts.
W, H = 288, 288
X0, Y0, X1, Y1 = 32, 64, 256, 264  # the floor
WALL, SIDE = 64, 6
STAR = (150, 142)  # the middle of the star in the floor, under the stormglass
STAR_R = 58

BRASS = [(106, 61, 31), (168, 105, 44), (222, 160, 72), (255, 220, 140)]


def rgb(h: str) -> tuple[int, int, int]:
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def dark(c, k: float):
    return int(c[0] * k), int(c[1] * k), int(c[2] * k), 255


def room() -> None:
    plank = Image.open(TOWER / 'planks.png').convert('RGBA').load()
    brick = Image.open(TOWER / 'wall.png').convert('RGBA').crop((0, 0, 64, 32)).load()
    out = Image.new('RGBA', (W, H), INK)
    px = out.load()
    cx = (X0 + X1) / 2
    top, rim = (96, 84, 110, 255), (58, 48, 70, 255)

    def board(x: int, y: int):
        # the tower's boards, stained dark blue: their light keeps the grain
        r, g, b, _ = plank[x % 32, y % 32]
        v = (r * 0.5 + g * 0.35 + b * 0.15) / 255
        return int(28 + v * 86), int(30 + v * 100), int(58 + v * 122), 255

    def inlay(x: int, y: int):
        """The brass star in the floor: two rings, eight points and ticks between the rings. None where there is board."""
        dx, dy = x + 0.5 - STAR[0], y + 0.5 - STAR[1]
        d, a = math.hypot(dx, dy), math.atan2(dy, dx)
        lit = BRASS[2] if dx + dy < 0 else BRASS[1]
        if abs(d - STAR_R) < 1.6:
            return BRASS[3] if abs(d - STAR_R) < 0.6 and dx + dy < 0 else lit
        if abs(d - (STAR_R - 9)) < 0.8:
            return BRASS[1]
        if STAR_R - 7 < d < STAR_R - 3 and abs(((a / (math.pi / 12)) + 0.5) % 1 - 0.5) * d * math.pi / 12 < 0.9:
            return BRASS[2]
        if d < STAR_R - 9:
            # eight long points: each a thin kite, one half lit
            turn = (a / (math.pi / 4) + 0.5) % 2
            long = turn < 1
            reach = STAR_R - 11 if long else STAR_R - 24
            off = (((a / (math.pi / 4)) + 0.5) % 1 - 0.5) * (math.pi / 4)
            wide = 7.5 * (1 - d / reach) if d < reach else 0
            if abs(math.sin(off) * d) < wide:
                return BRASS[2] if off < 0 else BRASS[0]
        return None

    for y in range(H):
        for x in range(W):
            if X0 <= x < X1 and Y0 <= y < Y1:
                star = inlay(x, y)
                c = (*star, 255) if star else board(x, y)
                px[x, y] = dark(c, 0.72) if y < Y0 + 7 else c
            elif X0 <= x < X1 and Y0 - WALL <= y < Y0:
                c = brick[(x - X0) % 64, (y - Y0 + WALL) % 32]
                px[x, y] = dark(c, 1 - 0.18 * (abs(x + 0.5 - cx) / (cx - X0)) ** 2)
            elif (X0 - SIDE <= x < X0 or X1 <= x < X1 + SIDE) and y < Y1 + SIDE or (Y1 <= y < Y1 + SIDE and X0 - SIDE <= x < X1 + SIDE):
                px[x, y] = rim if x in (X0 - SIDE, X1 + SIDE - 1) or y == Y1 + SIDE - 1 else top
    for x in range(X0, X1):
        px[x, Y0 - 4], px[x, Y0 - 3] = (*BRASS[2], 255), (*BRASS[1], 255)
        px[x, Y0 - 2], px[x, Y0 - 1] = (*BRASS[0], 255), INK
        px[x, Y0 - WALL] = INK
    for y in range(0, Y1):
        px[X0 - 1, y] = px[X1, y] = INK
    for x in range(X0 - 1, X1 + 1):
        px[x, Y1] = INK
    out.save(PROPS / 'tower-top-room.png')


# The windows: where each one's glass is in the 200x56 picture (left, right, how high its arch starts), the middle one widest.
VIEW_W, VIEW_H = 200, 56
PANES = [(8, 56), (68, 132), (144, 192)]
SILL, FRAME = 51, 3
TIMES = ['dawn', 'day', 'dusk', 'night']
WEATHER = ['clear', 'rain', 'fog', 'storm']
SKY = {
    ('clear', 'dawn'): ['7e8acc', 'a890c4', 'd696aa', 'ffbe8c', 'ffe0a0'],
    ('clear', 'day'): ['4f9ade', '6ab4e8', '8ec8f0', 'b2dcf6', 'd6eef8'],
    ('clear', 'dusk'): ['4a3c88', '7a4488', 'b85080', 'e86e54', 'ffaa50'],
    ('clear', 'night'): ['0e1538', '141e4c', '1c2a60', '263874', '344a88'],
    ('rain', 'dawn'): ['6c7494', '7c80a0', '9088a4', 'a694a6', 'b8a4a8'],
    ('rain', 'day'): ['62748e', '728699', '8496a8', '98a8b6', 'aebac4'],
    ('rain', 'dusk'): ['3e3c60', '504868', '685470', '7e6276', '92727c'],
    ('rain', 'night'): ['0e1226', '141a32', '1a223e', '222c4a', '2c3856'],
    ('fog', 'dawn'): ['b4a8bc', 'beb0c0', 'ccbcc4', 'd8c8c8', 'e2d4cc'],
    ('fog', 'day'): ['b0bec8', 'bac8d0', 'c6d2d8', 'd2dce0', 'dce4e6'],
    ('fog', 'dusk'): ['74688a', '80708e', '8e7a92', '9c8698', 'a8929c'],
    ('fog', 'night'): ['262e48', '2c3550', '333d5a', '3b4664', '43506e'],
    ('storm', 'dawn'): ['34344e', '403e58', '504a64', '625670', '74647a'],
    ('storm', 'day'): ['2e3a50', '3a485e', '48586c', '5a6a7c', '6e7e8c'],
    ('storm', 'dusk'): ['221e3a', '2e2646', '3c3052', '4e3c5c', '604a66'],
    ('storm', 'night'): ['070a18', '0c1022', '12182e', '18203a', '202a46'],
}
# far hills, near woods, the sea, roofs: at noon under a clear sky
LAND = {'far': '5e88a4', 'near': '3a7a52', 'woods': '24583e', 'sea': '3c7cc0', 'wall': 'e2c49a', 'roof': 'a8543e'}
LIGHT = {'dawn': (0.86, 0.74, 0.8), 'day': (1, 1, 1), 'dusk': (0.66, 0.46, 0.56), 'night': (0.2, 0.24, 0.42)}
GREY = {'clear': 0, 'rain': 0.4, 'fog': 0.3, 'storm': 0.45}
HAZE = {'clear': {'far': 0.12, 'near': 0}, 'rain': {'far': 0.45, 'near': 0.16}, 'fog': {'far': 0.93, 'near': 0.7}, 'storm': {'far': 0.4, 'near': 0.1}}


def glass(x: int, y: int) -> int:
    """0 outside a window, 1 on its frame or a bar, 2 on glass."""
    for x0, x1 in PANES:
        half, mid = (x1 - x0) / 2, (x0 + x1) / 2
        rise = half * 0.42  # a low arch
        dx = (x + 0.5 - mid) / half
        if abs(dx) >= 1 or y >= SILL + FRAME:
            continue
        top = 3 + rise * (1 - math.sqrt(1 - dx * dx))
        if y < top:
            continue
        inner = (x + 0.5 - mid) / (half - FRAME)
        if abs(inner) >= 1 or y >= SILL or y < 3 + FRAME + rise * (1 - math.sqrt(1 - inner * inner)):
            return 1
        # one bar up the middle (two in the wide window) and one across
        bars = [mid] if x1 - x0 < 60 else [mid - half / 3, mid + half / 3]
        if any(abs(x + 0.5 - b) < 1 for b in bars) or y == 21:
            return 1
        return 2
    return 0


def view(sky: str, time: str) -> Image.Image:
    im = Image.new('RGBA', (VIEW_W, VIEW_H), (0, 0, 0, 0))
    px = im.load()
    bands = [rgb(c) for c in SKY[sky, time]]
    horizon = 34
    rng = random.Random(11)
    stars = {(rng.randrange(VIEW_W), rng.randrange(4, 28)) for _ in range(60)}
    far = lambda x: 31 - 4 * math.sin(x / 23 + 1) - 2.2 * math.sin(x / 9.0)
    near = lambda x: 39 - 2.6 * math.sin(x / 31 + 2.4) - 1.2 * math.sin(x / 11)
    woods = lambda x: 46 - 1.6 * math.sin(x / 17) - (3 - abs(x % 7 - 3)) * 0.9
    lum = LIGHT[time]

    def land(name: str, x: int, y: int):
        c = [v * l for v, l in zip(rgb(LAND[name]), lum)]
        g = sum(c) / 3 * (0.75 if sky == 'storm' else 0.9)
        c = [v + (g - v) * GREY[sky] for v in c]
        k = HAZE[sky]['far' if name in ('far', 'sea') else 'near']
        air = bands[4]
        return tuple(int(v + (a - v) * k) for v, a in zip(c, air))

    # puffs of cloud: a few small ones on a clear day, a lid of them in rain and storm
    clouds = []
    if sky == 'clear' and time != 'night':
        clouds = [(30, 14, 9, 2.6), (37, 12, 6, 3), (112, 17, 10, 2.4), (105, 15, 6, 3), (170, 12, 8, 2.6)]
    elif sky in ('rain', 'storm'):
        clouds = [(i * 15 + rng.random() * 9, 5 + rng.random() * 9, 13 + rng.random() * 6, 4.5 + rng.random() * 2.5) for i in range(15)]
    for y in range(VIEW_H):
        for x in range(VIEW_W):
            g = glass(x, y)
            if g == 0:
                continue
            if g == 1:
                # the frame: brass-edged wood, lit from the top left
                near_glass = any(glass(x + dx, y + dy) == 2 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
                outer = any(glass(x + dx, y + dy) == 0 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
                px[x, y] = INK if outer else (*BRASS[1], 255) if near_glass and (glass(x + 1, y) == 2 or glass(x, y + 1) == 2) else (*BRASS[0], 255)
                continue
            v = max(0.0, min(3.999, (y - 4) / (horizon - 4) * 4))
            i = int(v)
            f = v - i
            up = f > 0.75 or (f > 0.45 and (x + y) % 2 == 0)
            c = bands[min(4, i + 1)] if up else bands[i]
            if sky == 'clear' and time == 'night':
                if (x, y) in stars:
                    c = (255, 246, 214) if (x * 7 + y) % 3 else (170, 186, 236)
                d = math.hypot(x - 157, y - 15)
                if d < 5.4 and math.hypot(x - 159.6, y - 13.6) > 4.6:
                    c = (255, 244, 208)
            if sky == 'clear' and time in ('dawn', 'dusk'):
                sun = (34, 29) if time == 'dawn' else (166, 29)
                if math.hypot(x - sun[0], y - sun[1]) < 6.5:
                    c = (255, 250, 214) if time == 'dawn' else (255, 226, 130)
            for cx, cy, rx, ry in clouds:
                e = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2
                if e < 1:
                    base = (255, 250, 244) if sky == 'clear' and time == 'day' else bands[4] if sky == 'clear' else bands[0]
                    k = 0.92 if sky == 'clear' else 0.7
                    lower = y > cy + ry * 0.2
                    c = tuple(int(b * (0.92 if lower else 1)) for b in base) if sky == 'clear' else tuple(int(b * (k if lower else 1.12)) for b in base)
            if y >= far(x):
                c = land('far', x, y)
            if y >= horizon and x > 128:
                c = land('sea', x, y)
                if sky != 'fog' and (x * 3 + y * 5) % 17 == 0:
                    c = tuple(min(255, int(v * 1.25)) for v in c)
            if y >= near(x):
                c = land('near', x, y)
                if (x * 5 + y * 3) % 13 == 0:
                    c = tuple(int(v * 0.88) for v in c)
            # the town, small and far down, in the middle window
            for hx, hy, hw in ((84, 41, 7), (93, 43, 6), (101, 40, 8), (112, 43, 6)):
                if hx <= x < hx + hw and hy <= y < hy + 4:
                    c = land('wall', x, y)
                    if x == hx + hw // 2 and hy + 1 <= y < hy + 3:
                        lit = time in ('dusk', 'night')
                        c = (255, 208, 110) if lit and sky != 'fog' else land('woods', x, y)
                if hy - 3 <= y < hy and hx - 1 + (hy - 1 - y) <= x < hx + hw + 1 - (hy - 1 - y):
                    c = land('roof', x, y)
            if y >= woods(x):
                c = land('woods', x, y)
                if (x + y * 3) % 5 == 0:
                    c = tuple(int(v * 0.82) for v in c)
            px[x, y] = (*c, 255)
    # a glint across each window's top corner
    for x0, x1 in PANES:
        for i in range(9):
            for w in (0, 1, 4):
                x, y = x0 + 8 + i + w, 18 - i
                if glass(x, y) == 2:
                    r, g, b, _ = px[x, y]
                    px[x, y] = (min(255, r + 26), min(255, g + 26), min(255, b + 28), 255)
    return im


def windows() -> None:
    sheet = Image.new('RGBA', (VIEW_W * len(TIMES), VIEW_H * len(WEATHER)))
    for r, sky in enumerate(WEATHER):
        for i, time in enumerate(TIMES):
            sheet.paste(view(sky, time), (i * VIEW_W, r * VIEW_H))
    sheet.save(PROPS / 'tower-top-window.png')


def rain() -> None:
    """Drops running down the panes: each frame the same streaks a step lower, so the four go round without a jump."""
    frames, fall = 4, 16
    sheet = Image.new('RGBA', (VIEW_W * frames, VIEW_H))
    px = sheet.load()
    rng = random.Random(5)
    drops = [(rng.randrange(VIEW_W), rng.randrange(fall), rng.randrange(3, 7)) for _ in range(150)]
    for f in range(frames):
        for x, y0, long in drops:
            for n in range(-1, VIEW_H // fall + 1):
                for i in range(long):
                    y = y0 + n * fall + f * fall // frames + i
                    if 0 <= y < VIEW_H and (x + n * 5) % 3 and glass(x, y) == 2:
                        px[f * VIEW_W + x, y] = (206, 226, 246, 190 if i == long - 1 else 95)
    sheet.save(PROPS / 'tower-top-rain.png')


def furnishings() -> None:
    for src, name in (('stairs', 'tower-stairs'), ('hatch', 'stair-hatch'), ('telescope', 'telescope'), ('globe', 'star-globe'), ('desk', 'star-desk'), ('vane', 'upgrade-vane')):
        im = Image.open(SRC / f'{src}.png').convert('RGBA')
        im = im.crop(im.getbbox())
        im.save(PROPS / f'{name}.png')
        print(name, im.size)


if __name__ == '__main__':
    room()
    windows()
    rain()
    furnishings()
    print("wrote the tower's top floor")
