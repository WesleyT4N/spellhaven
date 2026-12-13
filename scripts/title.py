#!/usr/bin/env python3
"""Builds the title screen's art in assets/ui/title/: the Spellhaven logo and the sparkle sheet.

usage: python3 scripts/title.py        (needs Pillow)

The logo is the game's name set in Pixelify Sans (art-src/fonts/, SIL Open Font License), arched, filled with a
candle-gold gradient, inked like the rest of the art, with a violet glow line, a crescent moon and a few stars.
The sparkle sheet is four frames of a four-point star, 11px cells, used for the twinkles on the logo and the
fireflies over the town.
"""
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'assets' / 'ui' / 'title'
INK, NIGHT, VIOLET = (0, 0, 0, 255), (22, 16, 48, 255), (124, 92, 214, 255)
CREAM, GOLD, AMBER, EMBER = (255, 246, 230), (255, 227, 122), (255, 176, 72), (226, 110, 48)


def lerp(a, b, k):
    return tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))


def grow(mask, r):
    """The mask widened by r pixels in every direction."""
    return mask.filter(ImageFilter.MaxFilter(r * 2 + 1))


def star(d, x, y, r, colour):
    """A four-point star with arms r pixels long."""
    for i in range(-r, r + 1):
        w = 1 if abs(i) > r // 2 else 0
        d.point((x + i, y), colour)
        d.point((x, y + i), colour)
        if not w and i:
            d.point((x + i, y - 1), colour); d.point((x + i, y + 1), colour)
            d.point((x - 1, y + i), colour); d.point((x + 1, y + i), colour)
    d.point((x, y), CREAM + (255,))


def logo():
    font = ImageFont.truetype(str(ROOT / 'art-src' / 'fonts' / 'PixelifySans.ttf'), 64)
    font.set_variation_by_axes([700])
    text = 'Spellhaven'
    box = font.getbbox(text)
    w, h = box[2] - box[0], box[3] - box[1]
    flat = Image.new('L', (w, h), 0)
    ImageDraw.Draw(flat).text((-box[0], -box[1]), text, font=font, fill=255)
    flat = flat.point(lambda v: 255 if v >= 128 else 0)

    # arch it: the middle rides 10px higher than the ends
    lift, pad = 10, 14
    W, H = w + pad * 2, h + lift + pad * 2 + 6
    mask = Image.new('L', (W, H), 0)
    for x in range(w):
        k = (x / (w - 1)) * 2 - 1
        dy = round(lift * k * k)
        mask.paste(flat.crop((x, 0, x + 1, h)), (pad + x, pad + dy))

    # the fill: cream at the top through gold to ember at the foot, with a lit top edge
    fill = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    px, m = fill.load(), mask.load()
    for x in range(W):
        ys = [y for y in range(H) if m[x, y]]
        if not ys:
            continue
        top, bottom = min(ys), max(ys)
        for y in ys:
            k = (y - top) / max(1, bottom - top)
            c = lerp(CREAM, GOLD, k / 0.35) if k < 0.35 else lerp(GOLD, AMBER, (k - 0.35) / 0.4) if k < 0.75 else lerp(AMBER, EMBER, (k - 0.75) / 0.25)
            # quantise to bands, so it reads as pixel art and not a smooth ramp
            band = round(k * 7) / 7
            c = lerp(CREAM, GOLD, band / 0.35) if band < 0.35 else lerp(GOLD, AMBER, (band - 0.35) / 0.4) if band < 0.75 else lerp(AMBER, EMBER, (band - 0.75) / 0.25)
            px[x, y] = c + (255,)
    for x in range(W):
        for y in range(1, H):
            if m[x, y] and not m[x, y - 1]:
                px[x, y] = CREAM + (255,)

    def layer(shape, colour, dx=0, dy=0):
        img = Image.new('RGBA', (W, H), (0, 0, 0, 0))
        img.paste(Image.new('RGBA', (W, H), colour), (dx, dy), shape)
        return img

    out = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    ink = grow(mask, 2)
    for part in (layer(grow(mask, 4), VIOLET, 0, 0), layer(grow(mask, 3), NIGHT, 0, 4), layer(grow(mask, 3), NIGHT), layer(ink, INK, 0, 2), layer(ink, INK), fill):
        out = Image.alpha_composite(out, part)

    # a crescent moon over the last letters and a few stars
    d = ImageDraw.Draw(out)
    mx, my = W - pad - 20, 4
    moon = Image.new('L', (W, H), 0)
    md = ImageDraw.Draw(moon)
    md.ellipse((mx, my, mx + 17, my + 17), fill=255)
    md.ellipse((mx + 5, my - 3, mx + 22, my + 14), fill=0)
    out = Image.alpha_composite(out, layer(grow(moon, 1), INK))
    out = Image.alpha_composite(out, layer(moon, CREAM + (255,)))
    d = ImageDraw.Draw(out)
    for x, y, r, c in ((pad - 4, pad + 2, 4, GOLD), (W // 2 + 6, 6, 3, CREAM), (W - pad + 4, H - 20, 3, GOLD), (pad + 60, H - 9, 2, CREAM)):
        star(d, x, y, r, c + (255,))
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
            d.point((cx, cell // 2), GOLD + (255,))
        else:
            star(d, cx, cell // 2, r, GOLD + (255,))
    sheet.save(OUT / 'sparkle.png')


if __name__ == '__main__':
    print('logo', logo())
    sparkles()
