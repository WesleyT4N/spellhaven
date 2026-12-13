#!/usr/bin/env python3
"""Builds the defense night's art: the sprites in assets/defenses/, its effect sheets in assets/fx/ and its icons
in the UI kit.

usage: npm run defenseart        (python3 scripts/defenseart.py, needs Pillow)

Sources are the PixelLab pictures in art-src/defenses/ (a frost crystal, a wall of roots, a root stake). From them
this makes the sheets the game draws:

  ward.png            the frost ward: the crystal on a flat stone base, a glint sliding down it. Row 2 is dim (nearly spent)
  barrier.png         a raised root barrier across the way. Rows: whole, cracked, nearly through
  barrier-along.png   the same along the way: a row of root stakes running up the screen
  barrier-seed*.png   a barrier asleep in the ground until the night: a line of sprouts
  trap.png            the ember trap: a rune ring on the ground. Rows: three, two and one burst left

The effects (the trap's burst, the ward's pulse, frost on a slowed monster, a barrier rising and breaking, smoke
where a monster walks in, the glint of a defense being set) are drawn here outright, in the same way and palette as
scripts/hitfx.py, and are stand-ins like those. Seeded, so running it again gives the same files.
"""
import json
import math
import random
from pathlib import Path
from PIL import Image

from hitfx import Frame, INK, RAMPS, rgba, sheet

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'defenses'
OUT = ROOT / 'assets' / 'defenses'
FX = ROOT / 'assets' / 'fx'
KIT = ROOT / 'assets' / 'ui'

FROST = ['#2f6fc0', '#5ab6e8', '#fff6e6']
ROOTS = ['#6a3d1f', '#a8642f', '#6fc45a']
SMOKE = ['#2a2230', '#54435a', '#8a7690']
STONE = ['#54435a', '#8a7690', '#c9bcc4']


def px(im: Image.Image, x: int, y: int, hex_: str) -> None:
    if 0 <= x < im.width and 0 <= y < im.height:
        im.putpixel((x, y), rgba(hex_))


