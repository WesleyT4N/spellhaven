#!/usr/bin/env python3
"""Builds the UI font, assets/ui/fonts/SpellhavenStorybook.ttf, from PixelLab's glyph atlas.

usage: python3 scripts/fontart.py        (needs Pillow and fontTools: pip install fonttools)

- art-src/fonts/storybook-atlas.png: the atlas create_font drew (job id in docs/ASSETS.md), 8 columns by 10 rows of
  12 by 12 cells in the order of ATLAS below, black ink on clear.
- art-src/fonts/storybook-extras.txt: the glyphs it lacks (< > [ ] { } and a few signs the menus use), drawn by hand
  on the same cell.

Every ink pixel becomes a square in the font (runs of them merged), so the letters stay pixel art at any size: 16px
is one glyph pixel to one game pixel. A glyph is as wide as its ink plus one pixel of space.
"""
from pathlib import Path
from PIL import Image
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'fonts'
OUT = ROOT / 'assets' / 'ui' / 'fonts' / 'SpellhavenStorybook.ttf'
ATLAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,!?:;'\"-+()0123456789/%*=_$"
CELL, BASE, EM = 12, 9, 16  # cell size, the row the baseline is under, glyph pixels to the em
U = 64  # font units to a glyph pixel
SPACE = 4  # the space's width in glyph pixels


def atlas_glyphs() -> dict[str, list[list[bool]]]:
    im = Image.open(SRC / 'storybook-atlas.png').convert('RGBA')
    out = {}
    for i, ch in enumerate(ATLAS):
        cx, cy = (i % 8) * CELL, (i // 8) * CELL
        out[ch] = [[im.getpixel((cx + x, cy + y))[3] > 127 for x in range(CELL)] for y in range(CELL)]
    return out


def extra_glyphs() -> dict[str, list[list[bool]]]:
    lines = [l for l in (SRC / 'storybook-extras.txt').read_text(encoding='utf8').splitlines() if not l.startswith('# ')]
    out = {}
    for i in range(0, len(lines), CELL + 1):
        ch, rows = lines[i], lines[i + 1:i + 1 + CELL]
        out[ch] = [[c == '#' for c in row.ljust(CELL, '.')[:CELL]] for row in rows]
    return out


def outline(bits: list[list[bool]]) -> tuple[object, int]:
    """The glyph's squares, shifted to start at x 0, and its advance in font units."""
    xs = [x for row in bits for x, on in enumerate(row) if on]
    pen = TTGlyphPen(None)
    if not xs:
        return pen.glyph(), SPACE * U
    x0, x1 = min(xs), max(xs)
    for y, row in enumerate(bits):
        x = x0
        while x <= x1:
            if not row[x]:
                x += 1
                continue
            start = x
            while x <= x1 and row[x]:
                x += 1
            left, right, top, bottom = (start - x0) * U, (x - x0) * U, (BASE + 1 - y) * U, (BASE - y) * U
            pen.moveTo((left, bottom)); pen.lineTo((left, top)); pen.lineTo((right, top)); pen.lineTo((right, bottom))
            pen.closePath()
    return pen.glyph(), (x1 - x0 + 2) * U


def main() -> None:
    glyphs = {**atlas_glyphs(), **extra_glyphs()}
    order, cmap, shapes, metrics = ['.notdef', 'space'], {32: 'space'}, {}, {}
    shapes['.notdef'], metrics['.notdef'] = TTGlyphPen(None).glyph(), (SPACE * U, 0)
    shapes['space'], metrics['space'] = TTGlyphPen(None).glyph(), (SPACE * U, 0)
    for ch, bits in glyphs.items():
        name = f'uni{ord(ch):04X}'
        shape, advance = outline(bits)
        order.append(name); cmap[ord(ch)] = name; shapes[name] = shape; metrics[name] = (advance, 0)
    ascent, descent = (BASE + 2) * U, (CELL - BASE) * U
    fb = FontBuilder(EM * U, isTTF=True)
    fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(shapes); fb.setupHorizontalMetrics(metrics)
    fb.setupHorizontalHeader(ascent=ascent, descent=-descent)
    fb.setupNameTable({'familyName': 'Spellhaven Storybook', 'styleName': 'Regular'})
    fb.setupOS2(sTypoAscender=ascent, sTypoDescender=-descent, usWinAscent=ascent, usWinDescent=descent)
    fb.setupPost()
    fb.save(str(OUT))
    print(f'{OUT.relative_to(ROOT)}: {len(glyphs)} glyphs')


if __name__ == '__main__':
    main()
