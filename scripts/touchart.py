#!/usr/bin/env python3
"""Draws the touch screen's use and clear buttons, and the clear key's hint.

usage: python3 scripts/touchart.py        (needs Pillow)

- assets/ui/kit/touch_act.png: the big green round button the cast button turns into while there is something
  to talk to or use. The same size and build as touch_cast, in the green of touch_use.
- assets/ui/kit/touch_clear.png: a small parchment round button with a cross, which drops the runes pressed.
- assets/ui/kit/key_clear.png: the 11px cross for the keyboard hints, cream with an ink outline like the others.

Stand-ins drawn by code in the kit's palette.
"""
from pathlib import Path
from PIL import Image, ImageDraw

KIT = Path(__file__).resolve().parent.parent / 'assets' / 'ui' / 'kit'
INK = (0, 0, 0, 255)
CREAM = (255, 246, 230, 255)
GREEN = (111, 196, 90, 255)
PARCHMENT = (243, 207, 160, 255)
MAROON = (122, 31, 43, 255)


def round_button(r: int, fill: tuple) -> Image.Image:
    """The kit's round button: a disc with a 2px ink ring and a 2px shadow under it. 2r+1 wide, 2r+3 tall."""
    im = Image.new('RGBA', (2 * r + 1, 2 * r + 3), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    d.ellipse((0, 2, 2 * r, 2 * r + 2), fill=INK)
    d.ellipse((0, 0, 2 * r, 2 * r), fill=INK)
    d.ellipse((2, 2, 2 * r - 2, 2 * r - 2), fill=fill)
    return im


def cross(size: int, colour: tuple, width: int, ink: tuple | None = None) -> Image.Image:
    """A diagonal cross. With `ink`, it gets a 1px outline."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    pad = 2 if ink else 0
    for a, b in (((pad, pad), (size - 1 - pad, size - 1 - pad)), ((size - 1 - pad, pad), (pad, size - 1 - pad))):
        if ink:
            d.line((a, b), fill=ink, width=width + 2)
    for a, b in (((pad, pad), (size - 1 - pad, size - 1 - pad)), ((size - 1 - pad, pad), (pad, size - 1 - pad))):
        d.line((a, b), fill=colour, width=width)
    return im


def main() -> None:
    round_button(30, GREEN).save(KIT / 'touch_act.png')
    clear = round_button(17, PARCHMENT)
    clear.alpha_composite(cross(15, MAROON, 3), (10, 10))
    clear.save(KIT / 'touch_clear.png')
    cross(11, CREAM, 1, INK).save(KIT / 'key_clear.png')
    print('wrote touch_act, touch_clear, key_clear')


if __name__ == '__main__':
    main()
