#!/usr/bin/env python3
"""Builds the ground art in assets/tiles/ and assets/decals/ from the PixelLab sources in art-src/.

usage: python3 scripts/tiles.py        (needs Pillow; running it again gives the same files)

Sources
  art-src/tiles/<terrain>_sheet.png   the 16-tile PixelLab sheet joining that terrain with grass (32px corner
                                      tiles, also called Wang tiles), with a wavy border. Tiles are in PixelLab's
                                      own order; this script finds each tile's corners by looking at it.
  art-src/tiles/grass_<x>.png         the first, straight-edged sets' sample maps. Only their colours are read:
                                      the new sheets are snapped to them, so the lips stay in the Inkwell palette.
  art-src/decals/<name>.png           small ground details as PixelLab drew them (32x32, transparent).

  art-src/tiles/shore_sheet.png       the same kind of sheet joining the sea with the beach's sand.

Outputs, for each terrain T of dirt, cobble, water, forest, sand
  assets/tiles/T.png        4x4 atlas. Tile index = NW*1 + NE*2 + SW*4 + SE*8, counting the corners that are T
                            and not grass. Index 0 is plain grass, 15 is all T.
  assets/tiles/T-over.png   the same atlas with the grass cut out (dirt, cobble, water and sand only), to lay over
                            another terrain where two of them meet.
  assets/tiles/T-fill.png   a strip of plain tiles of T that all join each other, so the ground does not repeat
                            one tile. Also grass-fill.png. For the flat terrains the small marks of the plain
                            tile (tufts, specks, leaves, ripples) are cut out and scattered again. The cobbles
                            have one plain tile, all grey.
  assets/tiles/cobble-stones.png, .json   every stone of that tile as a cream sprite and where it goes, so the
                            map can pick which stones are cream (src/game/ground.ts) and the paving does not
                            repeat.
  assets/tiles/shore.png    4x4 atlas of water meeting sand. Tile index counts the corners that are water.
  assets/decals/<name>.png  the decals, trimmed.
"""
import json
import random
from collections import Counter, deque
from pathlib import Path
from PIL import Image

T = 32
ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src'
OUT = ROOT / 'assets'

GRASS = (0x2f, 0x8a, 0x4a)
# the beach's sand, its specks, and the wet sand and foam of the shore: colours the first sets never had
SAND, SAND_SPECK, WET_SAND, FOAM = (0xe6, 0xd3, 0xa3), (0xcd, 0xb4, 0x7f), (0xd2, 0xb9, 0x83), (0xff, 0xf6, 0xe6)
SAND_LIGHT = (0xf4, 0xe7, 0xc3)
# the same three as PixelLab drew them, a bright yellow: the sheets are snapped to these and then recoloured
RAW_SAND = {(0xfc, 0xf3, 0xb2): SAND, (0xef, 0xe1, 0x92): SAND_SPECK, (0xe4, 0xce, 0x86): WET_SAND}
WATER = (0x2f, 0x6f, 0xc0)
# terrain -> (old sample map for the palette, its flat colour, how many plain tiles to make)
TERRAINS = {
    'dirt': ('grass_dirt', (0xdd, 0x9a, 0x55), 5),
    'cobble': ('grass_cobble', (0xc9, 0xbc, 0xc4), 1),
    'water': ('water_grass', (0x2f, 0x6f, 0xc0), 4),
    'forest': ('grass_forest', (0x1f, 0x4a, 0x3a), 6),
    'sand': ('grass_dirt', SAND, 6),
}
GRASS_FILLS = 8
OVERLAYS = ('dirt', 'cobble', 'water', 'sand')
# colours that only ever belong to grass and its lip, and darks that belong to it when they touch those
GREENS = {GRASS, (0xc6, 0xea, 0x7a), (0x6f, 0xc4, 0x5a)}
GRASS_DARKS = {(0x1f, 0x4a, 0x3a), (0x2a, 0x22, 0x30)}
DECALS = ['daisies', 'buttercups', 'pebbles', 'tuft', 'moss', 'leaves', 'twigs', 'lilypad', 'mushrooms', 'starfish', 'seaweed']


