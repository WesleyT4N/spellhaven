#!/usr/bin/env python3
"""Builds the title screen's art in assets/ui/title/: the Spellhaven logo, its shine, and the sparkle and smoke sheets.

usage: python3 scripts/title.py        (needs Pillow)

The logo is PixelLab art, kept as it came in art-src/title/logo.png: a dark stone tower wearing a blue wizard's hat, with
the game's name on a wooden sign hanging from its bracket. This script trims the empty edges off it and shrinks it to
two thirds, snapping the colours back to the picture's own so it stays pixel art. The painted
wisp of smoke and the loose sparkles are lifted off it onto layers of their own (logo-smoke.png, logo-sparkles.png, with
where each one sits in logo.json), so the title can sway the smoke and twinkle the sparkles. shine.png is the
sign's letters alone in cream, picked out of the logo by colour, for the shimmer that sweeps over them. The smoke sheet is
four 12px frames of a chimney puff. The sparkle sheet is four frames of a four-point star, 11px cells, used for the twinkles
on the logo and the fireflies over the town.
"""
import colorsys
import json
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'title' / 'logo.png'
OUT = ROOT / 'assets' / 'ui' / 'title'
INK = (0, 0, 0)
CREAM, GOLD = (255, 246, 230), (255, 227, 122)
# The sign's face in the trimmed logo (left, top, right, bottom): the letters are looked for only inside it.
SIGN = (117, 72, 256, 117)
# How much of PixelLab's size the logo is drawn at.
SCALE = 2 / 3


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


def lettered(r, g, b):
    """Whether a colour is one of the letters' creams and golds, not the plank's browns."""
    h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
    return 0.07 <= h <= 0.17 and v >= 0.8 and s <= 0.8


def lift(art):
    """Takes the loose pieces off the logo: the wisp of smoke (the one big grey piece) and the sparkles (small pieces in
    a strong blue or gold; the rune ring's pale crumbs stay). Saves them as two layers and returns the logo without them
    and each piece's box."""
    px, (w, h) = art.load(), art.size
    seen, pieces = set(), []
    for y in range(h):
        for x in range(w):
            if not px[x, y][3] or (x, y) in seen:
                continue
            piece, edge = [], [(x, y)]
            seen.add((x, y))
            while edge:
                a, b = edge.pop()
                piece.append((a, b))
                for n in ((a + i, b + j) for i in (-1, 0, 1) for j in (-1, 0, 1)):
                    if 0 <= n[0] < w and 0 <= n[1] < h and n not in seen and px[n][3]:
                        seen.add(n)
                        edge.append(n)
            pieces.append(piece)
    pieces.sort(key=len, reverse=True)
    box = lambda piece: [min(p[0] for p in piece), min(p[1] for p in piece), max(p[0] for p in piece) - min(p[0] for p in piece) + 1, max(p[1] for p in piece) - min(p[1] for p in piece) + 1]

    def strong(piece):
        tones = [colorsys.rgb_to_hsv(*(k / 255 for k in px[p][:3])) for p in piece]
        return sum(1 for t in tones if t[1] >= 0.5) * 2 > len(tones)

    smoke = pieces[1]
    sparkles = [p for p in pieces[2:] if 5 <= len(p) <= 60 and strong(p)]
    layers = []
    for group in ([smoke], sparkles):
        layer = Image.new('RGBA', art.size, (0, 0, 0, 0))
        for piece in group:
            for at in piece:
                layer.putpixel(at, px[at])
                px[at] = (0, 0, 0, 0)
        layers.append(layer)
    sx, sy, sw, sh = box(smoke)
    layers[0].crop((sx, sy, sx + sw, sy + sh)).save(OUT / 'logo-smoke.png')
    layers[1].save(OUT / 'logo-sparkles.png')
    return art, {'smoke': [sx, sy, sw, sh], 'sparkles': sorted(box(p) for p in sparkles)}


def logo():
    art = Image.open(SRC).convert('RGBA')
    art = art.crop(art.getbbox())
    # shrink it smoothly, then snap every pixel to one of the picture's own colours and to solid or clear
    size = (round(art.width * SCALE), round(art.height * SCALE))
    soft = art.convert('RGBa').resize(size, Image.LANCZOS).convert('RGBA')
    colours = art.convert('RGB').quantize(48, dither=Image.Dither.NONE)
    solid = soft.getchannel('A').point(lambda v: 255 if v >= 128 else 0)
    art = soft.convert('RGB').quantize(palette=colours, dither=Image.Dither.NONE).convert('RGB')
    art.putalpha(solid)
    art = Image.composite(art, Image.new('RGBA', size, (0, 0, 0, 0)), solid)
    OUT.mkdir(parents=True, exist_ok=True)
    art, where = lift(art)
    art.save(OUT / 'logo.png')
    # laid out the way the asset lab writes JSON, so saving it from the lab changes nothing
    rows = ',\n'.join('    ' + json.dumps(b) for b in where['sparkles'])
    (OUT / 'logo.json').write_text('{\n  "smoke": %s,\n  "sparkles": [\n%s\n  ]\n}\n' % (json.dumps(where['smoke']), rows))
    shine = Image.new('RGBA', art.size, (0, 0, 0, 0))
    px = art.load()
    for y in range(SIGN[1], SIGN[3]):
        for x in range(SIGN[0], SIGN[2]):
            r, g, b, a = px[x, y]
            if a == 255 and lettered(r, g, b):
                shine.putpixel((x, y), CREAM + (255,))
    shine.save(OUT / 'shine.png')
    return art.size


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
