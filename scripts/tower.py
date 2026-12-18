#!/usr/bin/env python3
"""Builds the tower room's art from the sources in art-src/tower/.

usage: python3 scripts/tower.py        (needs Pillow)

- assets/tiles/planks.png: the floor atlas (all 16 cells the one plank tile). It lies under the room's picture.
- assets/props/tower-room.png: the whole square room as one picture (288x288): a plank floor, the straight brick wall
  behind it, the tops of the other walls, and dark outside. The windows and the fireplace are drawn over it by the game.
- assets/props/tower-window.png: the window four times over, 32x48 each: at dawn, by day, at dusk and at night.
- assets/props/fireplace.png, armchair.png, rug.png, plant.png, tea-table.png: the room's cosy things, tidied from
  the PixelLab pictures in art-src/tower/.
- assets/characters/mage/consume.png: the eating and drinking clip, from PixelLab's rows (one direction per row,
  56px frames with the still reference frame first) cut into the mage's 64px cells.
(The fire in the fireplace, the brew's bubbles, the dust of a repair and the marks over the mage when he eats or
drinks are toon particles: src/scenes/worldRecipes.ts. art-src/tower/hearth-fire.png, the PixelLab fire they replaced,
is no longer read.)
"""
import json
import math
import random
from pathlib import Path
from PIL import Image


ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'tower'
INK = (0, 0, 0, 255)

