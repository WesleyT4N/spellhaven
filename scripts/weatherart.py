#!/usr/bin/env python3
"""Draw the stormglass, the brass machine beside the tower that takes in spells and makes tomorrow's weather:

    assets/props/stormglass.png     its drum, the plate on top, and the brass hoop that holds the glass

    python3 scripts/weatherart.py   # or: npm run weatherart

The picture is made for its model (`stormglass()` in art-src/models/models.ts), which wraps it round a drum, so it is
drawn as a plain cylinder seen from above: the plate is an oval 52 wide and 40 deep, the drum 22 high. The glass and
the little sky in it are not here: the stage draws those as see-through toon shapes (src/scenes/weatherFx.ts).
Drawn by code, not generated. Needs Pillow.
"""
import math
from pathlib import Path

from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "assets" / "props" / "stormglass.png"
W, H, CX, FOOT = 64, 100, 32, 94
RX, RY, TALL = 26, 20, 22           # the drum: half its width, half its depth, its height
LOW, TOP = FOOT - RY, FOOT - RY - TALL  # the rows of the middle of its foot and of its plate

BRASS = ["4a2a1c", "7a4a24", "a8692c", "d1913a", "eebb58", "ffe39a"]
ENAMEL = ["17213c", "1f3354", "28486c", "336284", "4a859c"]
PLATE = ["1b1a33", "272747", "34365c"]
STAR = "ffe9b0"


def rgb(h: str) -> tuple[int, int, int, int]:
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255


im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
px = im.load()


def shade(ramp: list[str], k: float, x: int, y: int) -> tuple[int, int, int, int]:
    """A colour of the ramp for a light of 0 to 1, with a checker between two neighbours where it falls between them."""
    v = max(0.0, min(0.999, k)) * len(ramp)
    i = int(v)
    if v - i > 0.72 and (x + y) % 2 == 0 and i + 1 < len(ramp):
        i += 1
    return rgb(ramp[i])


def light(u: float) -> float:
    """How bright the drum is across its width, u from -1 to 1: lit from the left, with a bright stripe."""
    return 0.62 - 0.42 * u - 0.35 * u * u + 0.42 * math.exp(-((u + 0.45) / 0.13) ** 2)


# the drum: brass bands at its foot and under its plate, dark enamel between with a row of rivets
for x in range(W):
    u = (x + 0.5 - CX) / RX
    if abs(u) >= 1:
        continue
    drop = RY * math.sqrt(1 - u * u)
    for y in range(TOP, H):
        h = LOW + drop - (y + 0.5)              # height of this pixel up the drum's side
        if h < 0 or h > TALL:
            continue
        if h < 4 or h > TALL - 3.4:
            edge = 0.16 if (h > TALL - 1.2 or 3 <= h < 4) else -0.14 if h < 1 else 0
            px[x, y] = shade(BRASS, light(u) + edge, x, y)
        else:
            px[x, y] = shade(ENAMEL, light(u) * 0.85 + (0.12 if h > TALL - 5 else 0), x, y)
# rivets and little stars round the enamel
for i, a in enumerate(range(18, 170, 16)):
    u = -math.cos(math.radians(a))
    x, y = int(CX + RX * u), int(LOW + RY * math.sqrt(1 - u * u) - 11.5)
    if i % 2 == 0:
        px[x, y] = rgb(STAR)
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            px[x + dx, y + dy] = rgb(BRASS[3])
    else:
        px[x, y] = rgb(BRASS[4])

# the plate: a brass rim round a dark dish
for y in range(H):
    for x in range(W):
        d = math.hypot((x + 0.5 - CX) / RX, (y + 0.5 - TOP) / RY)
        if d > 1:
            continue
        if d > 0.8:
            a = math.atan2(y - TOP, x - CX)
            px[x, y] = shade(BRASS, 0.62 - 0.3 * math.cos(a - math.radians(50)) + (0.12 if d > 0.93 else 0), x, y)
        else:
            px[x, y] = shade(PLATE, 0.2 + 0.6 * d * (0.5 + 0.5 * (y - TOP) / RY), x, y)

# the hoop over the glass, standing upright across the middle of the plate, and the finial it carries
R = 22.5
for y in range(0, TOP + 1):
    for x in range(W):
        d = math.hypot(x + 0.5 - CX, y + 0.5 - (TOP + 0.5))
        if R - 1.6 <= d <= R + 0.6:
            px[x, y] = shade(BRASS, 0.75 - 0.014 * (x - 8), x, y)
TIP = ["..4..", ".454.", "45543", ".343.", "..3..", ".232."]
for j, row in enumerate(TIP):
    for i, ch in enumerate(row):
        if ch != ".":
            px[CX - 3 + i, TOP - int(R) - len(TIP) + j] = rgb(BRASS[int(ch)])

im.save(OUT)
print(OUT.name, im.size, "hoop top row", TOP - int(R) - len(TIP))
