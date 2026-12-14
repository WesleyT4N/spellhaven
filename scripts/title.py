#!/usr/bin/env python3
"""Builds the title screen's art in assets/ui/title/: the Spellhaven logo, its shine, and the sparkle and smoke sheets.

usage: python3 scripts/title.py        (needs Pillow)

The logo is PixelLab art, kept as it came in art-src/title/logo.png: a dark stone tower wearing a blue wizard's hat, with
the game's name on a wooden sign hanging from its bracket. This script trims the empty edges off it and shrinks it to
two thirds, snapping the colours back to the picture's own so it stays pixel art. shine.png is the
sign's letters alone in cream, picked out of the logo by colour, for the shimmer that sweeps over them. The smoke sheet is
four 12px frames of a chimney puff. The sparkle sheet is four frames of a four-point star, 11px cells, used for the twinkles
on the logo and the fireflies over the town.
"""
import colorsys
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
    art.save(OUT / 'logo.png')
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
