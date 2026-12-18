"""Builds the art of the tower's upgrades (npm run upgradeart).

The sources in art-src/upgrades/ are PixelLab images. Each upgrade shows in the tower's room and on the tower
outside; the looks that are not a plain copy (the crystal for the spire, the rug's lit runes,
the runes round the door) are made here from those images, so they line up to the pixel.

Writes into assets/props/ as upgrade-<name>.png, and the smith's order book as orders.png.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'upgrades'
PROPS = ROOT / 'assets' / 'props'


def rgb(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def load(name):
    return Image.open(SRC / f'{name}.png').convert('RGBA')


def trim(im):
    return im.crop(im.getbbox())


def flame(p):
    """Is this pixel flame (bright, red-orange, little blue), as scripts/buildings.py tells it?"""
    r, g, b, a = p
    return a >= 128 and r >= 200 and b <= 140 and r - b >= 90 and g >= 80


def pot():
    """The stew pot over its fire, the flame taken off (the game draws it as toon particles): what was flame above
    its last two rows is cleared, and those two rows stay as the coals among the logs."""
    im = trim(load('pot'))
    px = im.load()
    rows = [y for y in range(im.height) for x in range(im.width) if flame(px[x, y])]
    floor = max(rows) - 1
    for y in range(im.height):
        for x in range(im.width):
            if flame(px[x, y]) and y < floor:
                px[x, y] = (0, 0, 0, 0)
    return im


def chimney():
    """The pot's chimney on the tower, its smoke taken off (the game puffs it as toon particles): everything above
    the chimney's cap, the first row as wide as most of the picture, is cleared. The picture keeps its size."""
    im = trim(load('chimney'))
    px = im.load()
    cap = next(y for y in range(im.height) if sum(1 for x in range(im.width) if px[x, y][3]) > im.width * 0.6)
    for y in range(cap):
        for x in range(im.width):
            px[x, y] = (0, 0, 0, 0)
    return im


def crystal():
    src = load('crystal')
    # the PixelLab picture is the crystal already lit violet on its wooden stand, so it reads as a piece of the
    # room's furniture and not as a frost ward (pale blue crystals on stone)
    trim(src).save(PROPS / 'upgrade-crystal.png')
    # for the spire: the stone alone, cut off above the stand's bowl
    trim(src.crop((11, 0, 21, 23))).save(PROPS / 'upgrade-crystal-top.png')


def rug():
    src = trim(load('rug'))
    lit = src.copy()
    # its faint rings are lit: every pale thread turns to rune light
    for y in range(src.height):
        for x in range(src.width):
            p = src.getpixel((x, y))
            if p[3] and p[0] > 110 and p[1] > 110 and p[2] > 110:
                lit.putpixel((x, y), rgb('#5ab6e8'))
    lit.save(PROPS / 'upgrade-rug.png')


def door_runes():
    """Rune marks for the stones of the tower's door arch. The picture is the size of the tower's sprite, clear but for the marks."""
    tower = Image.open(PROPS / 'tower.png')
    out = Image.new('RGBA', tower.size, (0, 0, 0, 0))
    marks = [(62, 264), (62, 251), (65, 237), (72, 226), (82, 221), (92, 226), (99, 237), (102, 251), (102, 264)]
    shapes = [[(0, 0), (1, 0), (0, 1), (0, 2)], [(0, 0), (1, 1), (0, 2)], [(1, 0), (0, 1), (1, 1), (1, 2)], [(0, 0), (1, 0), (1, 1), (0, 2), (1, 2)]]
    for i, (x, y) in enumerate(marks):
        for dx, dy in shapes[i % len(shapes)]:
            out.putpixel((x + dx, y + dy), rgb('#5ab6e8'))
        out.putpixel((x + shapes[i % len(shapes)][0][0], y), rgb('#b9ecff'))
    box = out.getbbox()
    print('door runes box in the tower sprite:', box)
    out.crop(box).save(PROPS / 'upgrade-door-runes.png')


if __name__ == '__main__':
    for name in ('rack', 'still', 'barrel'):
        trim(load(name)).save(PROPS / f'upgrade-{name}.png')
    pot().save(PROPS / 'upgrade-pot.png')
    chimney().save(PROPS / 'upgrade-chimney.png')
    trim(load('orders')).save(PROPS / 'orders.png')
    crystal(); rug(); door_runes()
    for f in sorted(PROPS.glob('upgrade-*.png')) + [PROPS / 'orders.png']:
        print(f.name, Image.open(f).size)
    print('upgrade art written')