def planks() -> None:
    tile = Image.open(SRC / 'planks.png').convert('RGBA')
    atlas = Image.new('RGBA', (128, 128))
    for i in range(16):
        atlas.paste(tile, ((i % 4) * 32, (i // 4) * 32))
    atlas.save(ROOT / 'assets' / 'tiles' / 'planks.png')


# The square room. These numbers are mirrored in src/game/areas/tower.ts.
ROOM_W, ROOM_H = 288, 288
X0, Y0, X1, Y1 = 32, 64, 256, 264  # the floor
CX = 144
WALL_H = 64
DOOR = 16  # half the doorway's width
SIDE = 6  # how thick the side and near walls look from above


def room() -> None:
    """The whole inside of the tower as one picture: a square plank floor, the straight brick wall behind it, the tops of the other three walls, and dark outside."""
    plank = Image.open(SRC / 'planks.png').convert('RGBA')
    brick = Image.open(SRC / 'wall.png').convert('RGBA').crop((0, 0, 64, 32))
    out = Image.new('RGBA', (ROOM_W, ROOM_H), (0, 0, 0, 255))
    px, pp, bp = out.load(), plank.load(), brick.load()
    dark = lambda c, k: (int(c[0] * k), int(c[1] * k), int(c[2] * k), 255)
    TOP, RIM = (96, 84, 110, 255), (58, 48, 70, 255)
    for y in range(ROOM_H):
        for x in range(ROOM_W):
            floor = (X0 <= x < X1 and Y0 <= y < Y1) or (abs(x + 0.5 - CX) < DOOR and y >= Y1)
            if floor:
                c = pp[x % 32, y % 32]
                # the wall's shadow falls on the boards nearest it
                px[x, y] = dark(c, 0.72) if y < Y0 + 7 else c
            elif X0 <= x < X1 and Y0 - WALL_H <= y < Y0:
                # the back wall, straight on, a little darker toward its corners
                c = bp[(x - X0) % 64, (y - Y0 + WALL_H) % 32]
                px[x, y] = dark(c, 1 - 0.18 * (abs(x + 0.5 - CX) / (CX - X0)) ** 2)
            elif (X0 - SIDE <= x < X0 or X1 <= x < X1 + SIDE) and y < Y1 + SIDE or (Y1 <= y < Y1 + SIDE and X0 - SIDE <= x < X1 + SIDE):
                # the tops of the side walls and the near wall, seen from above
                edge = x in (X0 - SIDE, X1 + SIDE - 1) or y == Y1 + SIDE - 1
                px[x, y] = RIM if edge else TOP
    # a skirting board where the back wall meets the floor, and ink along the floor's edges and the wall's top
    for x in range(X0, X1):
        px[x, Y0 - 4], px[x, Y0 - 3] = (168, 100, 47, 255), (168, 100, 47, 255)
        px[x, Y0 - 2], px[x, Y0 - 1] = (106, 61, 31, 255), INK
        px[x, Y0 - WALL_H] = INK
    for y in range(0, Y1):
        px[X0 - 1, y] = px[X1, y] = INK
    for x in range(X0 - 1, X1 + 1):
        if abs(x + 0.5 - CX) >= DOOR:
            px[x, Y1] = INK
    # the doorway: its posts
    for y in range(Y1, ROOM_H):
        px[CX - DOOR - 1, y] = px[CX + DOOR, y] = INK
    out.save(ROOT / 'assets' / 'props' / 'tower-room.png')


# The window's glass, by colour. Everything else in the picture is its frame and bars.
GLASS = {(26, 46, 99), (43, 79, 158), (62, 110, 196), (47, 111, 192)}
LIGHTS = {(255, 246, 230), (201, 188, 196), (253, 250, 248), (243, 207, 160), (216, 174, 141), (202, 151, 111)}
# The sky in each pane, top to bottom, and what hangs in it. Night is the picture as PixelLab drew it.
SKIES = {
    'dawn': [(126, 138, 204), (214, 150, 170), (255, 190, 140), (255, 224, 160)],
    'day': [(92, 170, 232), (120, 190, 238), (150, 208, 242), (186, 226, 246)],
    'dusk': [(74, 60, 136), (150, 74, 130), (232, 110, 84), (255, 170, 80)],
}
WINDOW_FRAMES = ['dawn', 'day', 'dusk', 'night']


def window() -> None:
    """The window at four times of day, side by side. The game fades from one to the next (scenes/towerView.ts)."""
    src = Image.open(SRC / 'window.png').convert('RGBA')
    w, h = src.size
    sp = src.load()
    # stray glass-blue pixels outside the frame's inner edge are PixelLab's, and belong to the stone
    glass = {(x, y) for y in range(h) for x in range(w) if sp[x, y][:3] in GLASS and 6 <= x <= 26}
    # the moon and the stars: light pixels with glass on at least two sides
    for _ in range(3):
        for y in range(1, h - 1):
            for x in range(6, 27):
                if sp[x, y][:3] in LIGHTS and sum((x + dx, y + dy) in glass for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))) >= 2:
                    glass.add((x, y))
    top, bottom = min(y for _, y in glass), max(y for _, y in glass)
    sheet = Image.new('RGBA', (w * len(WINDOW_FRAMES), h))
    for i, name in enumerate(WINDOW_FRAMES):
        im = src.copy()
        px = im.load()
        for y in range(h):
            for x in range(w):
                if px[x, y][:3] in GLASS and (x, y) not in glass:
                    px[x, y] = (84, 67, 90, 255)
        if name != 'night':
            bands = SKIES[name]
            for x, y in glass:
                px[x, y] = bands[min(len(bands) - 1, (y - top) * len(bands) // (bottom - top + 1))] + (255,)
            if name == 'day':
                # two small clouds
                for cx, cy, half in ((12, top + 8, 3), (21, top + 19, 4)):
                    for dx in range(-half, half + 1):
                        for dy in (0, -1):
                            if (cx + dx, cy + dy) in glass and (dy == 0 or abs(dx) < half - 1):
                                px[cx + dx, cy + dy] = (255, 246, 230, 255)
            else:
                # the sun, low in the bottom panes
                sun = (255, 246, 200, 255) if name == 'dawn' else (255, 214, 120, 255)
                for x, y in glass:
                    if (x - 16.5) ** 2 + (y - bottom - 1) ** 2 < 30:
                        px[x, y] = sun
        sheet.paste(im, (i * w, 0))
    sheet.save(ROOT / 'assets' / 'props' / 'tower-window.png')


# The fireplace. PixelLab drew it 80x96 with a tall chimney; the top is cut off level so it fits under the wall's top.
FP_CUT = 18


def fireplace() -> None:
    """The fireplace prop, its firebox empty but for the logs behind the grate (the game draws the fire)."""
    src = Image.open(SRC / 'fireplace.png').convert('RGBA')
    fp = src.crop((0, FP_CUT, src.width, src.height))
    px = fp.load()
    for x in range(fp.width):
        if px[x, 0][3]:
            px[x, 0] = INK
    fp.save(ROOT / 'assets' / 'props' / 'fireplace.png')


def furnishings() -> None:
    """The rug as it came, trimmed. The rest of the furniture is cut by `facings`."""
    rug = Image.open(SRC / 'rug.png').convert('RGBA')
    rug.crop(rug.getbbox()).save(ROOT / 'assets' / 'props' / 'rug.png')


# The furniture that can be turned: PixelLab drew each piece from a high three-quarter camera facing south, east,
# north and west (art-src/tower/facing/<name>-<s|e|n|w>.png).
TURNED = ['armchair', 'plant', 'tea-table', 'bed', 'bookshelf', 'bench']
# What lies flat on the floor is turned by turning its picture.
FLAT = {'rug': 'rug', 'doormat': 'doormat'}
SHEET_BG = (31, 37, 44)  # the backdrop of PixelLab's sheets
FLOOR_PATCH = (120, 143, 169)  # a flat patch of floor it drew under the bench's side views
PAD = 2  # clear pixels kept round a turned sprite, for the ink line


def facings() -> None:
    """Each piece of furniture facing south (the plain file), east, north and west, trimmed, and facings.json: the size of every one."""
    props = ROOT / 'assets' / 'props'
    sizes: dict = {}
    for name in TURNED:
        sizes[name] = {}
        for d in 'senw':
            im = Image.open(SRC / 'facing' / f'{name}-{d}.png').convert('RGBA')
            # the sheet's backdrop where the sprite closes round it (between a table's legs), and the patch of floor
            # PixelLab drew under the bench seen from the side: the room's floor shows there
            im.putdata([(0, 0, 0, 0) if px[:3] in (SHEET_BG, FLOOR_PATCH) else px for px in im.getdata()])
            x0, y0, x1, y1 = im.getbbox()
            out = Image.new('RGBA', (x1 - x0 + 2 * PAD, y1 - y0 + 2 * PAD), (0, 0, 0, 0))
            out.paste(im.crop((x0, y0, x1, y1)), (PAD, PAD))
            out.save(props / (f'{name}.png' if d == 's' else f'{name}-{d}.png'))
            sizes[name][d] = {'w': out.width, 'h': out.height, 'footY': out.height - PAD}
    for name in FLAT:
        im = Image.open(props / f'{name}.png').convert('RGBA')
        sizes[name] = {}
        for d, turn in (('e', Image.Transpose.ROTATE_270), ('n', Image.Transpose.ROTATE_180), ('w', Image.Transpose.ROTATE_90)):
            out = im.transpose(turn)
            out.save(props / f'{name}-{d}.png')
            sizes[name][d] = {'w': out.width, 'h': out.height, 'footY': 0}
    (props / 'facings.json').write_text(json.dumps(sizes, indent=1) + '\n')


def broken_bench() -> None:
    """The bench before it is mended, made from the mended one so both stand the same way: bottles gone, a split top, dust and a cobweb."""
    im = Image.open(ROOT / 'assets' / 'props' / 'bench.png').convert('RGBA')
    px = im.load()
    w, h = im.size
    top = PAD + 13  # the first row of the table top
    for y in range(top):
        for x in range(PAD + 23, w):
            px[x, y] = (0, 0, 0, 0)  # the bottles
    for y in range(top, top + 3):
        for x in range(PAD + 23, w - PAD - 3):
            r, g, b, a = px[x, y]
            if a and not (r > g > b and r - b > 30):
                px[x, y] = px[x, top + 3]  # where a bottle stood on the top
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and (r, g, b) != INK[:3]:
                grey = (r + g + b) // 3
                px[x, y] = (int(r * 0.6 + grey * 0.3 + 10), int(g * 0.6 + grey * 0.3 + 10), int(b * 0.6 + grey * 0.3 + 14), 255)
    # a split through the top, with a bite out of the front edge
    sx, sy = PAD + 31, top
    for dx, dy in ((0, 0), (0, 1), (-1, 2), (-1, 3), (-2, 4), (-1, 5), (-1, 6), (0, 7), (0, 8), (-2, 7), (-2, 8), (-1, 7), (-1, 8)):
        px[sx + dx, sy + dy] = INK
    for x in range(sx - 2, sx + 1):
        px[x, sy + 8] = (0, 0, 0, 0)
    # a cobweb in the corner under the top, and one strand down to the shelf
    web = (201, 188, 196, 255)
    wx, wy = PAD + 44, top + 10
    for i in range(8):
        px[wx - i, wy + i] = web
    for i in range(0, 8, 2):
        px[wx - i, wy] = web
        px[wx, wy + i] = web
    for i in range(5):
        px[wx - 3 - i // 2, wy + 2 + i] = web
    im.save(ROOT / 'assets' / 'props' / 'bench-broken.png')
    for face in ('e', 'n', 'w'):
        broken_bench_turned(face)


def broken_bench_turned(face: str) -> None:
    """The unmended bench seen from its other sides, made from the mended one's view the same way: bottles gone, dulled and dusty, a split in the top."""
    im = Image.open(ROOT / 'assets' / 'props' / f'bench-{face}.png').convert('RGBA')
    px = im.load()
    w, h = im.size
    wood = lambda c: c[3] and c[0] > c[1] > c[2] and c[0] - c[2] > 30 and c[0] < 180
    dark = lambda c: c[3] and max(c[:3]) < 90  # an outline, or the cauldron
    body = next(y for y in range(h) if sum(1 for x in range(w) if wood(px[x, y])) > w * 0.5)  # the table top's first row
    if face == 'n':
        # the bottles stand on the left of the top: clear them down to the top's outline
        for y in range(body - 1):
            for x in range(0, w - PAD - 21):
                px[x, y] = (0, 0, 0, 0)
        for y in range(body - 1, body + 3):
            for x in range(PAD + 3, w - PAD - 21):
                if not wood(px[x, y]) and wood(px[x, body + 3]) and y >= body:
                    px[x, y] = px[x, body + 3]
        split = (w - PAD - 31, body)
    else:
        # seen from an end the bottles stand in line with the cauldron: what shows of them over the cauldron goes, and
        # where one hides part of the cauldron or the top, it takes the colour beside it
        rim = next(y for y in range(h) if sum(1 for x in range(w) if dark(px[x, y])) >= 8)  # the cauldron's first wide row
        for y in range(rim):
            for x in range(w):
                px[x, y] = (0, 0, 0, 0)
        glass = {(x, y) for y in range(h // 2) for x in range(w) if px[x, y][3] and not dark(px[x, y]) and not wood(px[x, y])}
        bottle = glass | {(x + dx, y + dy) for x, y in glass for dx in (-1, 0, 1) for dy in (-1, 0, 1) if 0 <= x + dx < w and 0 <= y + dy < h and dark(px[x + dx, y + dy])}
        for x, y in sorted(bottle):
            side = next((px[x + d, y] for n in range(1, w) for d in (-n, n) if 0 <= x + d < w and (x + d, y) not in bottle and px[x + d, y][3]), (0, 0, 0, 0))
            px[x, y] = side
        split = (w // 2 + 4, body + 3)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and (r, g, b) != INK[:3]:
                grey = (r + g + b) // 3
                px[x, y] = (int(r * 0.6 + grey * 0.3 + 10), int(g * 0.6 + grey * 0.3 + 10), int(b * 0.6 + grey * 0.3 + 14), 255)
    sx, sy = split
    for dx, dy in ((0, 0), (0, 1), (-1, 2), (-1, 3), (-2, 4), (-1, 5), (-1, 6), (0, 7)):
        if 0 <= sx + dx < w and 0 <= sy + dy < h and px[sx + dx, sy + dy][3]:
            px[sx + dx, sy + dy] = INK
    im.save(ROOT / 'assets' / 'props' / f'bench-broken-{face}.png')


def consume() -> None:
    rows = Image.open(SRC / 'consume-rows.png').convert('RGBA')
    rows = rows.crop((0, rows.height - 448, 392, rows.height))
    bg = rows.getpixel((0, 0))
    px = rows.load()
    for y in range(rows.height):
        for x in range(rows.width):
            if px[x, y][:3] == bg[:3]:
                px[x, y] = (0, 0, 0, 0)
    out = Image.new('RGBA', (6 * 64, 8 * 64))
    for r in range(8):
        for f in range(6):
            cell = rows.crop(((f + 1) * 56, r * 56, (f + 2) * 56, (r + 1) * 56))
            out.paste(cell, (f * 64 + 4, r * 64 + 4))
    out.save(ROOT / 'assets' / 'characters' / 'mage' / 'consume.png')


if __name__ == '__main__':
    planks()
    room()
    window()
    furnishings()
    facings()
    broken_bench()
    consume()
    fireplace()
    print('wrote the plank atlas, the tower room, its window and furnishings, the fireplace and the consume clip')
