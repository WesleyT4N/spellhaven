#!/usr/bin/env python3
"""Draws the UI kit's frames, buttons and item slots (the cozy wooden look) and makes the UI fonts.

usage: python3 scripts/uiart.py        (needs Pillow and fontTools: pip install fonttools)

Every piece is drawn here pixel by pixel, no source picture: a rounded box is peeled into rings from its edge in,
and each ring gets its colour (outline, lit or shaded wood, inner line, paper). Light comes from the top left.

- assets/ui/kit/panel_wood.png and panel_parchment.png: the window, honey wood four pixels thick round cream paper,
  with a nail in each corner. Both names draw the same window: a big menu and a small box on the HUD.
- assets/ui/kit/panel_parchment_flat.png and panel_note.png: the inset, thin wood round paper, for panels inside a
  window and the note and name fields.
- assets/ui/kit/button_secondary.png and button_primary.png: a button, and the chosen button in toasted brown.
- assets/ui/kit/slot_30.png, slot_34.png and slot_42.png: item slots, thin wood round a dark hollow, drawn at each
  size so a slot is never stretched.
- assets/ui/kit/slot_36.png, slot_36_lit.png and slot_36_pale.png: a skill's tile on the skill tree, dark for one he can
  learn next, lit paper for one he has learned, and flat and faded for one still out of reach.
- assets/ui/kit/skill_check.png, skill_point.png and select_ring_cream.png: the green check on a learned skill, the gold
  stone that is one skill point, and the ring round the chosen skill.
- assets/ui/kit/bubble.png and bubble_tail.png: the box over a villager's head as they speak, plain paper with a thin
  outline, and its tail, laid over the box's bottom edge so the paper runs on into it.

Each piece's size and 9-slice margins are written into assets/ui/kit.json.

The fonts: art-src/fonts/PixelifySans-Variable.ttf (SIL Open Font License, art-src/fonts/OFL-PixelifySans.txt) is cut
into two fixed weights, assets/ui/fonts/PixelifySans-SemiBold.ttf for titles and PixelifySans-Medium.ttf for the
rest, since a canvas cannot pick a variable font's weight from a font file loaded under its own name. The cut also takes
out the font's joined letters ("fi", "ff", "fl"): it draws "fi" as one glyph that reads as an A.
"""
import json
import random
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / 'assets' / 'ui' / 'kit'
FONTS = ROOT / 'assets' / 'ui' / 'fonts'


def hexc(h: str) -> tuple[int, int, int, int]:
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


BARK = hexc('#3b2014')  # outline
WOOD_HI = hexc('#f0b45e')
WOOD = hexc('#d0863a')
WOOD_MID = hexc('#b86e2c')
WOOD_SH = hexc('#8a4c1e')
NAIL = hexc('#5a3420')
PAPER = hexc('#f6e3b8')
PAPER_SH = hexc('#e6c890')
PAPER_HI = hexc('#fff3d2')
PORTRAIT = hexc('#e0c08a')
PORTRAIT_SH = hexc('#c9a56c')
TOAST = hexc('#9a5428')
TOAST_SH = hexc('#7e4220')
HOLLOW = hexc('#3a2a22')
HOLLOW_SH = hexc('#2a1c16')
FADED = hexc('#e6c48f')
FADED_EDGE = hexc('#b98a5a')
CREAM = hexc('#fff6e6')
CHECK = hexc('#2f8a4a')
CHECK_HI = hexc('#58b56c')
GOLD = hexc('#e59a1c')
GOLD_HI = hexc('#ffd24a')

# pixels cut from each corner, row by row, for a corner of radius r
CORNERS = {2: [2, 1], 3: [3, 1, 1]}


def rounded(w: int, h: int, r: int) -> list[list[bool]]:
    m = [[True] * w for _ in range(h)]
    for i, cut in enumerate(CORNERS[r]):
        for x in range(cut):
            for yy, xx in ((i, x), (i, w - 1 - x), (h - 1 - i, x), (h - 1 - i, w - 1 - x)):
                m[yy][xx] = False
    return m