def snap(im: Image.Image, palette: list[tuple[int, int, int]]) -> Image.Image:
    """Every pixel becomes the nearest palette colour."""
    cache: dict[tuple[int, int, int], tuple[int, int, int]] = {}
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            c = (r, g, b)
            if c not in cache:
                cache[c] = min(palette, key=lambda p: (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2)
            px[x, y] = (*cache[c], 255)
    return out


def palette_of(im: Image.Image, least: int = 12) -> list[tuple[int, int, int]]:
    counts = Counter(p[:3] for p in im.convert('RGBA').get_flattened_data())
    return [c for c, n in counts.items() if n >= least]


def wang(sheet: Image.Image, flat: tuple[int, int, int], other: tuple[int, int, int] = GRASS) -> dict[int, Image.Image]:
    """The 16 tiles by corner mask (a corner counts when it shows the terrain's flat colour more than `other`, the
    flat colour of what it is joined with: grass unless said)."""
    tiles: dict[int, Image.Image] = {}
    for ty in range(4):
        for tx in range(4):
            t = sheet.crop((tx * T, ty * T, tx * T + T, ty * T + T))
            m = 0
            for i, (cx, cy) in enumerate(((0, 0), (T - 6, 0), (0, T - 6), (T - 6, T - 6))):
                px = [t.getpixel((cx + x, cy + y))[:3] for x in range(6) for y in range(6)]
                if sum(p == flat for p in px) > sum(p == other for p in px):
                    m |= 1 << i
            assert m not in tiles, f'two tiles with corners {m}'
            tiles[m] = t
    assert len(tiles) == 16
    return tiles


# the dark line drawn along a cut edge, so the terrain keeps an outline where it lies over another one
CUT_LINE = {'dirt': (0x6a, 0x3d, 0x1f), 'cobble': (0x54, 0x43, 0x5a), 'water': (0x1e, 0x3a, 0x6a), 'sand': (0xa0, 0x6c, 0x57)}


def cut_grass(tile: Image.Image, line: tuple[int, int, int]) -> Image.Image:
    """The tile with its grass made transparent, and a dark line along the cut."""
    out = tile.copy()
    px = out.load()
    grass = {(x, y) for y in range(T) for x in range(T) if px[x, y][:3] in GREENS}
    for _ in range(3):  # tuft shadows and the lip's dark line, growing in from the grass they touch
        more = {(x, y) for y in range(T) for x in range(T) if (x, y) not in grass and px[x, y][:3] in GRASS_DARKS
                and any((x + dx, y + dy) in grass for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))}
        grass |= more
    for x, y in grass:
        px[x, y] = (0, 0, 0, 0)
    for y in range(T):
        for x in range(T):
            if (x, y) not in grass and any((x + dx, y + dy) in grass for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                px[x, y] = (*line, 255)
    return out


def parts(tile: Image.Image, is_ground) -> list[set[tuple[int, int]]]:
    """Groups of touching pixels that are not ground (diagonals count as touching)."""
    px = tile.load()
    seen: set[tuple[int, int]] = set()
    out = []
    for y in range(T):
        for x in range(T):
            if (x, y) in seen or is_ground(px[x, y][:3]):
                continue
            group, todo = set(), deque([(x, y)])
            seen.add((x, y))
            while todo:
                cx, cy = todo.popleft()
                group.add((cx, cy))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        n = (cx + dx, cy + dy)
                        if 0 <= n[0] < T and 0 <= n[1] < T and n not in seen and not is_ground(px[n][:3]):
                            seen.add(n)
                            todo.append(n)
            out.append(group)
    return out


def touches_edge(group: set[tuple[int, int]]) -> bool:
    return any(x in (0, T - 1) or y in (0, T - 1) for x, y in group)


def scatter_fills(plain: Image.Image, flat: tuple[int, int, int], count: int, rng: random.Random) -> Image.Image:
    """Plain tiles of a flat terrain: its marks scattered afresh, from nearly bare to busy, clear of the edges."""
    px = plain.load()
    marks = [g for g in parts(plain, lambda c: c == flat) if not touches_edge(g) and len(g) <= 60]
    strip = Image.new('RGBA', (count * T, T))
    for i in range(count):
        tile = Image.new('RGBA', (T, T), (*flat, 255))
        want = round(len(marks) * (0.25 + 0.95 * i / max(1, count - 1)))
        used: list[tuple[int, int, int, int]] = []
        for _ in range(want * 8):
            if len([u for u in used]) >= want:
                break
            g = rng.choice(marks)
            x0, y0 = min(x for x, _ in g), min(y for _, y in g)
            w, h = max(x for x, _ in g) - x0 + 1, max(y for _, y in g) - y0 + 1
            ox, oy = rng.randint(1, T - 1 - w), rng.randint(1, T - 1 - h)
            if any(ox < ux + uw + 2 and ux < ox + w + 2 and oy < uy + uh + 2 and uy < oy + h + 2 for ux, uy, uw, uh in used):
                continue
            used.append((ox, oy, w, h))
            for x, y in g:
                tile.putpixel((ox + x - x0, oy + y - y0), px[x, y])
        strip.paste(tile, (i * T, 0))
    return strip


def soften_sand(im: Image.Image) -> Image.Image:
    """PixelLab's bright yellow sand in the game's softer sand colours."""
    out = im.copy()
    out.putdata([(*RAW_SAND[p[:3]], p[3]) if p[:3] in RAW_SAND else p for p in out.get_flattened_data()])
    return out


def grain(tile: Image.Image, rng: random.Random, share: float = 0.035) -> Image.Image:
    """Grains on a tile's open sand: single dark and light pixels, only where every pixel around is plain sand,
    so they never touch a border and a tile still joins its neighbours."""
    out = tile.copy()
    px, src = out.load(), tile.load()
    for y in range(1, T - 1):
        for x in range(1, T - 1):
            if all(src[x + dx, y + dy][:3] == SAND and src[x + dx, y + dy][3] == 255 for dx in (-1, 0, 1) for dy in (-1, 0, 1)) and rng.random() < share:
                px[x, y] = (*(SAND_SPECK if rng.random() < 0.6 else SAND_LIGHT), 255)
    return out


# small marks for the open sand: wind ripples, a dimple with a lit rim, a pair of pebbles ('d' dark, 'l' light)
SAND_MARKS = [
    ['.dd...dd.', 'd..ddd..d'],
    ['..ddd....', 'dd...ddd.', '........d'],
    ['.ddd.', 'd...d', '.lll.'],
    ['dd....', '.lddd.', '...lld'],
    ['d.d', '.l.'],
    ['.dddd..', 'd....dd', '.......'],
    ['l.', 'dl', '.d'],
]


def sand_fills(count: int, rng: random.Random) -> Image.Image:
    """Plain sand tiles with texture: grains everywhere and a few ripples and dimples, clear of the edges so the
    tiles all join each other. They go from nearly bare to busy."""
    strip = Image.new('RGBA', (count * T, T))
    for i in range(count):
        tile = Image.new('RGBA', (T, T), (*SAND, 255))
        used: list[tuple[int, int, int, int]] = []
        for _ in range(60):
            if len(used) >= 1 + i:
                break
            m = rng.choice(SAND_MARKS)
            w, h = len(m[0]), len(m)
            ox, oy = rng.randint(2, T - 2 - w), rng.randint(2, T - 2 - h)
            if any(ox < ux + uw + 3 and ux < ox + w + 3 and oy < uy + uh + 3 and uy < oy + h + 3 for ux, uy, uw, uh in used):
                continue
            used.append((ox, oy, w, h))
            for y, row in enumerate(m):
                for x, ch in enumerate(row):
                    if ch != '.':
                        tile.putpixel((ox + x, oy + y), (*(SAND_SPECK if ch == 'd' else SAND_LIGHT), 255))
        strip.paste(grain(tile, rng, 0.03), (i * T, 0))
    return strip


GREY, CREAM = (0xc9, 0xbc, 0xc4), (0xf3, 0xcf, 0xa0)


def all_grey(im: Image.Image) -> Image.Image:
    """The cobbles with every cream stone made grey: which stones are cream is decided on the map instead."""
    out = im.copy()
    px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            if px[x, y][:3] == CREAM:
                px[x, y] = (*GREY, 255)
    return out


def cobble_stones(plain: Image.Image) -> tuple[Image.Image, list[dict]]:
    """
    Every stone of the plain cobble tile as a cream sprite, to draw over the grey paving. The tile repeats, so a
    stone that runs off one edge carries on at the opposite edge: those are put back together, and `over` lists
    the neighbouring tiles such a stone reaches into ([1, 0] is the tile to the east).
    """
    px = plain.load()
    stone = lambda x, y: px[x % T, y % T][:3] in (GREY, CREAM)  # noqa: E731
    seen: set[tuple[int, int]] = set()
    stones = []
    for y0 in range(T):
        for x0 in range(T):
            if (x0, y0) in seen or not stone(x0, y0):
                continue
            group, todo = set(), deque([(x0, y0)])
            seen.add((x0, y0))
            while todo:  # walks off the tile and round again, keeping unwrapped positions
                cx, cy = todo.popleft()
                group.add((cx, cy))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    n = (cx + dx, cy + dy)
                    if (n[0] % T, n[1] % T) not in seen and stone(*n) and abs(n[0] - x0) < T and abs(n[1] - y0) < T:
                        seen.add((n[0] % T, n[1] % T))
                        todo.append(n)
            if len(group) >= 12:
                stones.append(group)
    sheet = Image.new('RGBA', (sum(max(x for x, _ in g) - min(x for x, _ in g) + 2 for g in stones), max(max(y for _, y in g) - min(y for _, y in g) + 1 for g in stones)))
    rows, sx = [], 0
    for g in stones:
        gx, gy = min(x for x, _ in g), min(y for _, y in g)
        w, h = max(x for x, _ in g) - gx + 1, max(y for _, y in g) - gy + 1
        for x, y in g:
            sheet.putpixel((sx + x - gx, y - gy), (*CREAM, 255))
        over = sorted({(x // T, y // T) for x, y in g} - {(0, 0)})
        rows.append({'sx': sx, 'w': w, 'h': h, 'dx': gx, 'dy': gy, 'over': [list(o) for o in over]})
        sx += w + 1
    return sheet, rows


def atlas(tiles: dict[int, Image.Image]) -> Image.Image:
    out = Image.new('RGBA', (4 * T, 4 * T))
    for m, t in tiles.items():
        out.paste(t, (m % 4 * T, m // 4 * T))
    return out


def main() -> None:
    rng = random.Random(20261213)
    made = []
    grass_plain = None
    for name, (old, flat, fills) in TERRAINS.items():
        pal = palette_of(Image.open(SRC / 'tiles' / f'{old}.png'))
        if name == 'sand':  # the sample map is only read for its greens: the sand keeps its own colours
            pal = [c for c in pal if c in GREENS | GRASS_DARKS] + list(RAW_SAND)[:2]
        sheet = snap(Image.open(SRC / 'tiles' / f'{name}_sheet.png').convert('RGBA'), pal)
        if name == 'cobble':
            sheet = all_grey(sheet)
        if name == 'sand':
            sheet = soften_sand(sheet)
        tiles = wang(sheet, flat)
        if name == 'sand':  # the sand has its own dice, so adding it left every older strip as it was
            sand_rng = random.Random(20261215)
            tiles = {m: grain(t, sand_rng) for m, t in tiles.items()}
        atlas(tiles).save(OUT / 'tiles' / f'{name}.png')
        made.append(f'tiles/{name}.png')
        if name in OVERLAYS:
            atlas({m: cut_grass(t, CUT_LINE[name]) for m, t in tiles.items()}).save(OUT / 'tiles' / f'{name}-over.png')
            made.append(f'tiles/{name}-over.png')
        if name == 'cobble':
            strip = tiles[15]
            stones, rows = cobble_stones(tiles[15])
            stones.save(OUT / 'tiles' / 'cobble-stones.png')
            (OUT / 'tiles' / 'cobble-stones.json').write_text(json.dumps({'stones': rows}, indent=1) + '\n')
            made.append('tiles/cobble-stones.png')
        else:
            strip = sand_fills(fills, sand_rng) if name == 'sand' else scatter_fills(tiles[15], flat, fills, rng)
        strip.save(OUT / 'tiles' / f'{name}-fill.png')
        made.append(f'tiles/{name}-fill.png')
        grass_plain = grass_plain or tiles[0]
    # the shore: sea meeting sand with no grass between, foam along the line. Tile index counts the WATER corners
    water_pal = [c for c in palette_of(Image.open(SRC / 'tiles' / 'water_grass.png')) if c not in GREENS | GRASS_DARKS]
    shore = soften_sand(snap(Image.open(SRC / 'tiles' / 'shore_sheet.png').convert('RGBA'), water_pal + list(RAW_SAND) + [FOAM]))
    atlas({m: grain(t, sand_rng) for m, t in wang(shore, WATER, SAND).items()}).save(OUT / 'tiles' / 'shore.png')
    made.append('tiles/shore.png')
    scatter_fills(grass_plain, GRASS, GRASS_FILLS, rng).save(OUT / 'tiles' / 'grass-fill.png')
    made.append('tiles/grass-fill.png')

    (OUT / 'decals').mkdir(exist_ok=True)
    for name in DECALS:
        im = Image.open(SRC / 'decals' / f'{name}.png').convert('RGBA')
        if name == 'moss':  # PixelLab drew two stray posts through it: keep only the clump
            px = im.load()
            for y in range(T):
                for x in range(T):
                    if not (10 <= y <= 24) or (x in (7, 8, 21, 22) and not (12 <= y <= 22)):
                        px[x, y] = (0, 0, 0, 0)
        im.crop(im.getbbox()).save(OUT / 'decals' / f'{name}.png')
        made.append(f'decals/{name}.png')
    print('\n'.join(made))


if __name__ == '__main__':
    main()
