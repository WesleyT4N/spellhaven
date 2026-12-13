"""Draws the item icons the UI kit did not come with, in the kit's style (black outline, flat Inkwell colours),
and lists them in assets/ui/kit.json. Run: npm run icons (Python with Pillow).

Each icon is a little picture in text: one letter per pixel, '.' for nothing."""
import json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'ui')
INK, CREAM, GREY = '000000', 'fff6e6', 'c9bcc4'
ICONS = {
    'icon_honey': ({'a': INK, 'b': CREAM, 'c': 'ffb04a', 'd': 'ffe37a', 'e': 'dd9a55'}, [
        '..aaaaa..',
        '.abbbbba.',
        '..aaaaa..',
        '.acccdca.',
        'acccccdca',
        'acbbbbbca',
        'acbbbbbca',
        'accccccca',
        'aceccccca',
        '.aeeecca.',
        '..aaaaa..',
    ]),
    'icon_salt': ({'a': INK, 'b': CREAM, 'c': '5ab6e8', 'd': 'a8642f', 'e': '6a3d1f', 'f': GREY}, [
        '....aaa....',
        '..aabbbaa..',
        '.abbcbbfba.',
        'abcbbbbbcba',
        'aaaaaaaaaaa',
        'addddddddda',
        '.adeeeeeda.',
        '..aaaaaaa..',
    ]),
    'icon_pie': ({'a': INK, 'b': 'ffb04a', 'c': '7a1f2b', 'd': GREY, 'e': 'dd9a55', 'f': 'c8352f'}, [
        '...aaaaa...',
        '.aabcbcbaa.',
        'abcfbcbfcba',
        'abbcbfbcbba',
        'aeeeeeeeeea',
        'aaaaaaaaaaa',
        '.addddddda.',
        '..aaaaaaa..',
    ]),
}

kit_path = os.path.join(ROOT, 'kit.json')
kit = json.load(open(kit_path))
for name, (colors, rows) in ICONS.items():
    w, h = len(rows[0]), len(rows)
    assert all(len(r) == w for r in rows), name
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.':
                c = colors[ch]
                im.putpixel((x, y), (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16), 255))
    im.save(os.path.join(ROOT, 'kit', name + '.png'))
    kit['sprites'][name] = {'w': w, 'h': h}
    print(name, w, h)
json.dump(kit, open(kit_path, 'w'), indent=1)
