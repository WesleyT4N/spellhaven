"""Draws the item icons and the spell card's gems the UI kit did not come with, in the kit's style (black outline, flat Inkwell colours),
and lists them in assets/ui/kit.json. Run: npm run icons (Python with Pillow).

Each icon is a little picture in text: one letter per pixel, '.' for nothing."""
import json, os
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'ui')
INK, CREAM, GREY = '000000', 'fff6e6', 'c9bcc4'
# a round gem on the spell card, 13 pixels across: the setting an element's pip sits in
GEM = [
    '...aaaaaaa...',
    '..abbbbbbba..',
    '.abbbbbbbbba.',
    'abbbbbbbbbbba',
    'abbbbbbbbbbba',
    'abbbbbbbbbbba',
    'abbbbbbbbbbba',
    'abbbbbbbbbbba',
    'abbbbbbbbbbba',
    'abbbbbbbbbbba',
    '.abbbbbbbbba.',
    '..abbbbbbba..',
    '...aaaaaaa...',
]
ICONS = {
    'gem_full': ({'a': INK, 'b': CREAM}, GEM),
    'gem_empty': ({'a': INK, 'b': '6a3d1f'}, GEM),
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
    # the four skies (src/game/data/skies.ts), over the stormglass and in the dev menus
    'icon_sky_clear': ({'a': INK, 'b': 'ffe37a', 'c': 'ffb04a', 'd': CREAM}, [
        '......a......',
        '.a...aba...a.',
        'aba.aaaaa.aba',
        '.aaabbbbbaaa.',
        '..abddbbbba..',
        '.aabdbbbbcaa.',
        'abaabbbbbcaba',
        '.aabbbbbccaa.',
        '..abbbbccca..',
        '.aaabcccbaaa.',
        'aba.aaaaa.aba',
        '.a...aba...a.',
        '......a......',
    ]),
    'icon_sky_rain': ({'a': INK, 'b': 'dfe6f2', 'c': '9fb0cc', 'd': '5ab6e8', 'e': CREAM}, [
        '....aaaa.....',
        '...aeebba....',
        '..aebbbbaaa..',
        '.aabbbbbbbba.',
        'abbbbbbbbbbba',
        'abbbcbbbccbca',
        'acccccccccca.',
        '.aaaaaaaaaa..',
        '..ad..ad..ad.',
        '.ada.ada.ada.',
        '.aa..aa..aa..',
        '...ad..ad....',
        '...aa..aa....',
    ]),
    'icon_sky_fog': ({'a': INK, 'b': 'dfe6f2', 'c': 'a9b4c4', 'd': CREAM}, [
        '..aaaaaaaa...',
        '.addddbbbba..',
        '..aaaaaaaaaa.',
        '...abbbbbbbca',
        'aaaaaaaaaaaa.',
        'addbbbbbbca..',
        'aaaaaaaaaaaa.',
        '..abbbbbbbbca',
        '.aaaaaaaaaaa.',
        'abbbbbccca...',
        '.aaaaaaaa....',
    ]),
    'icon_sky_storm': ({'a': INK, 'b': '8a86a8', 'c': '5c5878', 'd': 'ffe37a', 'e': 'ffb04a', 'f': 'b8b4d0'}, [
        '....aaaa.....',
        '...affbba....',
        '..afbbbbaaa..',
        '.aabbbbbbbba.',
        'abbbbbbbbbbba',
        'abcbbaaabbcca',
        'accccadaccca.',
        '.aaaadeaaaa..',
        '...addeaa....',
        '...aadddea...',
        '....aadeaa...',
        '.....adea....',
        '.....aea.....',
        '......a......',
    ]),
    # what the store sells once the town has grown (src/features/growing/): a honey cake, a roast bird with greens, a bottle with a star in it
    'icon_cake': ({'a': INK, 'b': 'ffb04a', 'c': 'ffe37a', 'd': CREAM, 'e': 'dd9a55', 'f': 'c8352f'}, [
        '.....aa......',
        '....affa.....',
        '..aaaffaaaa..',
        '.accccbbbbba.',
        'abcbbbbbbbbba',
        'abbdbbddbbdba',
        'aeddeeddeedea',
        'aeeeeeeeeeeea',
        'addddddddddda',
        'aeeeeeeeeeeea',
        '.aaaaaaaaaaa.',
    ]),
    'icon_feast': ({'a': INK, 'b': 'dd9a55', 'c': 'a8642f', 'd': CREAM, 'e': '5f9e4a', 'f': GREY, 'g': 'ffe37a', 'h': 'c8352f'}, [
        '.....aaaa.....',
        '...aabbbbaa...',
        '..abgbbbbbbaa.',
        '..abbbbbbbbbda',
        '.aabbbbbbbbada',
        'aeabcbbbbbcaa.',
        'aeeaccccccaeha',
        'aaaaaaaaaaaaaa',
        '.addddddddffa.',
        '..aaaaaaaaaa..',
    ]),
    'icon_tonic': ({'a': INK, 'b': '8a5fd0', 'c': '5a3a9a', 'd': 'ffe37a', 'e': CREAM, 'f': 'a8642f'}, [
        '....aaa....',
        '....afa....',
        '...aaaaa...',
        '....aea....',
        '...abeba...',
        '..abbdbba..',
        '.abbbdbbba.',
        '.aeddddcba.',
        '.abbdddbca.',
        '.abbdbdcca.',
        '..accccca..',
        '...aaaaa...',
    ]),
    # better streets, among what a level of the town brings
    'icon_lamp': ({'a': INK, 'b': 'ffe37a', 'c': 'ffb04a', 'd': '6a3d1f', 'e': CREAM}, [
        '...aaa...',
        '..addda..',
        '.aaaaaaa.',
        '.abebbca.',
        '.abebbca.',
        '.abbbbca.',
        '..aaaaa..',
        '...ada...',
        '...ada...',
        '...ada...',
        '..aadaa..',
        '..addda..',
        '..aaaaa..',
    ]),
    # the town's level: a house, and what earns it: a finished job (a pinned note)
    'icon_home': ({'a': INK, 'b': 'c8352f', 'c': '7a1f2b', 'd': CREAM, 'e': GREY, 'f': 'a8642f'}, [
        '......a......',
        '.....aba.....',
        '....abbba....',
        '...abbbbba...',
        '..abbbbbbba..',
        '.accccccccca.',
        'aaaaaaaaaaaaa',
        '.adddaaaddea.',
        '.addafffadea.',
        '.addafffadea.',
        '.addafffadea.',
        '.aaaaaaaaaaa.',
    ]),
    'icon_note': ({'a': INK, 'b': CREAM, 'c': GREY, 'd': 'c8352f'}, [
        '...aada...',
        'aaaadddaaa',
        'abbbbdbbba',
        'abaaaaabba',
        'abbbbbbbba',
        'abaaaaaaba',
        'abbbbbbbba',
        'abaaaabcca',
        'abbbbbcaa.',
        'aaaaaaaa..',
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
