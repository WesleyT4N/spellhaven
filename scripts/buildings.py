"""The buildings and the town's small structures, seen from a high three-quarter camera: `npm run buildings`.

Reads the PixelLab map objects kept as they came in art-src/buildings/ and writes assets/props/<name>.png.
PixelLab stands each building on a grey paving slab; this cuts the slab away, keeps the building's own pixels
and trims the picture to them. The stall, board, well, barrel, hay, lamp post and signpost are only trimmed. The hearth, the forge and
Wick's lantern also get their other look here (cold, hot, lit), made from the same picture so the two line up to the pixel. It prints each sprite's size, the centre of its front wall and the wall's half
width, which are the numbers the area files (src/game/areas/town.ts, hill.ts) need.
"""
from collections import deque
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'buildings'
PROPS = ROOT / 'assets' / 'props'

ON_A_SLAB = ['inn', 'cottage', 'smithy', 'farmhouse', 'tower']
TRIM_ONLY = ['stall', 'board', 'well', 'barrel', 'hay', 'lamp', 'sign']
INSIDE = (42, 26, 20, 255)   # the dark inside of the stall, behind its goods


def slab(p):
    """Is this pixel paving (grey or grey-blue) or nothing at all?"""
    r, g, b, a = p
    if a < 128:
        return True
    if max(r, g, b) - min(r, g, b) < 26 and max(r, g, b) > 60:
        return True
    return b >= r + 6 and b >= g - 2 and max(r, g, b) - min(r, g, b) < 70


def biggest_piece(im):
    """Clear everything but the largest connected piece (corners count as touching)."""
    px = im.load(); w, h = im.size
    seen = set(); best = []
    for y0 in range(h):
        for x0 in range(w):
            if px[x0, y0][3] < 128:
                px[x0, y0] = (0, 0, 0, 0); continue
            if (x0, y0) in seen:
                continue
            piece = [(x0, y0)]; seen.add((x0, y0)); i = 0
            while i < len(piece):
                x, y = piece[i]; i += 1
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        n = (x + dx, y + dy)
                        if 0 <= n[0] < w and 0 <= n[1] < h and n not in seen and px[n][3] >= 128:
                            seen.add(n); piece.append(n)
            loser = piece if len(piece) <= len(best) else best
            for p in loser:
                px[p] = (0, 0, 0, 0)
            if len(piece) > len(best):
                best = piece


