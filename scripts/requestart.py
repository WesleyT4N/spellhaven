"""Builds the art the villager requests use (npm run requestart).

The props in art-src/requests/ are PixelLab images. A request changes how some of them look (cabbages crawl with
beetles, the washing is wet), and each of those other looks is made here from the same image, so the two line up to the
pixel. The five small item icons are drawn here from pixel maps, in the style of the UI kit's other icons.

Writes into assets/props/, assets/plants/ and assets/ui/kit/. Run it again after changing a source image.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'requests'
PROPS = ROOT / 'assets' / 'props'
PLANTS = ROOT / 'assets' / 'plants'
KIT = ROOT / 'assets' / 'ui' / 'kit'


def rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def load(name):
    return Image.open(SRC / f'{name}.png').convert('RGBA')


def recolour(im, table, box=None):
    """A copy with colours swapped by `table` ({'#from': '#to'}), inside `box` (x0, y0, x1, y1) if given."""
    out = im.copy()
    swap = {rgb(a): rgb(b) for a, b in table.items()}
    x0, y0, x1, y1 = box or (0, 0, im.width, im.height)
    for y in range(y0, y1):
        for x in range(x0, x1):
            p = out.getpixel((x, y))
            if p in swap:
                out.putpixel((x, y), swap[p])
    return out


def dots(im, colour, points):
    for x, y in points:
        im.putpixel((x, y), rgb(colour))
    return im


INK = '#0a0505'


def cabbages():
    clean = load('cabbages')
    clean.save(PROPS / 'cabbages.png')
    bugs = clean.copy()
    for x, y in [(9, 13), (15, 17), (25, 12), (31, 16), (29, 20), (44, 13), (50, 18), (40, 19), (18, 22)]:
        dots(bugs, '#2a2230', [(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)])
        dots(bugs, '#c8352f', [(x + 1, y)])
    bugs.save(PROPS / 'cabbages-beetles.png')
    burnt = recolour(clean, {'#2f8a4a': '#442321', '#6fc45a': '#6a3d1f', '#1f4a3a': '#2a2230', '#c6ea7a': '#a8642f', '#4c7e42': '#4e2620'})
    # embers still glow in the heads; their smoke is the game's, as toon particles
    dots(burnt, '#f26b3a', [(10, 15), (28, 14), (47, 16)])
    burnt.save(PROPS / 'cabbages-burnt.png')


def washing():
    dry = load('washing')
    dry.save(PROPS / 'washing.png')
    # wet: everything on the line hangs darker and heavier (the game drips it, as toon particles)
    clothes = (16, 19, 48, 33)
    wet = recolour(dry, {'#d9e3e5': '#b9b9b9', '#c9bcc4': '#8a7690', '#b9b9b9': '#7e7a81', '#7c6c95': '#58476d', '#58476d': '#2a2230',
                         '#a8642f': '#764128', '#dd9a55': '#a8642f', '#764128': '#4e2620'}, clothes)
    wet.save(PROPS / 'washing-wet.png')


def trough():
    src = load('trough')
    # the image came with a grey shadow painted under it: the game throws its own
    for y in range(src.height):
        for x in range(src.width):
            if src.getpixel((x, y)) == rgb('#7e7a81'):
                src.putpixel((x, y), (0, 0, 0, 0))
    src.save(PROPS / 'trough-empty.png')
    full = src.copy()
    for y, x0, x1 in [(13, 12, 38), (14, 10, 40)]:
        for x in range(x0, x1):
            full.putpixel((x, y), rgb('#5ab6e8'))
    dots(full, '#fff6e6', [(15, 13), (16, 13), (27, 14), (28, 14), (33, 13)])
    dots(full, '#2f6fc0', [(12, 13), (37, 13), (10, 14), (39, 14), (21, 14), (22, 14)])
    full.save(PROPS / 'trough.png')


def copies():
    load('cat').save(PROPS / 'cat.png')
    load('cat-stuck').save(PROPS / 'cat-stuck.png')
    load('fallen-tree').save(PROPS / 'fallen-tree.png')
    # Isolde's nets on the beach, and the same nets once the tide has tangled them (an edit of the first)
    load('nets').save(PROPS / 'nets.png')
    load('nets-tangled').save(PROPS / 'nets-tangled.png')
    load('deadwood').save(PLANTS / 'deadwood.png')
    load('deadwood-picked').save(PLANTS / 'deadwood-picked.png')


# Item icons: one letter per pixel, ' ' for clear.
COLOURS = {
    'k': '#000000', 'w': '#fff6e6', 'b': '#a8642f', 'd': '#6a3d1f', 't': '#ffb04a', 'g': '#2f8a4a', 'l': '#6fc45a',
    'p': '#b86fb0', 'v': '#7c4a8a', 's': '#8a7690', 'c': '#c9bcc4', 'u': '#2f6fc0', 'e': '#5ab6e8', 'r': '#c8352f', 'y': '#ffe37a',
}
ICONS = {
    'icon_firewood': [
        '  kk  kk   ',
        ' kbbkkbbk  ',
        'kbtbkbtbkk ',
        'kbbkkkbbkbk',
        ' kkyyykkbtk',
        ' kbkkkbkbbk',
        'kbtbkbtbkk ',
        'kbbbkbbbk  ',
        ' kkk kkk   ',
    ],
    'icon_thorn': [
        '       kk',
        '      kwk',
        '     kcsk',
        '    kcsk ',
        '   kcsk  ',
        '  kcssk  ',
        ' kgssk   ',
        'kglgk    ',
        ' kkk     ',
    ],
    'icon_turnip': [
        '   k k   ',
        '  klklk  ',
        '  klglk  ',
        '  kkgkk  ',
        ' kpppvk  ',
        'kpwppvvk ',
        'kwwwwwvk ',
        ' kwwwwk  ',
        '  kkwk   ',
        '    k    ',
    ],
    'icon_fish': [
        '   kkkk   k',
        '  kueeukkuk',
        ' kuekeeuuek',
        'keeeeeeuuk ',
        ' kuweeeuuek',
        '  kuwwukkuk',
        '   kkkk   k',
    ],
    'icon_stew': [
        '   w  w    ',
        '    w  w   ',
        '   w  w    ',
        ' kkkkkkkkk ',
        'ktrtgttrtgk',
        'kbbbbbbbbbk',
        'kbdbbbbbdbk',
        ' kbbbbbbbk ',
        '  kkkkkkk  ',
    ],
}


def icons():
    for name, rows in ICONS.items():
        w = max(len(r) for r in rows)
        im = Image.new('RGBA', (w, len(rows)), (0, 0, 0, 0))
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != ' ':
                    im.putpixel((x, y), rgb(COLOURS[ch]))
        im.save(KIT / f'{name}.png')


NOTE = [
    '    kkkkkkkkk   ',
    '   kwwwwRwwwwk  ',
    '   kwwwwwwwwwk  ',
    '   kwkkkkkkkwk  ',
    '   kwwwwwwwwwk  ',
    '   kwkkkkkwwwk  ',
    '   kwwwwwwwwwk  ',
    '   kwkkkkkkkwk  ',
    '   kwwwwwwwwwk  ',
    '   kwwwwwwwwwk  ',
    '    kkkkkkkkk   ',
]


def menu_button():
    """The requests menu button: the pause button's round face with a pinned note in place of the bars."""
    im = Image.open(KIT / 'touch_pause.png').convert('RGBA')
    face = im.getpixel((6, 16))
    ink = im.getpixel((12, 12))
    for y in range(8, 26):
        for x in range(8, 24):
            if im.getpixel((x, y)) == ink:
                im.putpixel((x, y), face)
    colours = {'k': ink, 'w': (255, 250, 236, 255), 'R': (214, 64, 48, 255)}
    for y, row in enumerate(NOTE):
        for x, ch in enumerate(row):
            if ch != ' ':
                im.putpixel((x + 7, y + 10), colours[ch])
    im.save(KIT / 'touch_requests.png')


if __name__ == '__main__':
    cabbages(); washing(); trough(); copies(); icons(); menu_button()
    print('request art written')
