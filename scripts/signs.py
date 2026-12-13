"""Draws the building signs: one hanging signboard (art-src/signs/blank.png, a PixelLab image) with a small icon
per building, so every sign in the game is the same post and board. Run with `npm run signs`.

To add a sign, add an icon to ICONS (13 columns wide, up to 11 rows) and run it: assets/props/sign-<name>.png.
"""
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
INK = (42, 34, 48, 255)
COLOURS = {
    'K': INK, 'W': (255, 246, 230, 255), 'Y': (255, 227, 122, 255), 'O': (221, 154, 85, 255), 'B': (106, 61, 31, 255),
    'G': (138, 118, 144, 255), 'D': (84, 67, 90, 255), 'R': (200, 53, 47, 255), 'U': (43, 79, 158, 255),
}
BOARD = (243, 207, 160, 255)
BOARD_EDGE = (168, 100, 47, 255)
# the board's face in blank.png (after the 1px outline is added): left, top, right, bottom, edges included
FACE = (12, 13, 33, 30)

ICONS = {
    'inn': [  # a mug of ale
        "..KKKKKKK....",
        ".KWWWWWWWK...",
        ".KWYWWYWWKKK.",
        ".KYYYYYYYK.K.",
        ".KYYYYYYYK.K.",
        ".KYYYYYYYK.K.",
        ".KYYYYYYYKKK.",
        ".KYYYYYYYK...",
        ".KOOOOOOOK...",
        "..KKKKKKK....",
    ],
    'smithy': [  # an anvil
        ".............",
        "KKKKKKKKKKKK.",
        "KGGGGGGGGGGGK",
        ".KKGGGGGGGGK.",
        "...KKDDDDKK..",
        ".....KDDK....",
        "....KDDDDK...",
        "..KKGGGGGGKK.",
        "..KGGGGGGGGK.",
        "..KKKKKKKKKK.",
    ],
    'tower': [  # the mage's star
        "......K......",
        ".....KYK.....",
        ".....KYK.....",
        "....KYYYK....",
        ".KKKYYYYYKKK.",
        "KYYYYYWYYYYYK",
        ".KKKYYYYYKKK.",
        "....KYYYK....",
        ".....KYK.....",
        ".....KYK.....",
        "......K......",
    ],
    'farm': [  # an ear of wheat
        "......K......",
        ".....KYK.....",
        "...K.KYK.K...",
        "..KYKKYKKYK..",
        "..KYYKYKYYK..",
        "...KYKYKYK...",
        "..KYYKYKYYK..",
        "...KYKYKYK...",
        "....KKYKK....",
        ".....KBK.....",
        ".....KBK.....",
    ],
    'store': [  # a coin
        "...KKKKKKK...",
        "..KYYYYYYYK..",
        ".KYYOOOOOYYK.",
        ".KYOYYYYYOYK.",
        ".KYOYYWYYOYK.",
        ".KYOYYYYYOYK.",
        ".KYOYYYYYOYK.",
        ".KYYOOOOOYYK.",
        "..KYYYYYYYK..",
        "...KKKKKKK...",
    ],
}


def blank() -> Image.Image:
    """The post and empty board: the PixelLab image with a flat board face and a 1px ink outline all round."""
    src = Image.open(ROOT / 'art-src/signs/blank.png').convert('RGBA')
    im = Image.new('RGBA', (src.width + 2, src.height + 2), (0, 0, 0, 0))
    im.alpha_composite(src, (1, 1))
    solid = [[im.getpixel((x, y))[3] > 0 for x in range(im.width)] for y in range(im.height)]
    for y in range(im.height):
        for x in range(im.width):
            if solid[y][x]:
                continue
            near = [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
            if any(0 <= nx < im.width and 0 <= ny < im.height and solid[ny][nx] for nx, ny in near):
                im.putpixel((x, y), INK)
    x0, y0, x1, y1 = FACE
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            edge = x in (x0, x1) or y in (y0, y1)
            im.putpixel((x, y), BOARD_EDGE if edge else BOARD)
    return im


def main() -> None:
    base = blank()
    x0, y0, x1, y1 = FACE
    for name, rows in ICONS.items():
        im = base.copy()
        w, h = len(rows[0]), len(rows)
        left, top = x0 + (x1 - x0 + 1 - w) // 2, y0 + (y1 - y0 + 1 - h) // 2
        for y, row in enumerate(rows):
            assert len(row) == w, f'{name}: row {y} is {len(row)} wide'
            for x, ch in enumerate(row):
                if ch != '.':
                    im.putpixel((left + x, top + y), COLOURS[ch])
        out = ROOT / f'assets/props/sign-{name}.png'
        im.save(out, optimize=True)
        print(out.relative_to(ROOT), im.size)


if __name__ == '__main__':
    main()
