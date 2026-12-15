"""Builds the art the villager requests use (npm run requestart).

The props in art-src/requests/ are PixelLab images. A request changes how some of them look (a lantern is lit, a
plot is watered), and each of those other looks is made here from the same image, so the two line up to the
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


def lantern():
    lit = load('lantern')
    # the generated lantern has a candle in it: that is the lit one, with the glass warmed up around the flame
    glass = (11, 8, 22, 19)
    lit = recolour(lit, {'#7e7a81': '#e6be66', '#b9b9b9': '#fff6e6', '#b6b6b6': '#fff6e6', '#d9e3e5': '#fff6e6', '#7c6c95': '#ffb04a'}, glass)
    dark = recolour(load('lantern'), {'#e6be66': '#58476d', '#fff6e6': '#7c6c95', '#d9e3e5': '#7c6c95', '#b9b9b9': '#7e7a81', '#b6b6b6': '#7e7a81'}, glass)
    dark.save(PROPS / 'lantern.png')
    lit.save(PROPS / 'lantern-lit.png')


def plot():
    dry = load('plot')
    # dry: the seedling droops to a dull olive
    recolour(dry, {'#6fc45a': '#4c7e42', '#4c7e42': '#6a3d1f'}).save(PROPS / 'plot-dry.png')
    wet = recolour(dry, {'#efbe8f': '#7a4227', '#a8642f': '#4e2620', '#dd9a55': '#6a3d1f', '#764128': '#442321', '#7a4227': '#442321'})
    # a few drops shining on the soil
    soil = [(x, y) for y in range(wet.height) for x in range(wet.width) if wet.getpixel((x, y)) == rgb('#7a4227')]
    for i, (x, y) in enumerate(soil):
        if i % 11 == 5:
            wet.putpixel((x, y), rgb('#5ab6e8'))
    wet.save(PROPS / 'plot-wet.png')


def hearth():
    lit = load('hearth')
    lit.save(PROPS / 'hearth.png')
    fire = (12, 12, 36, 41)
    cold = recolour(lit, {'#f26b3a': '#2a2230', '#c6ea7a': '#54435a', '#e6be66': '#54435a', '#ffb04a': '#54435a', '#7a1f2b': INK, '#fff6e6': '#8a7690'}, fire)
    for y in range(fire[1], fire[3]):
        for x in range(fire[0] + 6, fire[2] - 6):
            r, g, b, a = cold.getpixel((x, y))
            if a and r > 190 and g > 140 and b < 150:  # what is left of the flame
                cold.putpixel((x, y), rgb('#54435a'))
    cold.save(PROPS / 'hearth-cold.png')


def forge():
    cool = load('forge')
    # not hot enough: the fire in the mouth is banked down to a dull red
    mouth = (18, 28, 42, 46)
    recolour(cool, {'#e6be66': '#f26b3a', '#fff6e6': '#f26b3a', '#f26b3a': '#7a1f2b', '#ffb04a': '#7a1f2b'}, mouth).save(PROPS / 'forge.png')
    hot = cool.copy()
    warm = {rgb(c) for c in ('#f26b3a', '#e6be66', '#ffb04a', '#fff6e6')}
    core = [(x, y) for y in range(mouth[1], mouth[3]) for x in range(mouth[0], mouth[2]) if cool.getpixel((x, y)) in warm]
    # the fire swells: everything within two pixels of it that is not outline catches, and the old fire goes white-hot
    for x, y in core:
        for dx in range(-2, 3):
            for dy in range(-2, 3):
                p = cool.getpixel((x + dx, y + dy))
                if p[3] and p != rgb(INK) and p not in warm:
                    hot.putpixel((x + dx, y + dy), rgb('#f26b3a'))
    for x, y in core:
        hot.putpixel((x, y), rgb('#fff6e6') if cool.getpixel((x, y)) == rgb('#e6be66') else rgb('#e6be66'))
    # sparks out of the chimney
    dots(hot, '#f26b3a', [(31, 2), (36, 1), (27, 4)])
    dots(hot, '#e6be66', [(33, 0), (29, 1)])
    hot.save(PROPS / 'forge-hot.png')


def cabbages():
    clean = load('cabbages')
    clean.save(PROPS / 'cabbages.png')
    bugs = clean.copy()
    for x, y in [(9, 13), (15, 17), (25, 12), (31, 16), (29, 20), (44, 13), (50, 18), (40, 19), (18, 22)]:
        dots(bugs, '#2a2230', [(x, y), (x + 1, y), (x, y + 1), (x + 1, y + 1)])
        dots(bugs, '#c8352f', [(x + 1, y)])
    bugs.save(PROPS / 'cabbages-beetles.png')
    burnt = recolour(clean, {'#2f8a4a': '#442321', '#6fc45a': '#6a3d1f', '#1f4a3a': '#2a2230', '#c6ea7a': '#a8642f', '#4c7e42': '#4e2620'})
    dots(burnt, '#7e7a81', [(12, 7), (13, 5), (12, 3), (30, 6), (31, 4), (30, 2), (48, 7), (49, 5), (48, 3)])
    dots(burnt, '#f26b3a', [(10, 15), (28, 14), (47, 16)])
    burnt.save(PROPS / 'cabbages-burnt.png')


def washing():
    dry = load('washing')
    dry.save(PROPS / 'washing.png')
    # wet: everything on the line hangs darker and heavier, and drips
    clothes = (16, 19, 48, 33)
    wet = recolour(dry, {'#d9e3e5': '#b9b9b9', '#c9bcc4': '#8a7690', '#b9b9b9': '#7e7a81', '#7c6c95': '#58476d', '#58476d': '#2a2230',
                         '#a8642f': '#764128', '#dd9a55': '#a8642f', '#764128': '#4e2620'}, clothes)
    dots(wet, '#5ab6e8', [(20, 32), (24, 34), (30, 34), (34, 36), (32, 38), (41, 30), (44, 33)])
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
    lantern(); plot(); hearth(); forge(); cabbages(); washing(); trough(); copies(); icons(); menu_button()
    print('request art written')
