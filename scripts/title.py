#!/usr/bin/env python3
"""Builds the title screen's art in assets/ui/title/: the Spellhaven logo and the sparkle sheet.

usage: python3 scripts/title.py        (needs Pillow)

The logo is a hanging wooden inn sign with a glowing rune ring behind it. The game's name is hand-lettered: each letter is
a few brush strokes written out below, with a big capital, thick stems, thin joins, curled feet, a swirl on the S and a spiral on the n, and
four-point stars among them. They are filled from candle cream through gold to rose and orchid, inked, and ringed
with lilac and violet spell-light. shine.png is the letters alone in white, for the shimmer that sweeps over them. Two lit lanterns hang under it, ivy grows over its
corners and a cat sleeps on top. The smoke sheet is four 12px frames of a chimney puff. The sparkle sheet is four frames of a four-point
star, 11px cells, used for the twinkles on the logo and the fireflies over the town.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'ui' / 'title'
INK, NIGHT = (0, 0, 0), (22, 16, 48)
CREAM, GOLD, AMBER = (255, 246, 230), (255, 227, 122), (255, 176, 72)
VIOLET, DEEP, LILAC, CYAN = (124, 92, 214), (60, 40, 130), (196, 170, 255), (150, 240, 255)
WOOD, WOOD_D, WOOD_L = (104, 66, 46), (70, 42, 32), (146, 98, 62)
IRON = (96, 96, 120)
HONEY, EMBER, BARK = (255, 208, 112), (214, 112, 56), (52, 28, 22)
ROSE, ORCHID, SPELL_INK = (255, 168, 170), (206, 140, 232), (36, 20, 64)
LEAF, LEAF_D, LEAF_L = (74, 142, 78), (40, 92, 62), (132, 190, 98)
FUR, FUR_D = (232, 150, 84), (176, 96, 56)


def lerp(a, b, k):
    k = max(0, min(1, k))
    return tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))


def ramp(stops, k):
    for (k0, c0), (k1, c1) in zip(stops, stops[1:]):
        if k <= k1:
            return lerp(c0, c1, (k - k0) / (k1 - k0))
    return stops[-1][1]


def grow(mask, r):
    return mask.filter(ImageFilter.MaxFilter(r * 2 + 1))




def fill(mask, stops, bands=7, lit=CREAM):
    W, H = mask.size
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px, m = img.load(), mask.load()
    box = mask.getbbox()
    for x in range(W):
        for y in range(H):
            if m[x, y]:
                k = (y - box[1]) / max(1, box[3] - box[1] - 1)
                px[x, y] = ramp(stops, round(k * bands) / bands) + (255,)
                if lit and (y == 0 or not m[x, y - 1]):
                    px[x, y] = lit + (255,)
    return img


def layer(size, shape, colour, dx=0, dy=0):
    img = Image.new('RGBA', size, (0, 0, 0, 0))
    img.paste(Image.new('RGBA', size, colour + (255,)), (dx, dy), shape)
    return img




def stack(size, *parts):
    out = Image.new('RGBA', size, (0, 0, 0, 0))
    for p in parts:
        out = Image.alpha_composite(out, p)
    return out


def star(d, x, y, r, colour):
    for i in range(-r, r + 1):
        d.point((x + i, y), colour)
        d.point((x, y + i), colour)
        if abs(i) <= r // 2 and i:
            d.point((x + i, y - 1), colour); d.point((x + i, y + 1), colour)
            d.point((x - 1, y + i), colour); d.point((x + 1, y + i), colour)
    d.point((x, y), CREAM)






# --- the lettering -------------------------------------------------------------------------------------------
# Every letter is drawn by hand as brush strokes: a stroke is a curve (two points for a line, four for a bend)
# and the brush's radius at its start and end. Coordinates are pixels from the letter's left edge and up from
# the line it stands on. Thick downstrokes, thin joins, round ends, a curl where a stroke leaves the line.
T, M, F = 4.2, 3.0, 1.7   # brush radii: thick, middle, fine
CURL = lambda x: [((x, 3), (x, -2.5), (x + 5, -2), (x + 8, 2.5), T, F)]             # a stroke's foot curling away
FLAG = lambda x, y: [((x - 6, y - 2.5), (x - 3, y), (x - 1, y + 1), (x, y - 1), F, M)]  # the little lead-in at its top
ARCH = lambda x: [((x, 19), (x + 7, 33), (x + 22, 34), (x + 22, 17), F, T), ((x + 22, 17), (x + 22, 3), T, T)] + CURL(x + 22)
LETTERS = {
    'S': (40, [((33, 45), (30, 62), (5, 61), (6, 44), F, T), ((6, 44), (8, 29), (35, 33), (34, 14), T, T + 0.6),
               ((34, 14), (33, -5), (8, -4), (5, 12), T + 0.6, F), ((33, 45), (33, 45), T, T),
               ((5, 12), (-6, 22), (-10, 6), (-2, 4), M, F), ((-2, 4), (2, 3), (3, 8), (0, 9), F, F)]),
    'p': (33, FLAG(5, 30) + [((5, 30), (5, -17), T, T), ((0, -18), (11, -18), F, F),
               ((5, 22), (12, 35), (29, 32), (28, 14), F, T), ((28, 14), (27, -3), (13, -4), (6, 5), T, F)]),
    'e': (31, [((6, 15), (27, 18), F, M), ((27, 18), (28, 35), (4, 37), (4, 15), M, T), ((4, 15), (4, -5), (22, -4), (28, 7), T, F)]),
    'l': (16, FLAG(5, 54) + [((5, 54), (5, 3), T, T)] + CURL(5)),
    'L': (16, FLAG(5, 58) + [((5, 58), (5, 3), T, T)] + CURL(5)),
    'h': (37, FLAG(5, 56) + [((5, 56), (5, 0), T, T), ((0, 0), (11, 0), F, F)] + ARCH(5)),
    'a': (37, [((25, 23), (21, 35), (3, 35), (4, 14), F, T), ((4, 14), (5, -5), (21, -3), (26, 10), T, F), ((27, 31), (27, 3), T, T)] + CURL(27)),
    'v': (32, [((-1, 30), (8, 30), F, F), ((3, 30), (15, 1), T, M), ((15, 1), (28, 30), F, M), ((23, 30), (32, 31), F, F)]),
    'n': (37, FLAG(5, 30) + [((5, 30), (5, 0), T, T), ((0, 0), (11, 0), F, F), ((5, 19), (12, 33), (27, 34), (27, 17), F, T), ((27, 17), (27, 3), T, T),
               ((27, 3), (27, -8), (46, -8), (49, 5), T, F + 0.6), ((49, 5), (51, 17), (38, 19), (39, 9), F + 0.6, F - 0.4)]),
}
# the word, with how far each letter is nudged up or down so the line is not ruler-straight
WORD = [('S', 0), ('p', 1), ('e', -1), ('l', 0), ('L', 1), ('h', 0), ('a', -1), ('v', 1), ('e', 0), ('n', -1)]


def brush(d, stroke, ox, base):
    """Stamp round dabs along one stroke."""
    *pts, r0, r1 = stroke
    if len(pts) == 2:
        pts = [pts[0], pts[0], pts[1], pts[1]]
    n = 80
    for i in range(n + 1):
        t = i / n
        k = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3]
        x = ox + sum(k[j] * pts[j][0] for j in range(4))
        y = base - sum(k[j] * pts[j][1] for j in range(4))
        r = r0 + (r1 - r0) * t
        d.ellipse((x - r, y - r, x + r, y + r), fill=255)


def lettering():
    """The word as a 1-bit mask, cropped."""
    img = Image.new('L', (460, 120), 0)
    d = ImageDraw.Draw(img)
    d.fontmode = '1'
    x = 12
    for ch, lift in WORD:
        w, strokes = LETTERS[ch]
        for stroke in strokes:
            brush(d, stroke, x, 76 - lift)
        x += w + 5
    img = img.point(lambda v: 255 if v >= 128 else 0)
    return img.crop(img.getbbox())


def spark4(d, x, y, r, value=255):
    """A four-point star on a mask."""
    d.polygon((x, y - r, x + 1.2, y - 1.2, x + r, y, x + 1.2, y + 1.2, x, y + r, x - 1.2, y + 1.2, x - r, y, x - 1.2, y - 1.2), fill=value)


def logo():
    m = lettering()
    padx, top = 26, 34
    W, H = m.width + padx * 2, m.height + 82
    S = (W, H)
    plank = (4, top, W - 5, top + m.height + 18)
    cx, cy, r = W // 2, (plank[1] + plank[3]) // 2, (plank[3] - plank[1]) // 2 + 18

    # the rune ring, behind the sign: it shows above and below the plank
    ring = Image.new('RGBA', S, (0, 0, 0, 0))
    d = ImageDraw.Draw(ring)
    d.ellipse((cx - r - 1, cy - r - 1, cx + r + 1, cy + r + 1), outline=DEEP + (255,), width=4)
    d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=LILAC + (255,), width=2)
    d.ellipse((cx - r + 7, cy - r + 7, cx + r - 7, cy + r - 7), outline=VIOLET + (255,))
    for i in range(12):
        ang = i / 12 * math.tau + math.tau / 24
        x, y = cx + math.cos(ang) * (r - 3), cy + math.sin(ang) * (r - 3)
        d.rectangle((x - 3, y - 3, x + 3, y + 3), fill=NIGHT + (255,), outline=CYAN + (255,))
        d.point((x, y), CREAM + (255,))

    # the iron bar and chains
    sign = Image.new('RGBA', S, (0, 0, 0, 0))
    d = ImageDraw.Draw(sign)
    d.rectangle((14, 8, W - 15, 12), fill=INK); d.rectangle((15, 9, W - 16, 10), fill=IRON)
    for chx in (44, W - 45):
        for y in range(13, top, 4):
            d.rectangle((chx - 1, y, chx + 1, y + 2), outline=INK)
    # the plank
    x0, y0, x1, y1 = plank
    d.rounded_rectangle((x0 - 2, y0 - 2, x1 + 2, y1 + 4), 9, fill=INK)
    d.rounded_rectangle((x0, y0, x1, y1), 7, fill=WOOD)
    d.rounded_rectangle((x0, y0, x1, y0 + 3), 3, fill=WOOD_L)
    d.rectangle((x0 + 3, y1 - 4, x1 - 3, y1 - 1), fill=WOOD_D)
    for y in range(y0 + 10, y1 - 6, 9):  # wood grain
        for x in range(x0 + 8 + (y * 7) % 23, x1 - 16, 41):
            d.line((x, y, x + 10 + (x * y) % 9, y), fill=WOOD_D)
    for x, y in ((x0 + 5, y0 + 6), (x1 - 7, y0 + 6), (x0 + 5, y1 - 10), (x1 - 7, y1 - 10)):  # nails
        d.rectangle((x, y, x + 2, y + 2), fill=INK); d.point((x, y), (190, 190, 210))

    # the letters, glowing on the wood
    mm = Image.new('L', S, 0); mm.paste(m, (padx, top + 9))
    # magic in the letters: a star above the v, one riding the S's curl, one at the end of the n's spiral, and
    # a tiny one cut out of the S's belly
    md = ImageDraw.Draw(mm)
    lx0 = padx
    spark4(md, lx0 + 258, top + 16, 6); spark4(md, lx0 + 8, top + 22, 4); spark4(md, lx0 + m.width - 8, top + 22, 5)
    spark4(md, lx0 + 34, top + 52, 3, 0)
    out = stack(S, ring, sign, layer(S, grow(mm, 5), (58, 34, 92)), layer(S, grow(mm, 4), DEEP), layer(S, grow(mm, 3), VIOLET), layer(S, grow(mm, 2), LILAC),
                layer(S, grow(mm, 1), SPELL_INK, 0, 2), layer(S, grow(mm, 1), SPELL_INK),
                fill(mm, [(0, CREAM), (0.25, GOLD), (0.6, HONEY), (0.82, ROSE), (1, ORCHID)], 7))
    Image.composite(Image.new('RGBA', S, CREAM + (255,)), Image.new('RGBA', S, (0, 0, 0, 0)), mm).save(OUT / 'shine.png')
    d = ImageDraw.Draw(out)
    # two lit lanterns under the corners, each in a soft pool of light
    glow = Image.new('RGBA', S, (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    lanterns = (x0 + 22, x1 - 28)
    for lx in lanterns:
        for rad, alpha in ((15, 46), (10, 70), (6, 96)):
            gd.ellipse((lx + 3 - rad, y1 + 13 - rad, lx + 3 + rad, y1 + 13 + rad), fill=AMBER + (alpha,))
    out = Image.alpha_composite(out, glow)
    d = ImageDraw.Draw(out)
    for lx in lanterns:
        ly = y1 + 3
        d.line((lx + 3, ly, lx + 3, ly + 3), fill=INK)
        d.rectangle((lx, ly + 3, lx + 6, ly + 4), fill=INK)
        d.rectangle((lx - 2, ly + 5, lx + 8, ly + 17), fill=INK)
        d.rectangle((lx - 1, ly + 6, lx + 7, ly + 15), fill=AMBER); d.rectangle((lx + 1, ly + 7, lx + 5, ly + 14), fill=GOLD)
        d.rectangle((lx + 2, ly + 9, lx + 4, ly + 13), fill=CREAM)

    def leaf(x, y, c):
        d.rectangle((x - 2, y - 1, x + 2, y + 1), fill=INK); d.rectangle((x - 1, y - 2, x + 1, y + 2), fill=INK)
        d.rectangle((x - 1, y - 1, x + 1, y + 1), fill=c); d.point((x, y - 1), LEAF_L)

    # ivy over the top-left corner, trailing down the left edge, and a sprig on the right
    vine = [(x0 + 2 + i * 5, y0 - 1 + (i * 7) % 4) for i in range(11)] + [(x0 + 1 + (i * 5) % 4, y0 + 6 + i * 6) for i in range(7)]
    vine += [(x1 - 3 - i * 5, y1 - 2 + (i * 3) % 3) for i in range(6)] + [(x1 - 1 - (i * 3) % 3, y1 - 8 - i * 6) for i in range(3)]
    for i, (x, y) in enumerate(vine):
        leaf(x, y, (LEAF, LEAF_D, LEAF)[i % 3])
    for x, y in (vine[3], vine[8], vine[14], vine[20]):  # a few small flowers
        d.rectangle((x - 1, y - 4, x + 1, y - 2), fill=INK); d.point((x, y - 3), CREAM)

    # a ginger cat asleep on top of the sign
    kx, ky = x1 - 96, y0 - 2
    body = [(kx, ky - 7, kx + 22, ky), (kx + 2, ky - 9, kx + 19, ky - 7), (kx + 17, ky - 11, kx + 26, ky - 2)]
    for bx in body:
        d.rectangle((bx[0] - 1, bx[1] - 1, bx[2] + 1, bx[3] + 1), fill=INK)
    d.polygon((kx + 17, ky - 11, kx + 18, ky - 15, kx + 21, ky - 11), fill=INK); d.polygon((kx + 23, ky - 11, kx + 26, ky - 15, kx + 27, ky - 11), fill=INK)
    for bx in body:
        d.rectangle(bx, fill=FUR)
    d.point((kx + 19, ky - 12), FUR); d.point((kx + 25, ky - 12), FUR)
    d.rectangle((kx + 1, ky - 2, kx + 21, ky), fill=FUR_D)
    for sx in (kx + 5, kx + 10, kx + 15):  # stripes
        d.line((sx, ky - 9, sx, ky - 6), fill=FUR_D)
    d.line((kx + 19, ky - 7, kx + 21, ky - 7), fill=INK); d.line((kx + 23, ky - 7, kx + 25, ky - 7), fill=INK)  # shut eyes
    d.point((kx + 22, ky - 5), (240, 120, 130))
    d.rectangle((kx - 5, ky - 3, kx + 1, ky), fill=INK); d.rectangle((kx - 4, ky - 2, kx, ky - 1), fill=FUR_D)  # tail over the edge
    d.rectangle((kx - 6, ky - 1, kx - 3, ky + 6), fill=INK); d.rectangle((kx - 5, ky, kx - 4, ky + 5), fill=FUR)

    star(d, 8, 14, 4, GOLD); star(d, W - 10, 20, 3, LILAC); star(d, cx + r + 14, H - 14, 2, CREAM)
    OUT.mkdir(parents=True, exist_ok=True)
    out.save(OUT / 'logo.png')
    return out.size


def sparkles():
    cell, frames = 11, 4
    sheet = Image.new('RGBA', (cell * frames, cell), (0, 0, 0, 0))
    d = ImageDraw.Draw(sheet)
    for i, r in enumerate((1, 2, 4, 2)):
        cx = i * cell + cell // 2
        if r == 1:
            d.point((cx, cell // 2), GOLD)
        else:
            star(d, cx, cell // 2, r, GOLD)
    sheet.save(OUT / 'sparkle.png')


def smoke():
    cell = 12
    sheet = Image.new('RGBA', (cell * 4, cell), (0, 0, 0, 0))
    d = ImageDraw.Draw(sheet)
    for i, (r, alpha) in enumerate(((2, 230), (3, 200), (4, 150), (5, 90))):
        cx, cy = i * cell + cell // 2, cell // 2
        d.ellipse((cx - r, cy - r, cx + r, cy + r), fill=(214, 204, 226, alpha))
        d.ellipse((cx - r + 1, cy - r, cx + r - 2, cy + r - 2), fill=(240, 234, 246, alpha))
    sheet.save(OUT / 'smoke.png')


if __name__ == '__main__':
    print('logo', logo())
    sparkles()
    smoke()
