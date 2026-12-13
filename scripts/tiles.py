#!/usr/bin/env python3
"""Builds the 16-tile terrain atlases in assets/tiles/ from the PixelLab tileset previews in art-src/tiles/.

usage: python3 scripts/tiles.py        (needs Pillow)

Each preview is a 4x4 sample map of 32px corner tiles (Wang tiles): every tile is picked by which of its four
corners are the inner terrain. The sample map holds 12 of the 16 corner combinations. The other four are made
here: the two missing inner corners are mirror images of the two that exist, and the two diagonals are put
together from quarters of the single-corner tiles. Replace this step with the real 16-tile sheets once they
can be downloaded from PixelLab (tileset ids are in docs/ASSETS.md).

An atlas is 4 columns by 4 rows. Tile index = NW*1 + NE*2 + SW*4 + SE*8, where a corner counts when it is the
atlas's own terrain (dirt, cobble, water, forest) and not grass. Index 0 is plain grass, 15 is all terrain.
"""
from pathlib import Path
from PIL import Image, ImageOps

T = 32
ROOT = Path(__file__).resolve().parent.parent
# which corners of the sample map are the preview's inner terrain (5x5 corner points around 4x4 tiles)
INNER = [
    [0, 0, 0, 0, 0],
    [0, 0, 1, 1, 0],
    [0, 1, 1, 1, 0],
    [0, 1, 1, 0, 0],
    [0, 0, 0, 0, 0],
]
# preview file -> (atlas name, True when grass is the preview's inner terrain)
SHEETS = {
    'grass_dirt': ('dirt', True),
    'grass_cobble': ('cobble', False),
    'water_grass': ('water', True),
    'grass_forest': ('forest', False),
}


def mask(nw: int, ne: int, sw: int, se: int) -> int:
    return nw | ne << 1 | sw << 2 | se << 3


def build(src: Path, grass_inner: bool) -> Image.Image:
    im = Image.open(src).convert('RGBA')
    tiles: dict[int, Image.Image] = {}
    for ty in range(4):
        for tx in range(4):
            m = mask(INNER[ty][tx], INNER[ty][tx + 1], INNER[ty + 1][tx], INNER[ty + 1][tx + 1])
            tiles.setdefault(m, im.crop((tx * T, ty * T, tx * T + T, ty * T + T)))
    # the two missing inner corners: mirror the ones we have
    tiles.setdefault(mask(1, 0, 1, 1), ImageOps.mirror(tiles[mask(0, 1, 1, 1)]))
    tiles.setdefault(mask(1, 1, 0, 1), ImageOps.mirror(tiles[mask(1, 1, 1, 0)]))
    # the two diagonals: each quarter comes from the tile where only that corner is inner (or from the plain tile)
    h = T // 2
    quarters = {'nw': (0, 0), 'ne': (h, 0), 'sw': (0, h), 'se': (h, h)}
    single = {'nw': mask(1, 0, 0, 0), 'ne': mask(0, 1, 0, 0), 'sw': mask(0, 0, 1, 0), 'se': mask(0, 0, 0, 1)}
    for m, inner in ((mask(0, 1, 1, 0), ('ne', 'sw')), (mask(1, 0, 0, 1), ('nw', 'se'))):
        if m in tiles:
            continue
        t = Image.new('RGBA', (T, T))
        for q, (x, y) in quarters.items():
            t.paste(tiles[single[q] if q in inner else 0].crop((x, y, x + h, y + h)), (x, y))
        tiles[m] = t
    assert len(tiles) == 16
    atlas = Image.new('RGBA', (4 * T, 4 * T))
    for m, t in tiles.items():
        out = (~m & 15) if grass_inner else m  # atlas index counts the non-grass corners
        atlas.paste(t, (out % 4 * T, out // 4 * T))
    return atlas


def main() -> None:
    for name, (out, grass_inner) in SHEETS.items():
        atlas = build(ROOT / 'art-src' / 'tiles' / f'{name}.png', grass_inner)
        dest = ROOT / 'assets' / 'tiles' / f'{out}.png'
        atlas.save(dest)
        print(dest.relative_to(ROOT))


if __name__ == '__main__':
    main()