def cut_slab(im):
    """Flood the paving away from the bottom and the lower sides; it stops at the walls."""
    px = im.load(); w, h = im.size
    queue = deque([(x, h - 1) for x in range(w)])
    for y in range(h // 2, h):
        queue.append((0, y)); queue.append((w - 1, y))
    gone = set()
    while queue:
        x, y = queue.popleft()
        if (x, y) in gone or not (0 <= x < w and h * 0.45 <= y < h) or not slab(px[x, y]):
            continue
        gone.add((x, y))
        queue.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    for p in gone:
        px[p] = (0, 0, 0, 0)
    biggest_piece(im)
    return im.crop(im.getbbox())


def wall(im):
    """The front wall near the ground: its left and right edge."""
    px = im.load(); w, h = im.size
    row = [x for x in range(w) if px[x, h - 30][3]]
    return row[0], row[-1]


def smithy_fixes(im):
    """PixelLab lit the ground under the smithy's door and the cut took a grey corner stone with the slab."""
    px = im.load(); w, h = im.size
    for y in range(h - 22, h):            # the pool of light
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and r > 190 and g > 150 and b < 200 and r - b > 40:
                px[x, y] = (0, 0, 0, 0)
    left, right = wall(im)
    for y in range(h - 24, h):            # the right corner stone: the left one, mirrored
        for x in range(right - 26, w):
            sx = left + (right - x)
            px[x, y] = px[sx, y] if 0 <= sx < w else (0, 0, 0, 0)
    for y in range(h - 8, h):             # specks left of the light
        for x in range(w):
            near = sum(1 for dx in (-1, 0, 1) for dy in (-1, 0, 1)
                       if 0 <= x + dx < w and 0 <= y + dy < h and px[x + dx, y + dy][3])
            if px[x, y][3] and near <= 2:
                px[x, y] = (0, 0, 0, 0)
    return im.crop(im.getbbox())


def fill_inside(im):
    """Paint the see-through gaps that are closed in on every side (the stall's dark inside)."""
    px = im.load(); w, h = im.size
    queue = deque([(x, y) for x in range(w) for y in (0, h - 1)] + [(x, y) for y in range(h) for x in (0, w - 1)])
    outside = set()
    while queue:
        x, y = queue.popleft()
        if (x, y) in outside or not (0 <= x < w and 0 <= y < h) or px[x, y][3] >= 128:
            continue
        outside.add((x, y))
        queue.extend([(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)])
    for y in range(h):
        for x in range(w):
            if px[x, y][3] < 128 and (x, y) not in outside:
                px[x, y] = INSIDE
    return im


def fire(p):
    """Is this pixel flame: 0 no, 1 the orange of it, 2 its yellow heart?"""
    r, g, b, a = p
    if a < 128 or r < 200 or b > 140 or r - b < 90 or g < 80:
        return 0
    return 2 if g > 180 else 1


def refire(im, heart, flame):
    """A copy with the flame's two colours swapped for others."""
    out = im.copy(); px = out.load()
    for y in range(out.height):
        for x in range(out.width):
            f = fire(px[x, y])
            if f:
                px[x, y] = heart if f == 2 else flame
    return out


def hearth():
    """Maren's hearth: lit as PixelLab drew it, and cold, its fire turned to ash."""
    lit = Image.open(SRC / 'hearth.png').convert('RGBA')
    lit = lit.crop(lit.getbbox())
    lit.save(PROPS / 'hearth.png')
    refire(lit, (84, 67, 90, 255), (42, 34, 48, 255)).save(PROPS / 'hearth-cold.png')
    print(f'hearth: {lit.width} by {lit.height}')


def lantern():
    """Wick's lantern: dark, its candle out, and lit, its glass warmed through."""
    src = Image.open(SRC / 'lantern.png').convert('RGBA')
    src = src.crop(src.getbbox())
    dark = src.copy(); lit = src.copy()
    sp = src.load(); dp = dark.load(); lp = lit.load()
    for y in range(10, 26):               # the lantern's head
        for x in range(src.width):
            r, g, b, a = sp[x, y]
            if not a:
                continue
            candle = r > 150 and g > 130 and b < 140
            glass = g >= r and g + 4 >= b and r + g + b > 230 and not candle
            if candle:
                dp[x, y] = (89, 107, 111, 255); lp[x, y] = (255, 246, 230, 255)
            elif glass:
                lp[x, y] = (255, 246, 230, 255) if r + g + b > 380 else (230, 190, 102, 255) if r + g + b > 280 else (255, 176, 74, 255)
    dark.save(PROPS / 'lantern.png')
    lit.save(PROPS / 'lantern-lit.png')
    print(f'lantern: {src.width} by {src.height}')


SPARK_ROOM = 5   # clear rows above the forge's chimney, for the hot forge's sparks


def forge():
    """Isolde's forge: banked to a dull red, and hot, its fire swollen and white with sparks off the chimney."""
    src = Image.open(SRC / 'forge.png').convert('RGBA')
    px = src.load()
    for y in range(src.height):           # the pale rim of the slab PixelLab stood it on
        for x in range(src.width):
            r, g, b, a = px[x, y]
            if a and (a < 250 or (min(r, g, b) > 150 and max(r, g, b) - min(r, g, b) < 40 and y > src.height * 0.75)):
                px[x, y] = (0, 0, 0, 0)
    biggest_piece(src)
    src = src.crop(src.getbbox())
    src = src.crop((0, 0, src.width, src.height - 2))   # the slab's shadow under the base
    src = src.crop(src.getbbox())
    base = Image.new('RGBA', (src.width, src.height + SPARK_ROOM), (0, 0, 0, 0))
    base.paste(src, (0, SPARK_ROOM))
    refire(base, (242, 107, 58, 255), (122, 31, 43, 255)).save(PROPS / 'forge.png')
    hot = refire(base, (255, 246, 230, 255), (255, 176, 74, 255))
    bp = base.load(); hp = hot.load(); w, h = base.size
    for y in range(h):                    # the fire swells a pixel into whatever is not ink
        for x in range(w):
            if fire(bp[x, y]):
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < w and 0 <= ny < h and bp[nx, ny][3] and not fire(bp[nx, ny]) and sum(bp[nx, ny][:3]) > 150:
                        hp[nx, ny] = (242, 107, 58, 255)
    top = [x for x in range(w) if bp[x, SPARK_ROOM][3]]
    cx = (top[0] + top[-1]) // 2
    for dx, dy, c in ((-5, 3, (242, 107, 58, 255)), (4, 1, (242, 107, 58, 255)), (0, 2, (230, 190, 102, 255)), (-2, 0, (230, 190, 102, 255)), (6, 3, (242, 107, 58, 255))):
        hp[cx + dx, dy] = c
    hot.save(PROPS / 'forge-hot.png')
    print(f'forge: {base.width} by {base.height}')


def main():
    hearth(); forge(); lantern()
    for name in ON_A_SLAB:
        im = cut_slab(Image.open(SRC / f'{name}.png').convert('RGBA'))
        if name == 'smithy':
            im = smithy_fixes(im)
        im.save(PROPS / f'{name}.png')
        left, right = wall(im)
        print(f'{name}: {im.width} by {im.height}, wall centre x {(left + right) // 2}, wall half width {(right - left + 1) // 2}')
    for name in TRIM_ONLY:
        im = Image.open(SRC / f'{name}.png').convert('RGBA')
        im = im.crop(im.getbbox())
        if name == 'stall':
            im = fill_inside(im)
        im.save(PROPS / f'{name}.png')
        print(f'{name}: {im.width} by {im.height}')


if __name__ == '__main__':
    main()
