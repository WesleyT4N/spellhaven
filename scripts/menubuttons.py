#!/usr/bin/env python3
"""Builds the small round menu buttons the keyboard HUD stacks bottom right: menu_book, menu_bag, menu_requests and
menu_pause in assets/ui/kit/, each 21 by 23.

usage: npm run menubuttons        (python3 scripts/menubuttons.py, needs Pillow)

Each is made from the touch button of the same name (touch_book and so on, 31 by 33): its picture, which is drawn at
two screen pixels per pixel, is taken at one (a picture already drawn fine is kept as it is), and set on a smaller round face of the same colours with the same
shadow under it.
"""
import json
from pathlib import Path
from PIL import Image, ImageDraw

KIT = Path(__file__).resolve().parent.parent / 'assets' / 'ui'
NAMES = ['book', 'bag', 'requests', 'pause']
R = 10  # the face is 2R+1 across


def main() -> None:
    kit = json.loads((KIT / 'kit.json').read_text())
    for name in NAMES:
        big = Image.open(KIT / 'kit' / f'touch_{name}.png').convert('RGBA')
        ink, face = big.getpixel((15, 0)), big.getpixel((15, 3))
        # the picture: everything inside the face that is not the face's own colour
        inner = Image.new('RGBA', big.size, (0, 0, 0, 0))
        for y in range(big.height):
            for x in range(big.width):
                p = big.getpixel((x, y))
                if (x - 15) ** 2 + (y - 15) ** 2 <= 12 ** 2 and p[3] and p != face:
                    inner.putpixel((x, y), p)
        box = inner.getbbox()
        glyph = inner.crop(box)
        # a picture drawn at two pixels per pixel is taken at one; one already drawn fine (the requests note) is kept as it is
        half = glyph.resize((max(1, round(glyph.width / 2)), max(1, round(glyph.height / 2))), Image.NEAREST)
        if list(half.resize(glyph.size, Image.NEAREST).getdata()) == list(glyph.getdata()):
            glyph = half
        im = Image.new('RGBA', (2 * R + 1, 2 * R + 3), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.ellipse((0, 2, 2 * R, 2 * R + 2), fill=ink)  # the shadow under it
        d.ellipse((0, 0, 2 * R, 2 * R), fill=ink)
        d.ellipse((2, 2, 2 * R - 2, 2 * R - 2), fill=face)
        im.alpha_composite(glyph, (R - glyph.width // 2, R - glyph.height // 2))
        im.save(KIT / 'kit' / f'menu_{name}.png')
        kit['sprites'][f'menu_{name}'] = {'w': im.width, 'h': im.height, 'note': 'small menu button for the keyboard HUD, built by scripts/menubuttons.py'}
    (KIT / 'kit.json').write_text(json.dumps(kit, indent=1))
    print(f'wrote {len(NAMES)} small menu buttons')


if __name__ == '__main__':
    main()
