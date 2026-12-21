"""Draws the living ground's art: assets/tiles/land.png, a sheet of cells 16 pixels square (half a tile), 48 to a row.
Run: npm run landart (Python with Pillow).

In most rows a cell is picked by its neighbours, N*1 + E*2 + S*4 + W*8, where a letter is 1 when the cell on that side
is the same kind of ground, so cells side by side make one shape with an uneven rim. Each comes three times over, 16
columns apart, with a rim and specks of its own, and all of them meet at the cells' edges. The rows:
  0      a dry ditch
  1-4    a ditch with water in it, four frames of it moving
  5      ash
  6      ash with embers still in it, under a fire
  7      the dry straw floor tall grass stands on
  8      wildflowers, 16 to pick from (see-through, laid over the ash they come up in)
  9      fresh green shoots, 16 to pick from, for the banks of running water (see-through)"""
import math, os, random
from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'tiles', 'land.png')
rgb = lambda h: (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)
N, E, S, W = 1, 2, 4, 8
T, ROWS, WAYS = 16, 10, 3
sheet = Image.new('RGBA', (T * 16 * WAYS, T * ROWS), (0, 0, 0, 0))

def inset(side, t, seed, deep):
    """How far an open side's rim sits in from the cell's edge at position t along it."""
    # a low swell or a nick somewhere along it, and always the same at both ends, where the next cell's rim takes over
    r = random.Random(seed * 977 + side * 131)
    a, b, w, v = r.randrange(3, 7), r.randrange(8, 13), r.randrange(1, 3), r.randrange(1, 3)
    return deep + (1 if abs(t - a) <= w else 0) + (1 if abs(t - b) <= v else 0)

def shape(mask, seed, deep):
    """Which pixels of a cell belong to it, for one set of neighbours, with open corners rounded off."""
    out = [[True] * T for _ in range(T)]
    for y in range(T):
        for x in range(T):
            if (not mask & N and y < inset(N, x, seed, deep)) or (not mask & S and T - 1 - y < inset(S, x, seed, deep)) \
               or (not mask & W and x < inset(W, y, seed, deep)) or (not mask & E and T - 1 - x < inset(E, y, seed, deep)): out[y][x] = False
            for v, h, cy, cx in ((N, W, 0, 0), (N, E, 0, 15), (S, W, 15, 0), (S, E, 15, 15)):
                if not mask & v and not mask & h:
                    oy, ox = abs(y - cy), abs(x - cx)
                    if oy < 6 and ox < 6 and (6 - oy) ** 2 + (6 - ox) ** 2 > 22: out[y][x] = False
    return out

def rim(ins, mask, x, y):
    """How many pixels inside the rim this one is (1 at the rim itself), looking only across open sides; big in the middle."""
    best = 9
    for dx, dy in ((0, -1), (1, 0), (0, 1), (-1, 0)):
        for d in range(1, 5):
            nx, ny = x + dx * d, y + dy * d
            if not (0 <= nx < T and 0 <= ny < T): break
            if not ins[ny][nx]: best = min(best, d); break
    return best

