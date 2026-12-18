#!/usr/bin/env python3
"""Draws the round buttons of the touch screen's bottom right cluster, and the clear key's hint.

usage: python3 scripts/touchart.py        (needs Pillow; then run scripts/lockart.py, which draws the aim lock
                                           buttons on the rune button faces written here)

- assets/ui/kit/touch_cast.png: the big orange cast button, and touch_act.png, the same in green, which it turns
  into while there is something to talk to or use.
- assets/ui/kit/touch_rune.png, touch_rune_on.png and touch_rune_locked.png: a rune button's cream face, its
  yellow face while its rune is in the combination, and its grey face while the rune is out of reach.
- assets/ui/kit/touch_dodge.png: the blue dodge button.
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
ORANGE = (242, 107, 58, 255)
YELLOW = (255, 227, 122, 255)
GREY = (201, 188, 196, 255)
BLUE = (90, 182, 232, 255)

# Each button's radius in game pixels: it must match the radius touchButtons() gives it in src/scenes/touch.ts.
# A quarter bigger than the first touch layout (Wes's pick: thumbs missed the old ones).
CAST_R, RUNE_R, DODGE_R, CLEAR_R = 38, 24, 28, 21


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
    round_button(CAST_R, ORANGE).save(KIT / 'touch_cast.png')
    round_button(CAST_R, GREEN).save(KIT / 'touch_act.png')
    round_button(RUNE_R, CREAM).save(KIT / 'touch_rune.png')
    round_button(RUNE_R, YELLOW).save(KIT / 'touch_rune_on.png')
    round_button(RUNE_R, GREY).save(KIT / 'touch_rune_locked.png')
    round_button(DODGE_R, BLUE).save(KIT / 'touch_dodge.png')
    clear = round_button(CLEAR_R, PARCHMENT)
    mark = cross(19, MAROON, 4)
    clear.alpha_composite(mark, (CLEAR_R - 9, CLEAR_R - 9))
    clear.save(KIT / 'touch_clear.png')
    cross(11, CREAM, 1, INK).save(KIT / 'key_clear.png')
    print('wrote touch_cast, touch_act, touch_rune, touch_rune_on, touch_rune_locked, touch_dodge, touch_clear, key_clear')


if __name__ == '__main__':
    main()
