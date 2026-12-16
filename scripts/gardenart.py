"""Draws the garden's art: the soil of a plot, dry and watered (Tobin's plots in town use it too), the mound
of a seed just sown, and the two seed icons. Copies the young redcaps and Tobin's turnips (PixelLab images kept in
art-src/garden/) into place. Run: npm run gardenart (Python with Pillow).

The game inks the outline."""
import json, os, random
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
ASSETS = os.path.join(ROOT, 'assets')
rgb = lambda h: (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)

def bed(base, dark, light, furrows, seed, pegs=False, drops=False, tufts=False):
    """A 32 by 32 square of soil seen from above, with rounded corners and a clear pixel all round for the ink."""
    rnd = random.Random(seed)
    im = Image.new('RGBA', (32, 32), (0, 0, 0, 0))
    for y in range(2, 30):
        for x in range(2, 30):
            corner = (x in (2, 29) and y in (2, 3, 28, 29)) or (y in (2, 29) and x in (2, 3, 28, 29))
            if corner: continue
            c = base
            if furrows and (y - 4) % 6 in (0, 1): c = dark if (y - 4) % 6 == 0 else light
            elif rnd.random() < 0.07: c = dark
            elif rnd.random() < 0.06: c = light
            if y >= 28: c = dark  # the near edge, a little in shade
            im.putpixel((x, y), rgb(c))
    if tufts:
        for _ in range(5):
            x, y = rnd.randrange(4, 27), rnd.randrange(5, 27)
            for dx, dy in ((0, 0), (1, -1), (2, 0)): im.putpixel((x + dx, y + dy), rgb('4a9a4a'))
        for _ in range(4):
            x, y = rnd.randrange(5, 26), rnd.randrange(5, 26)
            im.putpixel((x, y), rgb('c9bcc4')); im.putpixel((x + 1, y), rgb('8d8490'))
    if pegs:
        for x, y in ((3, 3), (27, 3), (3, 26), (27, 26)):
            for dy in range(3): im.putpixel((x, y + dy), rgb('a8642f')); im.putpixel((x + 1, y + dy), rgb('6a3d1f'))
            im.putpixel((x, y), rgb('dd9a55'))
    if drops:
        for _ in range(7):
            x, y = rnd.randrange(5, 27), rnd.randrange(5, 27)
            im.putpixel((x, y), rgb('5ab6e8'))
    return im

def from_text(colors, rows, size=None, at=(0, 0)):
    w, h = size or (len(rows[0]), len(rows))
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.': im.putpixel((at[0] + x, at[1] + y), rgb(colors[ch]))
    return im

props = os.path.join(ASSETS, 'props')
bed('a06a3c', '6f4526', 'c08a55', True, 12).save(os.path.join(props, 'plot-soil.png'))
bed('5e3a24', '3e2416', '7a4e30', True, 12, drops=True).save(os.path.join(props, 'plot-soil-wet.png'))

# a seed just sown: a low mound with pale seeds in it, sitting where a crop's own soil will be (base near y 27)
SOWN = ['....bbbbbb....',
        '..bbcbbbbcbb..',
        '.bbbbbcbbbbbb.',
        'aabbcbbbbbcbaa',
        '.aaaaaaaaaaaa.']
from_text({'a': '4a2c1a', 'b': '7a4e30', 'c': 'f3cfa0'}, SOWN, (32, 32), (9, 22)).save(os.path.join(ASSETS, 'plants', 'sown.png'))
Image.open(os.path.join(ROOT, 'art-src', 'garden', 'shroom-young.png')).convert('RGBA').save(os.path.join(ASSETS, 'plants', 'shroom-young.png'))
# the turnips on Tobin's plots in town, a PixelLab image too
Image.open(os.path.join(ROOT, 'art-src', 'garden', 'turnips.png')).convert('RGBA').save(os.path.join(ASSETS, 'plants', 'turnips.png'))

# the seed icons, in the UI kit's style (black outline, flat colours)
INK, CREAM = '000000', 'fff6e6'
ICONS = {
    'icon_seed_herb': ({'a': INK, 'b': 'f3cfa0', 'c': 'dd9a55', 'g': '4a9a4a', 'h': '2f6a3a'}, [
        '...aaaaa...',
        '..abbbbba..',
        '...acaca...',
        '..abbbbba..',
        '.abbbgbbba.',
        'abbbghgbbba',
        'abbgghggbba',
        'abbbbhbbbca',
        'abbbbhbbbca',
        '.abbbbbcca.',
        '..aaaaaaa..',
    ]),
    'icon_seed_shroom': ({'a': INK, 'b': 'f3cfa0', 'c': 'dd9a55', 'r': 'c8352f', 'w': CREAM}, [
        '...aaaaa...',
        '..abbbbba..',
        '...acaca...',
        '..abbbbba..',
        '.abbrrrbba.',
        'abbrrwrrbba',
        'abbrrrrrbba',
        'abbbbwbbbca',
        'abbbbwbbbca',
        '.abbbbbcca.',
        '..aaaaaaa..',
    ]),
}
kit_path = os.path.join(ASSETS, 'ui', 'kit.json')
kit = json.load(open(kit_path))
for name, (colors, rows) in ICONS.items():
    assert all(len(r) == len(rows[0]) for r in rows), name
    from_text(colors, rows).save(os.path.join(ASSETS, 'ui', 'kit', name + '.png'))
    kit['sprites'][name] = {'w': len(rows[0]), 'h': len(rows)}
json.dump(kit, open(kit_path, 'w'), indent=1)
print('garden art written')