def ditch(row, frame):
    lip, deep, dark, mid, light = map(rgb, ('5a3423', '3c2430', '54332f', '6d4433', '8a5a3c'))
    w0, w1, w2, foam = map(rgb, ('1f4f9c', '2f72c4', '4d9fe4', 'd4f1ff'))
    for way in range(WAYS * 16):
        mask = way % 16
        ins, rnd = shape(mask, 5 + way // 16, 1), random.Random(way + 3)
        for y in range(T):
            for x in range(T):
                if not ins[y][x]: continue
                d = rim(ins, mask, x, y)
                above = next((k for k in range(1, 8) if y - k < 0 and not mask & N or y - k >= 0 and not ins[y - k][x]), 9)
                if frame is None:
                    # a cut bank: a dark lip, its north wall lit from the south, a dark bed with a few pebbles
                    c = lip if d == 1 else (light if above == 2 else mid if above <= 4 else deep if above <= 6 else dark)
                    if d > 2 and above > 6 and rnd.random() < 0.10: c = mid
                else:
                    if d == 1: c = lip
                    elif above == 2: c = mid
                    elif d == 2 or above == 3: c = w0
                    else:
                        # long low ripples that slide by, one frame after the other, and join from cell to cell
                        k = math.sin((x + frame * 4) * math.tau / 16 + math.sin(y * math.tau / 16) * 0.9)
                        c = w2 if k > 0.72 else w1
                        if k > 0.94 and (x * 3 + y * 5 + frame + way // 16 * 3) % 11 < 2: c = foam
                sheet.putpixel((way * T + x, row * T + y), c)

def ash(row, embers):
    dark, mid, light, pale = map(rgb, ('2b2530', '3b343f', '4e4650', '6f6670'))
    hot, warm = rgb('ff8a2a'), rgb('c23a1e')
    for way in range(WAYS * 16):
        mask = way % 16
        ins, rnd = shape(mask, 9 + way // 16, 0), random.Random(way * 7 + row)
        for y in range(T):
            for x in range(T):
                if not ins[y][x]: continue
                d = rim(ins, mask, x, y)
                r = random.Random((x // 2) * 53 + (y // 2) * 97 + way * 11).random()
                c = dark if d == 1 else mid if r < 0.62 else light if r < 0.93 else dark
                if not embers and rnd.random() < 0.03: c = pale
                if embers and d > 1 and r > 0.7: c = hot if r > 0.88 else warm
                # the rim breaks up into the grass
                if d == 1 and rnd.random() < 0.35: continue
                sheet.putpixel((way * T + x, row * T + y), c)

def straw(row):
    a, b, c0 = map(rgb, ('b98a36', '9a6f2c', 'd6aa4c'))
    for way in range(WAYS * 16):
        mask = way % 16
        ins, rnd = shape(mask, 13 + way // 16, 0), random.Random(way * 5)
        for y in range(T):
            for x in range(T):
                if not ins[y][x]: continue
                d = rim(ins, mask, x, y)
                if d <= 2 and rnd.random() < (0.6 if d == 1 else 0.3): continue
                r = random.Random(x * 71 + (y // 3) * 29 + way).random()
                sheet.putpixel((way * T + x, row * T + y), b if r < 0.4 else c0 if r > 0.86 else a)

def flowers(row):
    petals = [('f7c1e0', 'e56bb0'), ('fff3f0', 'f2b8c6'), ('b7a4ff', '7b5ce0'), ('ffe27a', 'f2a93b')]
    leaf, stem, ink = rgb('6cd06a'), rgb('2f9150'), rgb('1a1420')
    for i in range(16):
        r = random.Random(i * 31 + 4)
        for _ in range(9):
            x, y = r.randrange(1, 15), r.randrange(2, 15)
            sheet.putpixel((i * T + x, row * T + y), leaf if r.random() < 0.5 else stem)
        spots = [(r.randrange(3, 13), r.randrange(4, 7)), (r.randrange(3, 13), r.randrange(10, 13))][: 1 + (i % 3 > 0)]
        for k, (x, y) in enumerate(spots):
            p, q = map(rgb, petals[(i + k) % 4])
            # a head five across: petals two deep, the lower ones in shade, an inked rim under it and a gold eye
            for dy in range(-3, 4):
                for dx in range(-3, 4):
                    d = abs(dx) + abs(dy)
                    if d > 3 or max(abs(dx), abs(dy)) == 3: continue
                    c = rgb('ffd75e') if d == 0 else p if d <= 2 and dx + dy <= 0 else q if d <= 2 else ink if dy > 0 else stem
                    sheet.putpixel((i * T + x + dx, row * T + y + dy), c)

def shoots(row):
    a, b, c0 = map(rgb, ('58c862', '3aa856', '8fe57a'))
    for i in range(16):
        r = random.Random(i * 17 + 2)
        for _ in range(5 + i % 3):
            x, y, h = r.randrange(1, 15), r.randrange(5, 15), r.randrange(2, 5)
            for k in range(h): sheet.putpixel((i * T + min(15, max(0, x + (k > 2) * r.choice((-1, 1)))), row * T + y - k), (b, a, c0, c0)[min(k, 3)])

ditch(0, None)
for f in range(4): ditch(1 + f, f)
ash(5, False); ash(6, True); straw(7); flowers(8); shoots(9)
sheet.save(OUT)