def outline(im: Image.Image) -> Image.Image:
    """A 1px black line round everything drawn."""
    out = im.copy()
    a = im.split()[3].load()
    for y in range(im.height):
        for x in range(im.width):
            if a[x, y]:
                continue
            if any(0 <= x + dx < im.width and 0 <= y + dy < im.height and a[x + dx, y + dy] for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                out.putpixel((x, y), INK)
    return out


def strip(rows: list) -> Image.Image:
    """Rows of frames as one sheet: one row per state."""
    w, h = rows[0][0].size
    im = Image.new('RGBA', (w * len(rows[0]), h * len(rows)), (0, 0, 0, 0))
    for r, frames in enumerate(rows):
        for i, f in enumerate(frames):
            im.paste(f, (i * w, r * h))
    return im


# --- sprites -------------------------------------------------------------------------------------------------

def ward() -> list:
    """48x64, 8 frames, 2 rows. The crystal from the source picture on a flat, front-on stone base."""
    src = Image.open(SRC / 'ward.png').convert('RGBA')
    crystal = src.crop((0, 0, 48, 47))
    # keep only the crystal: drop the slanted base that came with it (grey and dark pixels low in the picture)
    blues = {rgba(h)[:3] for h in ['#1e3a6a', '#2f6fc0', '#5ab6e8', '#fff6e6', '#c9bcc4']}
    for y in range(crystal.height):
        for x in range(crystal.width):
            p = crystal.getpixel((x, y))
            if p[3] and (p[:3] not in blues or (y > 40 and p[:3] == rgba('#c9bcc4')[:3])):
                crystal.putpixel((x, y), (0, 0, 0, 0))
    box = crystal.getbbox()
    crystal = crystal.crop(box)
    rows = []
    for dim in (False, True):
        frames = []
        for t in range(8):
            im = Image.new('RGBA', (48, 64), (0, 0, 0, 0))
            # the base: a low slab seen straight on, with a lip
            for y in range(50, 60):
                half = 13 if y < 53 else 15
                for x in range(24 - half, 24 + half):
                    shade = STONE[2] if y in (50, 53) else STONE[1] if x < 24 + half - 5 else STONE[0]
                    px(im, x, y, shade)
            cx = 24 - crystal.width // 2
            im.alpha_composite(crystal, (cx, 51 - crystal.height))
            if dim:
                # nearly spent: the light has gone out of it
                swap = {rgba('#5ab6e8'): rgba('#2f6fc0'), rgba('#2f6fc0'): rgba('#1e3a6a'), rgba('#fff6e6'): rgba('#c9bcc4')}
                for y in range(0, 50):
                    for x in range(48):
                        p = im.getpixel((x, y))
                        if p in swap:
                            im.putpixel((x, y), swap[p])
            else:
                # a glint slides down the crystal, and two motes drift up beside it
                gy = 51 - crystal.height + 4 + t * 5
                for x in range(48):
                    for dy in (0, 1):
                        y = gy + dy - (x - 24) // 3
                        if 0 <= y < 50 and im.getpixel((x, y))[:3] in (rgba('#5ab6e8')[:3], rgba('#2f6fc0')[:3]):
                            px(im, x, y, '#fff6e6')
                for k, side in enumerate((-1, 1)):
                    my = 40 - ((t * 3 + k * 12) % 30)
                    px(im, 24 + side * (13 + (t + k) % 2), my, '#fff6e6' if (t + k) % 3 else '#5ab6e8')
            frames.append(outline(im))
        rows.append(frames)
    return rows


def barrier() -> list:
    """96x48, 1 frame, 3 rows: the wall of roots whole, cracked and nearly through."""
    src = Image.open(SRC / 'root-wall.png').convert('RGBA')
    rng = random.Random(21)
    holes = [(rng.randint(14, 82), rng.randint(8, 34), rng.randint(5, 8)) for _ in range(9)]
    rows = []
    for worn in range(3):
        im = src.copy()
        for hx, hy, r in holes[: worn * 4]:
            for y in range(im.height - 6):
                for x in range(im.width):
                    if (x - hx) ** 2 + ((y - hy) * 0.8) ** 2 <= r * r:
                        im.putpixel((x, y), (0, 0, 0, 0))
        rows.append([outline(im) if worn else im])
    return rows


def barrier_along() -> list:
    """32x112, 1 frame, 3 rows: root stakes in a row running up the screen, fewer as it is broken down."""
    post = Image.open(SRC / 'root-post.png').convert('RGBA')
    post = post.crop(post.getbbox())
    rows = []
    for worn in range(3):
        im = Image.new('RGBA', (32, 112), (0, 0, 0, 0))
        for i in range(6):
            # the far stakes first, so the near ones stand in front
            if worn and i in ((1, 4), (0, 1, 3, 4))[worn - 1]:
                continue
            y = 112 - post.height - (5 - i) * 13 - 1
            im.alpha_composite(post, (16 - post.width // 2 + (1 if i % 2 else -1), y))
        rows.append([im])
    return rows


def seed(across: bool) -> list:
    """A barrier asleep: sprouts in a line of turned earth, swaying a little. 96x16 across, 16x80 along. 4 frames."""
    rng = random.Random(5 if across else 6)
    n = 9 if across else 8
    spots = [(8 + i * 10 + rng.randint(-1, 1), 9 + rng.randint(-1, 1)) if across else (8 + rng.randint(-2, 2), 8 + i * 9 + rng.randint(-1, 1)) for i in range(n)]
    frames = []
    for t in range(4):
        im = Image.new('RGBA', (96, 16) if across else (16, 80), (0, 0, 0, 0))
        for i, (x, y) in enumerate(spots):
            for dx in (-2, -1, 0, 1, 2):
                px(im, x + dx, y + 1, '#6a3d1f' if abs(dx) == 2 else '#a8642f')
            lean = 1 if (t + i) % 4 == 1 else -1 if (t + i) % 4 == 3 else 0
            px(im, x, y, '#2f8a4a')
            px(im, x + lean, y - 1, '#6fc45a')
            px(im, x + lean - 1, y - 2, '#6fc45a')
            px(im, x + lean + 1, y - 2, '#c6ea7a')
        frames.append(outline(im))
    return [frames]


def trap() -> list:
    """40x24, 8 frames, 3 rows: a rune ring on the ground with an ember for each burst left, pulsing."""
    rows = []
    for used in range(3):
        frames = []
        for t in range(8):
            f = Frame(40, 24)
            glow = 0.5 + 0.5 * math.sin(t / 8 * math.tau)
            f.ellipse(20, 12, 16, 8, 2 if glow > 0.3 else 1, 1, (9, 3), t / 8)
            f.ellipse(20, 12, 10, 5, 1, 1)
            # the ember rune in the middle: a small flame
            f.line(20, 8, 17, 13, 2)
            f.line(20, 8, 23, 13, 2)
            f.line(17, 13, 23, 13, 2)
            if glow > 0.6:
                f.d.point((20, 11), fill=3)
            for k in range(3 - used):
                a = math.tau * (k / 3) + t / 8 * math.tau / 3 - math.pi / 2
                x, y = 20 + math.cos(a) * 13, 12 + math.sin(a) * 6.5
                f.disc(x, y, 1.2, 3)
            frames.append(f.render(RAMPS['fire']))
        rows.append(frames)
    return rows


# --- effects -------------------------------------------------------------------------------------------------

def trap_burst() -> list:
    """72x72, 10 frames: flames jump up out of the rune and a ring of fire runs outward along the ground."""
    rng = random.Random(31)
    tongues = [(rng.uniform(-26, 26), rng.uniform(16, 34), rng.uniform(3, 6)) for _ in range(9)]
    out = []
    for t in range(10):
        f = Frame(72, 72)
        k = t / 9
        r = 8 + 26 * (1 - (1 - k) ** 2)
        if t < 8:
            f.ellipse(36, 52, r, r * 0.5, 3 if t < 2 else 2 if t < 5 else 1, 3 if t < 3 else 2 if t < 6 else 1, None if t < 5 else (5, 4))
        for x, h, w in tongues:
            rise = h * math.sin(min(1, k * 1.6) * math.pi * 0.5) * (1 - k * 0.5)
            wide = w * (1 - k)
            if wide < 0.6:
                continue
            for s in range(5):
                q = s / 4
                f.disc(36 + x * (0.6 + 0.4 * k) + math.sin(q * 5 + t) * 1.5, 52 - rise * q, wide * (1 - q * 0.7), 1 if q > 0.7 else 2 if q > 0.3 or t > 4 else 3)
        if t == 0:
            f.disc(36, 50, 13, 3)
        out.append(f.render(RAMPS['fire']))
    return out


def ward_pulse() -> list:
    """136x72, 10 frames: a ring of frost runs out along the ground to the ward's reach, with ice glints on it."""
    out = []
    for t in range(10):
        f = Frame(136, 72)
        k = t / 9
        r = 10 + 54 * (1 - (1 - k) ** 1.8)
        w = 3 if t < 3 else 2 if t < 7 else 1
        f.ellipse(68, 36, r, r * 0.5, 3 if t < 2 else 2 if t < 6 else 1, w, None if t < 6 else (6, 4), t / 3)
        if t < 8:
            for i in range(8):
                a = i / 8 * math.tau + 0.3
                x, y = 68 + math.cos(a) * r, 36 + math.sin(a) * r * 0.5
                f.line(x - 2, y, x + 2, y, 3)
                f.line(x, y - 2, x, y + 2, 3)
        out.append(f.render(FROST))
    return out


def slowed() -> list:
    """32x40, 8 frames, loops: snowflakes turning slowly about a monster, and rime at its feet."""
    out = []
    for t in range(8):
        f = Frame(32, 40)
        f.ellipse(16, 34, 10, 3, 1, 1, (4, 4), t / 8)
        for i in range(4):
            a = i / 4 * math.tau + t / 8 * math.tau
            x, y = 16 + math.cos(a) * 11, 20 + math.sin(a) * 4 - i * 3 + 4
            c = 3 if math.sin(a) > 0 else 2
            f.line(x - 1, y, x + 1, y, c)
            f.line(x, y - 1, x, y + 1, c)
        out.append(f.render(FROST))
    return out


def ward_set() -> list:
    """48x48, 8 frames: a ring closes in on the spot and four glints rise from it, as a defense is set."""
    out = []
    for t in range(8):
        f = Frame(48, 48)
        k = t / 7
        r = 18 * (1 - k) + 4
        if t < 6:
            f.ellipse(24, 34, r, r * 0.5, 3 if t > 3 else 2, 1, (6, 3), t / 4)
        for i in range(4):
            x = 24 + (i - 1.5) * 7
            y = 34 - k * (14 + i % 2 * 6)
            if t > 1:
                f.line(x, y - 1, x, y + 1, 3)
                if t < 6:
                    f.line(x - 1, y, x + 1, y, 3)
        out.append(f.render(RAMPS['gold']))
    return out


def barrier_fx(across: bool, breaking: bool) -> list:
    """Earth and leaves thrown up along a barrier's line as it rises, or splinters as it breaks. 10 frames."""
    w, h = (120, 72) if across else (56, 124)
    rng = random.Random((41 if across else 43) + (5 if breaking else 0))
    bits = []
    for _ in range(22 if breaking else 16):
        along = rng.uniform(-1, 1)
        bits.append((along, rng.uniform(-1, 1), rng.uniform(10, 30 if breaking else 22), rng.uniform(1.2, 3.4), rng.choice([1, 1, 2, 3])))
    out = []
    for t in range(10):
        f = Frame(w, h)
        k = t / 9
        for along, drift, up, size, c in bits:
            bx = w / 2 + (along * 40 if across else drift * 6)
            by = (h - 16) + (drift * 3 if across else along * 34 - 20)
            spread = (drift * 14 if across else drift * 16) * k * (1.6 if breaking else 1)
            y = by - up * math.sin(min(1, k * 1.15) * math.pi) * (1 if breaking else 0.8) + (k * k * 10 if breaking else 0)
            r = size * (1 - k ** 2)
            if r < 0.5:
                continue
            if breaking and c == 1:
                f.line(bx + spread - r, y - r, bx + spread + r, y + r, 1, 1)
            else:
                f.disc(bx + spread, y, r, c)
        if t < 3 and not breaking:
            # the ground splitting along the line
            if across:
                f.line(w / 2 - 40, h - 16, w / 2 + 40, h - 16, 2, 2)
            else:
                f.line(w / 2, h - 16 - 54, w / 2, h - 16 + 14, 2, 2)
        out.append(f.render(ROOTS))
    return out


def gate_smoke() -> list:
    """56x64, 10 frames: dark smoke curling up where a monster walks in out of the night (or slips back into it)."""
    rng = random.Random(53)
    balls = [(rng.uniform(-14, 14), rng.uniform(0.6, 1.0), rng.uniform(5, 9), rng.uniform(0, math.tau)) for _ in range(8)]
    out = []
    for t in range(10):
        f = Frame(56, 64)
        k = t / 9
        for x, sp, size, ph in balls:
            y = 52 - k * 34 * sp
            r = size * math.sin(min(1, k * 1.4 + 0.25) * math.pi) * (1 - k * 0.4)
            if r < 0.6:
                continue
            xx = 28 + x * (0.5 + k) + math.sin(ph + k * 5) * 3
            f.disc(xx, y, r, 1 if k > 0.5 else 2)
            if r > 3 and k < 0.5:
                f.disc(xx - r * 0.3, y - r * 0.3, r * 0.4, 3)
        out.append(f.render(SMOKE))
    return out


def entry(file: str, frames: list, columns: int, fps: int, loop: bool, anchor: list, layer: str, note: str) -> dict:
    w, h = frames[0].size
    sheet(frames, columns).save(FX / file)
    return {'file': f'fx/{file}', 'frameWidth': w, 'frameHeight': h, 'frames': len(frames), 'columns': columns, 'fps': fps,
            'loop': loop, 'anchor': anchor, 'layer': layer, 'note': note + ' Drawn by scripts/defenseart.py.'}


# --- icons ---------------------------------------------------------------------------------------------------

INKH, CREAM = '000000', 'fff6e6'
ICONS = {
    'icon_ward_trap': ({'a': INKH, 'b': 'c8352f', 'c': 'f26b3a', 'd': 'ffe37a', 'e': '7a1f2b'}, [
        '.....aa.....',
        '....acca....',
        '...acdca....',
        '...acddca...',
        '..acdddcca..',
        '..accddcba..',
        '...abccba...',
        '.aaaabbaaaa.',
        'aeebaaaabeea',
        'aebbbbbbbbea',
        '.aaeeeeeeaa.',
        '...aaaaaa...',
    ]),
    'icon_ward_frost': ({'a': INKH, 'b': '2f6fc0', 'c': '5ab6e8', 'd': CREAM, 'e': '8a7690', 'f': '54435a'}, [
        '....aa....',
        '...adca...',
        '..adccba..',
        '..adccba..',
        '..adccba..',
        '..accdba..',
        '..accbba..',
        '..accbba..',
        '.aaccbbaa.',
        'aeeeeeeefa',
        'aeffffffa.',
        '.aaaaaaa..',
    ]),
    'icon_ward_barrier': ({'a': INKH, 'b': '6a3d1f', 'c': 'a8642f', 'd': '2f8a4a', 'e': '6fc45a', 'f': 'dd9a55'}, [
        '..aa..aaa.aa..',
        '.adeaadeeadea.',
        'adeeddeeedeeda',
        'aadddaddddadaa',
        '.acfcacfcbcfa.',
        '.acfcbcfcbcca.',
        '.acccbcfcbcfa.',
        '.acfcbcccbcfa.',
        '.acfcbcfcbcca.',
        'aaccbbcfcbcfaa',
        'abbcbabccbabba',
        '.aaaa.aaaa.aa.',
    ]),
}


def icons() -> None:
    kit_path = KIT / 'kit.json'
    kit = json.loads(kit_path.read_text())
    for name, (colors, rows) in ICONS.items():
        w, h = len(rows[0]), len(rows)
        assert all(len(r) == w for r in rows), name
        im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        for y, row in enumerate(rows):
            for x, ch in enumerate(row):
                if ch != '.':
                    im.putpixel((x, y), rgba('#' + colors[ch]))
        im.save(KIT / 'kit' / f'{name}.png')
        kit['sprites'][name] = {'w': w, 'h': h}
    # the round menu button for the defenses screen: the bag button's blank face with the barrier icon on it
    face = Image.open(KIT / 'kit' / 'touch_bag.png').convert('RGBA')
    paper = rgba('#f3cfa0')
    for y in range(4, 26):
        for x in range(5, 26):
            if face.getpixel((x, y)) != INK or (6 <= y <= 23 and 7 <= x <= 23):
                face.putpixel((x, y), paper)
    glyph = Image.open(KIT / 'kit' / 'icon_ward_frost.png').convert('RGBA')
    face.alpha_composite(glyph, (15 - glyph.width // 2, 15 - glyph.height // 2))
    face.save(KIT / 'kit' / 'touch_defenses.png')
    kit['sprites']['touch_defenses'] = {'w': face.width, 'h': face.height}
    kit_path.write_text(json.dumps(kit, indent=1))


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    looks = {}

    def look(name: str, rows: list, fps: int, foot: list, note: str) -> None:
        strip(rows).save(OUT / f'{name}.png')
        w, h = rows[0][0].size
        looks[name] = {'file': f'defenses/{name}.png', 'w': w, 'h': h, 'frames': len(rows[0]), 'fps': fps, 'foot': foot, 'rows': len(rows), 'note': note}

    look('ward', ward(), 8, [24, 57], 'The frost ward. Row 2 is dim: most of its pulses are spent. Crystal from PixelLab, base and glint drawn by scripts/defenseart.py.')
    look('trap', trap(), 8, [20, 12], 'The ember trap, flat on the ground. Rows: three, two and one burst left. Drawn by scripts/defenseart.py (a stand-in).')
    look('barrier', barrier(), 1, [48, 43], 'A raised root barrier across the way. Rows: whole, cracked, nearly through. Wall from PixelLab, the breaks cut by scripts/defenseart.py.')
    look('barrier-along', barrier_along(), 1, [16, 110], 'A raised root barrier along the way: root stakes (PixelLab) set in a row by scripts/defenseart.py. Rows: whole, cracked, nearly through.')
    look('barrier-seed', seed(True), 4, [48, 9], 'A barrier asleep until the defense night, across the way. Drawn by scripts/defenseart.py (a stand-in).')
    look('barrier-seed-along', seed(False), 4, [8, 40], 'A barrier asleep until the defense night, along the way. Drawn by scripts/defenseart.py (a stand-in).')
    (OUT / 'defenses.json').write_text(json.dumps({
        'note': 'The defense night\'s sprites: one strip of frames per look, one row per state. Read by src/scenes/defenseView.ts. Built by scripts/defenseart.py.',
        'sprites': looks,
    }, indent=1) + '\n')

    made = {
        'trap-burst': entry('trap-burst.png', trap_burst(), 5, 16, False, [36, 52], 'front', 'The ember trap going off. Anchor = the middle of the trap. Frame 0 is the hit frame.'),
        'ward-pulse': entry('ward-pulse.png', ward_pulse(), 5, 16, False, [68, 36], 'behind', 'A frost ward\'s pulse running out along the ground (radius 64). Anchor = the foot of the ward.'),
        'slowed': entry('slowed.png', slowed(), 4, 8, True, [16, 34], 'front', 'Frost on a monster a ward has slowed. Anchor = its feet.'),
        'ward-set': entry('ward-set.png', ward_set(), 4, 14, False, [24, 34], 'front', 'A defense being set down. Anchor = where it stands.'),
        'barrier-rise': entry('barrier-rise.png', barrier_fx(True, False), 5, 14, False, [60, 56], 'front', 'Earth thrown up as a barrier rises across the way. Anchor = the middle of its line.'),
        'barrier-rise-along': entry('barrier-rise-along.png', barrier_fx(False, False), 5, 14, False, [28, 88], 'front', 'Earth thrown up as a barrier rises along the way. Anchor = the middle of its line.'),
        'barrier-break': entry('barrier-break.png', barrier_fx(True, True), 5, 14, False, [60, 56], 'front', 'Splinters as a barrier across the way is broken. Anchor = the middle of its line.'),
        'barrier-break-along': entry('barrier-break-along.png', barrier_fx(False, True), 5, 14, False, [28, 88], 'front', 'Splinters as a barrier along the way is broken. Anchor = the middle of its line.'),
        'gate-smoke': entry('gate-smoke.png', gate_smoke(), 5, 12, False, [28, 52], 'front', 'Dark smoke where a monster walks in at a gate, or slips away at the end of the night. Anchor = its feet.'),
    }
    path = FX / 'effects.json'
    data = json.loads(path.read_text())
    data['effects'].update(made)
    path.write_text(json.dumps(data, indent=1) + '\n')
    icons()
    print(f'wrote {len(looks)} sprites to assets/defenses, {len(made)} effect sheets to assets/fx, and the kit icons')


if __name__ == '__main__':
    main()