def rings(m: list[list[bool]]) -> list[list[int]]:
    """How far each pixel of the mask is from its edge: 0 on the outline, 1 just inside it, and so on."""
    h, w = len(m), len(m[0])
    d = [[-1] * w for _ in range(h)]
    cur = [row[:] for row in m]
    k = 0
    while any(any(row) for row in cur):
        nxt = [[False] * w for _ in range(h)]
        for y in range(h):
            for x in range(w):
                if not cur[y][x]:
                    continue
                if all(0 <= x + dx < w and 0 <= y + dy < h and cur[y + dy][x + dx] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    nxt[y][x] = True
                else:
                    d[y][x] = k
        cur = nxt
        k += 1
    return d


def lit(x: int, y: int, w: int, h: int) -> bool:
    """True on the top and left sides of a box, which face the light."""
    dy, dx = (h - 1 - y) - y, (w - 1 - x) - x
    return dy > 0 if abs(dy) * w > abs(dx) * h else dx > 0


def grain(x: int, y: int) -> bool:
    """A few darker flecks in the wood, the same every run."""
    return random.Random(x * 7919 + y * 104729).random() < 0.12


def wood_box(w: int, h: int, r: int, width: int, fill, fill_sh, nails: bool = False) -> Image.Image:
    """A rounded box: outline, `width` rings of wood, an inner outline, then `fill` with a shaded first ring."""
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    m = rounded(w, h, r)
    d = rings(m)
    for y in range(h):
        for x in range(w):
            if not m[y][x]:
                continue
            k, light = d[y][x], lit(x, y, w, h)
            if k == 0 or k == width + 1:
                c = BARK
            elif k == 1:
                c = WOOD_HI if light else WOOD_MID
            elif k == width:
                c = WOOD_SH if light else WOOD
            elif k < width:
                c = NAIL if nails and k == 2 and x in (3, w - 4) and y in (3, h - 4) else WOOD_MID if grain(x, y) else WOOD
            elif k == width + 2:
                c = fill_sh if light else fill
            else:
                c = fill
            im.putpixel((x, y), c)
    return im


# how wide the tail is on each row below the speech box, and how much of the box's bottom edge comes with it
TAIL = [9, 7, 5, 3, 1]
TAIL_UP = 2


def paper(m: list[list[bool]]) -> Image.Image:
    """A mask drawn as plain paper: outline, one ring lit or shaded, then paper."""
    w, h = len(m[0]), len(m)
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, row in enumerate(rings(m)):
        for x, k in enumerate(row):
            if k >= 0:
                im.putpixel((x, y), BARK if k == 0 else (PAPER_HI if lit(x, y, w, h) else PAPER_SH) if k == 1 else PAPER)
    return im


def portrait_frame() -> Image.Image:
    """The frame round a face: a thick outline, then paper a shade darker than the box's own, so the face stands out and still belongs to it."""
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    for y, row in enumerate(rings(rounded(32, 32, 2))):
        for x, k in enumerate(row):
            if k >= 0:
                im.putpixel((x, y), BARK if k < 2 else PORTRAIT_SH if k == 2 and lit(x, y, 32, 32) else PORTRAIT)
    return im


def bubble_tail() -> Image.Image:
    """The tail of the speech box: a box with a point under its middle, cut out round the point."""
    w, h, cut = 41, 24, 17
    im = paper(rounded(w, h, 3) + [[(w - n) // 2 <= x < (w + n) // 2 for x in range(w)] for n in TAIL])
    return im.crop(((w - cut) // 2, h - TAIL_UP, (w + cut) // 2, im.height))


def pale_tile() -> Image.Image:
    """The tile of a skill still out of reach: a flat square with a thin edge, two pixels smaller all round than a tile with a frame."""
    im = Image.new('RGBA', (36, 36), (0, 0, 0, 0))
    im.paste(FADED_EDGE, (2, 2, 34, 34))
    im.paste(FADED, (3, 3, 33, 33))
    return im


def cream_ring() -> Image.Image:
    """The ring round the chosen skill: outline, then three pixels of cream, open in the middle."""
    im = Image.new('RGBA', (24, 24), BARK)
    im.paste(CREAM, (1, 1, 23, 23))
    im.paste((0, 0, 0, 0), (4, 4, 20, 20))
    return im


def check_badge() -> Image.Image:
    """A white check on a small green badge."""
    im = Image.new('RGBA', (15, 15), (0, 0, 0, 0))
    for y, row in enumerate(rings(rounded(15, 15, 2))):
        for x, k in enumerate(row):
            if k >= 0:
                im.putpixel((x, y), BARK if k < 2 else CHECK_HI if y < 4 else CHECK)
    for x, y in ((4, 7), (5, 8), (6, 9), (7, 8), (8, 7), (9, 6), (10, 5)):
        im.paste(CREAM, (x, y - 1, x + 1, y + 2))
    return im


def point_stone() -> Image.Image:
    """One skill point: a small gold stone, cut to a point at each side."""
    im = Image.new('RGBA', (9, 9), (0, 0, 0, 0))
    for y in range(9):
        half = 4 - abs(4 - y)
        im.paste(BARK, (4 - half, y, 5 + half, y + 1))
        if half > 0:
            im.paste(GOLD_HI if y < 4 else GOLD, (5 - half, y, 4 + half, y + 1))
    return im


def slice_of(n: int) -> dict[str, int]:
    return {'left': n, 'top': n, 'right': n, 'bottom': n}


def pieces() -> dict[str, tuple[Image.Image, int, str]]:
    window = wood_box(48, 48, 3, 4, PAPER, PAPER_SH, nails=True)
    inset = wood_box(24, 24, 2, 2, PAPER, PAPER_SH)
    out = {
        'panel_wood': (window, 10, '9-slice; the window: honey wood round cream paper, a nail in each corner'),
        'panel_parchment': (window, 10, '9-slice; the same window, for menus over the world and HUD boxes'),
        'panel_parchment_flat': (inset, 5, '9-slice; thin wood round paper, for panels inside a window'),
        'panel_note': (inset, 5, '9-slice; the same inset, for notes and the name field'),
        'button_secondary': (wood_box(48, 26, 2, 2, PAPER, PAPER_SH), 6, '9-slice; a button'),
        'button_primary': (wood_box(48, 26, 2, 2, TOAST, TOAST_SH), 6, '9-slice; the chosen button, toasted brown'),
    }
    out['bubble'] = (paper(rounded(24, 24, 3)), 5, '9-slice; what a villager says over their head: paper with a thin outline, bubble_tail under it')
    out['portrait_frame_32'] = (portrait_frame(), 4, '9-slice; portrait art goes inside, inset 2px: paper a shade darker than the box')
    for size in (30, 34, 42):
        out[f'slot_{size}'] = (wood_box(size, size, 2, 2, HOLLOW, HOLLOW_SH), 6, '9-slice; an item slot, thin wood round a dark hollow')
    out['slot_36'] = (wood_box(36, 36, 2, 2, HOLLOW, HOLLOW_SH), 6, "9-slice; the skill tree's tile of a skill he can learn next, a slot that fits a 28 pixel icon")
    out['slot_36_lit'] = (wood_box(36, 36, 2, 2, PAPER_HI, PAPER_SH), 6, "9-slice; the skill tree's tile of a learned skill: the same frame round lit paper")
    out['slot_36_pale'] = (pale_tile(), 6, "9-slice; the skill tree's tile of a skill still out of reach: flat and faded")
    out['select_ring_cream'] = (cream_ring(), 5, '9-slice; the ring round the chosen skill, cream with a dark edge, 4 pixels outside its tile')
    return out


def drop_joined_letters(font) -> None:
    """Takes out the font's `liga` feature, which draws "fi" as one glyph that reads as an A ("first" as "Arst")."""
    joined = [record.Feature for record in font['GSUB'].table.FeatureList.FeatureRecord if record.FeatureTag == 'liga']
    if not joined:
        raise ValueError('the font has no liga feature to take out')
    for feature in joined:
        feature.LookupListIndex = []
        feature.LookupCount = 0


def fonts() -> None:
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer
    for weight, name in ((600, 'PixelifySans-SemiBold.ttf'), (500, 'PixelifySans-Medium.ttf')):
        font = TTFont(str(ROOT / 'art-src' / 'fonts' / 'PixelifySans-Variable.ttf'))
        instancer.instantiateVariableFont(font, {'wght': weight}, inplace=True)
        drop_joined_letters(font)
        font.save(str(FONTS / name))
        print(f'assets/ui/fonts/{name}')


def main() -> None:
    kit_path = ROOT / 'assets' / 'ui' / 'kit.json'
    kit = json.loads(kit_path.read_text())
    for name, (im, margin, note) in pieces().items():
        im.save(KIT / f'{name}.png')
        kit['sprites'][name] = {'w': im.width, 'h': im.height, 'slice': slice_of(margin), 'note': note}
        print(f'assets/ui/kit/{name}.png {im.width}x{im.height}')
    tail = bubble_tail()
    tail.save(KIT / 'bubble_tail.png')
    kit['sprites']['bubble_tail'] = {'w': tail.width, 'h': tail.height, 'note': f'The point under bubble, laid {TAIL_UP} pixels up over its bottom edge'}
    print(f'assets/ui/kit/bubble_tail.png {tail.width}x{tail.height}')
    for name, im, note in (('skill_check', check_badge(), 'The green check on the corner of a learned skill'),
                           ('skill_point', point_stone(), 'One skill point: the gold stone under a skill for each point it costs')):
        im.save(KIT / f'{name}.png')
        kit['sprites'][name] = {'w': im.width, 'h': im.height, 'note': note}
        print(f'assets/ui/kit/{name}.png {im.width}x{im.height}')
    kit['style'] = 'Cozy wooden frames: honey wood round cream paper, drawn by scripts/uiart.py'
    kit['fonts'] = {'heading': 'Pixelify Sans SemiBold, 24px and up', 'body': 'Pixelify Sans Medium', 'keycap': 'Silkscreen at 8px',
                    'license': 'SIL Open Font License'}
    kit_path.write_text(json.dumps(kit, indent=1) + '\n')
    fonts()


if __name__ == '__main__':
    main()
