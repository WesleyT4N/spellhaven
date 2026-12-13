#!/usr/bin/env python3
"""Builds the title screen's art in assets/ui/title/: the Spellhaven logo and the sparkle sheet.

usage: python3 scripts/title.py        (needs Pillow)

The logo is a hanging wooden inn sign with a glowing rune ring behind it. The game's name is set in DejaVu Serif Bold
(art-src/fonts/, a free licence) with a big capital, drawn without smoothing, filled from cream through cyan and lilac to violet, inked,
with a violet glow on the wood. A lantern hangs off one corner. The sparkle sheet is four frames of a four-point
star, 11px cells, used for the twinkles on the logo and the fireflies over the town.
"""
import math
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'ui' / 'title'
FONT = ROOT / 'art-src' / 'fonts' / 'DejaVuSerif-Bold.ttf'
INK, NIGHT = (0, 0, 0), (22, 16, 48)
CREAM, GOLD, AMBER = (255, 246, 230), (255, 227, 122), (255, 176, 72)
VIOLET, DEEP, LILAC, CYAN = (124, 92, 214), (60, 40, 130), (196, 170, 255), (150, 240, 255)
WOOD, WOOD_D, WOOD_L = (104, 66, 46), (70, 42, 32), (146, 98, 62)
IRON = (96, 96, 120)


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


def text_mask(font, text, track=0):
    """1-bit mask of the text, cropped."""
    widths = [font.getlength(ch) for ch in text]
    W = int(sum(widths) + track * len(text) + 40)
    img = Image.new('L', (W, 200), 0)
    d = ImageDraw.Draw(img)
    d.fontmode = '1'
    x = 10
    for ch, w in zip(text, widths):
        d.text((x, 40), ch, font=font, fill=255)
        x += w + track
    return img.crop(img.getbbox())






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






def logo():
    big, rest = text_mask(ImageFont.truetype(str(FONT), 70), 'S'), text_mask(ImageFont.truetype(str(FONT), 48), 'pellhaven', 4)
    # the p hangs below the line the other letters stand on
    drop = rest.height - text_mask(ImageFont.truetype(str(FONT), 48), 'ellhaven', 4).height
    m = Image.new('L', (big.width + 5 + rest.width, big.height + drop), 0)
    m.paste(big, (0, 0)); m.paste(rest, (big.width + 5, big.height + drop - rest.height))
    padx, top = 26, 30
    W, H = m.width + padx * 2, m.height + 72
    S = (W, H)
    plank = (4, top, W - 5, top + m.height + 26)
    cx, cy, r = W // 2, (plank[1] + plank[3]) // 2, H // 2 - 3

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
    mm = Image.new('L', S, 0); mm.paste(m, (padx, top + 13))
    out = stack(S, ring, sign, layer(S, grow(mm, 3), DEEP), layer(S, grow(mm, 2), VIOLET), layer(S, grow(mm, 1), INK, 0, 2),
                layer(S, grow(mm, 1), INK), fill(mm, [(0, CREAM), (0.3, CYAN), (0.7, LILAC), (1, VIOLET)], 6))
    d = ImageDraw.Draw(out)
    # a lantern under the right corner
    lx, ly = W - 30, y1 + 4
    d.line((lx + 3, ly, lx + 3, ly + 3), fill=INK)
    d.rectangle((lx - 2, ly + 3, lx + 8, ly + 16), fill=INK)
    d.rectangle((lx - 1, ly + 5, lx + 7, ly + 14), fill=AMBER); d.rectangle((lx + 1, ly + 6, lx + 5, ly + 12), fill=GOLD)
    d.rectangle((lx + 2, ly + 8, lx + 4, ly + 11), fill=CREAM)
    star(d, 8, 14, 4, CYAN); star(d, W - 10, 20, 3, LILAC); star(d, 22, H - 10, 3, CYAN); star(d, cx + r + 14, H - 16, 2, CREAM)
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


if __name__ == '__main__':
    print('logo', logo())
    sparkles()
