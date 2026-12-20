#!/usr/bin/env python3
"""Builds the raid monsters' art and the marks a raid's screen uses (npm run raidart).

The pictures in art-src/raid/ are PixelLab images (ids in docs/ASSETS.md): one still per monster, and its
animations as a sheet of rows (one action per row, each row starting with the still, on a flat background). This
script cuts them into what the game reads:

  assets/monsters/dusk-moth/, bark-ram/, balm-toad/   the three raiders: one strip per action and a layout like
                                    the other monsters' (56px cells). The moth also has `soaked`, walking with wet
                                    wings; its wind-up is moved here so it sinks back before it dives; the toad's death
                                    is flattened here
  assets/monsters/briar-mother/, slag-golem/          the two bosses (112px cells): idle, walk, hurt, death and a
                                    wind-up and an attack for each of their moves (`<move>-windup`, `<move>-attack`)
  assets/monsters/<id>.png          their stills
  assets/ui/kit/mark_weak.png, mark_resist.png        the marks beside a damage number: a hit of the element a
                                    monster is weak to, and one it resists
  assets/ui/kit/gate_n.png, gate_e.png, gate_s.png, gate_w.png   the arrows that show which gates a wave comes by
  assets/ui/kit/icon_boss.png       the horned skull at the head of a boss's health bar
  assets/ui/kit/pip_fire.png, pip_water.png, pip_wind.png, pip_earth.png   the four elements as small pips: the one
                                    a monster is weak to shows over its head, and a boss's bar shows what it resists

Needs Pillow. Running it again gives the same files.
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'raid'
OUT = ROOT / 'assets'
BG = (31, 37, 44)  # the flat background PixelLab's sheet views come on

made: list[tuple[str, tuple[int, int]]] = []


def rgb(h: str) -> tuple[int, int, int, int]:
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


def keyed(im: Image.Image) -> Image.Image:
    out = im.convert('RGBA')
    out.putdata([(0, 0, 0, 0) if p[:3] == BG else p for p in out.get_flattened_data()])
    return out


def save(im: Image.Image, path: str) -> None:
    (OUT / path).parent.mkdir(parents=True, exist_ok=True)
    im.save(OUT / path)
    made.append((path, im.size))


def strip(frames: list[Image.Image]) -> Image.Image:
    cell = frames[0].width
    out = Image.new('RGBA', (cell * len(frames), cell), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        out.paste(f, (i * cell, 0))
    return out


def lifted(f: Image.Image, up: int) -> Image.Image:
    """A frame moved `up` pixels higher in its cell."""
    out = Image.new('RGBA', f.size, (0, 0, 0, 0))
    out.paste(f, (0, -up))
    return out


def flattened(f: Image.Image, high: float, wide: float) -> Image.Image:
    """A frame squashed down onto its feet and spread out."""
    box = f.getbbox()
    assert box
    body = f.crop(box)
    w, h = max(1, round(body.width * wide)), max(1, round(body.height * high))
    body = body.resize((min(w, f.width - 4), h), Image.NEAREST)
    out = Image.new('RGBA', f.size, (0, 0, 0, 0))
    out.paste(body, ((box[0] + box[2]) // 2 - body.width // 2, box[3] - h))
    return out


def no_sparks(f: Image.Image, still: Image.Image, above: int) -> Image.Image:
    """PixelLab drew yellow hit sparks and a flying leaf over the Briar Mother's head as she flinches: the game
    draws its own hit effects, so every bright pixel above her eyes goes, and what the still has there comes back."""
    out = f.copy()
    px, sp = out.load(), still.load()
    for y in range(above):
        for x in range(f.width):
            r, g, b, a = px[x, y]
            if a and g > 165 and b < 140:
                px[x, y] = sp[x, y]
    return out


NOTES = {
    'idle': 'loops while it stands: idle, noticing, and catching its breath after an attack',
    'walk': 'loops while it moves',
    'windup': 'played once across the whole wind-up, however long that is (fps is only for previews)',
    'attack': 'played once from the strike on, running into the recovery',
    'hurt': 'played once across a stagger',
    'death': 'played once by the scene where it died, after the rules have removed it',
}


def rows_of(src: str, cell: int) -> list[list[Image.Image]]:
    """Every row of a rows sheet as its frames, the still that starts each row included."""
    sheet = keyed(Image.open(SRC / f'{src}-rows.png'))
    return [[sheet.crop((c * cell, r * cell, (c + 1) * cell, (r + 1) * cell)) for c in range(sheet.width // cell)] for r in range(sheet.height // cell)]


def write(row: str, what: str, src: str, cell: int, foot: tuple[int, int], clips: list[tuple[str, list[Image.Image], int, str]], still: tuple[int, int, int, int]) -> None:
    sheet: dict = {
        'note': f'{what}, facing south only. PixelLab picture and animations (art-src/raid/{src}*.png), cut into strips by scripts/raidart.py. The feet sit at ({foot[0]}, {foot[1]}) in a {cell}px cell. One strip per action, frames left to right.',
        'cell': cell, 'foot': {'x': foot[0], 'y': foot[1]}, 'rows': ['south'],
    }
    for name, frames, fps, note in clips:
        save(strip(frames), f'monsters/{row}/{name}.png')
        sheet[name] = {'sheet': f'monsters/{row}/{name}.png', 'frames': len(frames), 'fps': fps, 'note': note}
    (OUT / 'monsters' / row / f'{row}.json').write_text(json.dumps(sheet, indent=2) + '\n')
    save(Image.open(SRC / f'{src}.png').convert('RGBA').crop(still), f'monsters/{row}.png')


# --- the three raiders (56px cells; rows: idle, walk, wind-up, attack, hurt, death) ------------------------------
SMALL = (('idle', 4, 6), ('walk', 6, 10), ('windup', 8, 8), ('attack', 6, 16), ('hurt', 4, 15), ('death', 8, 12))


def raider(row: str, what: str, src: str, change=None, extra=()) -> None:
    rows = rows_of(src, 56)
    clips = []
    for r, (name, count, fps) in enumerate(SMALL):
        frames = rows[r][1:count + 1]
        if change:
            frames = change(name, frames)
        clips.append((name, frames, fps, NOTES[name]))
    write(row, what, src, 56, (28, 47), clips + list(extra), (4, 4, 52, 52))


def moth(name: str, frames: list[Image.Image]) -> list[Image.Image]:
    # PixelLab's wind-up barely moved: it sinks back as it gathers itself and comes up again, so the dive that follows has a start
    if name == 'windup':
        return [lifted(f, -down) for f, down in zip(frames, (0, 1, 3, 5, 6, 5, 3, 1))]
    return frames


def toad(name: str, frames: list[Image.Image]) -> list[Image.Image]:
    # PixelLab's toad only shut its eyes as it died: its last four frames flatten it instead
    if name == 'death':
        return frames[:4] + [flattened(frames[3], hi, wi) for hi, wi in ((0.8, 1.06), (0.6, 1.12), (0.42, 1.18), (0.3, 1.22))]
    return frames


soaked = keyed(Image.open(SRC / 'moth-soaked-rows.png'))
soaked_frames = [soaked.crop((c * 56, 0, (c + 1) * 56, 56)) for c in range(3, 7)]
raider('dusk-moth', 'The Dusk Moth, a grey moth with pale eye spots on its wings, hovering off the ground', 'moth', moth,
       [('soaked', soaked_frames, 8, 'loops while it is Wet: its wings hang heavy and it walks, standing or moving (it cannot fly until it dries)')])
raider('bark-ram', 'The Bark Ram, a ram of bark and moss with heavy curled horns', 'ram')
raider('balm-toad', 'The Balm Toad, a fat green toad with glowing blossoms on its back. Its wind-up is its croak swelling and its attack the croak let go, which mends the monsters round it', 'toad', toad)


# --- the two bosses (112px cells; rows: idle, walk, first move's wind-up and attack, second move's, hurt, death) --
def boss(row: str, what: str, src: str, moves: tuple[tuple[str, int, str], tuple[str, int, str]], change) -> None:
    rows = rows_of(src, 112)
    a, b = moves
    plan = (('idle', 0, 4, 5, NOTES['idle']), ('walk', 1, 6, 8, NOTES['walk']),
            (f'{a[0]}-windup', a[1], 8, 8, f'{a[2]}: {NOTES["windup"]}'), (f'{a[0]}-attack', a[1] + 1, 6, 14, f'{a[2]}: {NOTES["attack"]}'),
            (f'{b[0]}-windup', b[1], 8, 8, f'{b[2]}: {NOTES["windup"]}'), (f'{b[0]}-attack', b[1] + 1, 6, 14, f'{b[2]}: {NOTES["attack"]}'),
            ('hurt', 6, 4, 12, NOTES['hurt']), ('death', 7, 8, 9, NOTES['death']))
    clips = []
    for name, r, count, fps, note in plan:
        frames = change(name, rows[r][1:count + 1], rows[r][0])
        clips.append((name, frames, fps, note))
    write(row, what, src, 112, (56, 100), clips, (8, 8, 104, 104))


def briar(name: str, frames: list[Image.Image], still: Image.Image) -> list[Image.Image]:
    if name == 'slam-windup':
        return frames[:7] + [frames[6]]  # the last frame dropped her arms before the strike: she holds them up instead
    if name == 'hurt':
        return [no_sparks(f, still, 60) for f in frames]
    return frames


def golem(name: str, frames: list[Image.Image], still: Image.Image) -> list[Image.Image]:
    if name == 'idle':
        return [frames[0], frames[1], frames[2], frames[1]]  # its crystals flicker; the frame that turned it red is left out
    if name == 'death':
        return frames[:6] + [flattened(frames[7], 0.72, 1.04), flattened(frames[7], 0.45, 1.1)]  # gone dark, it sinks into a heap
    return frames


boss('briar-mother', 'The Briar Mother, a great bramble beast with antlers, the boss of a raid', 'briar',
     (('slam', 2, 'her slam, both arms raised and brought down'), ('call', 4, 'her call, a howl that brings Bramble Imps to her side')), briar)
boss('slag-golem', 'The Slag Golem, a giant of dark rock with fire in its seams, the boss of a raid', 'golem',
     (('hurl', 2, 'its hurl, a boulder gathered between its fists and thrown'), ('stomp', 4, 'its stomp, a foot raised and driven into the ground')), golem)


# --- the marks -----------------------------------------------------------------------------------------------------
def text_art(colors: dict[str, str], rows: list[str]) -> Image.Image:
    w, h = len(rows[0]), len(rows)
    assert all(len(r) == w for r in rows), rows
    im = Image.new('RGBA', (w, h), (0, 0, 0, 0))
    for y, line in enumerate(rows):
        for x, ch in enumerate(line):
            if ch != '.':
                im.putpixel((x, y), rgb(colors[ch]))
    return im


INK, GOLD, PALE, GREY, DIM, RED, BONE, SHADE = '000000', 'ffc93c', 'fff3b0', '9aa0a8', '5f646c', 'd8432e', 'efe6d2', 'b9ac93'
# weak: two gold chevrons pointing up. resisted: a grey shield, the hit turned aside
icons = {
    'mark_weak': text_art({'a': INK, 'b': GOLD, 'c': PALE}, [
        '....aa....',
        '...acca...',
        '..acbbca..',
        '.acbaabca.',
        'acbaaaabca',
        'aaaaccaaaa',
        '..acbbca..',
        '.acbaabca.',
        'acbaaaabca',
        'aaa....aaa',
    ]),
    'mark_resist': text_art({'a': INK, 'b': GREY, 'c': DIM}, [
        'aaaaaaaaaa',
        'abbbbcccca',
        'abbbbcccca',
        'abbbbcccca',
        'abbbbcccca',
        '.abbbccca.',
        '.abbbccca.',
        '..abbcca..',
        '...abca...',
        '....aa....',
    ]),
    'icon_boss': text_art({'a': INK, 'b': BONE, 'c': SHADE, 'r': RED}, [
        'aa.........aa',
        'aba.......aba',
        'abba.aaa.abba',
        '.abbabbbabba.',
        '..abbbbbbba..',
        '..abbbbbbba..',
        '..abrabarba..',
        '..abbbabbba..',
        '...acbbbca...',
        '...ababaca...',
        '....aaaaa....',
    ]),
}
# the four elements as pips: a flame, a drop, a gust and a leaf
icons['pip_fire'] = text_art({'a': INK, 'b': 'ff7a2a', 'c': 'ffd23c', 'd': 'd8432e'}, [
    '....a....',
    '...aba...',
    '..abba.a.',
    '.abbcbaba',
    'abbccbbba',
    'adbcccbda',
    'adbcccbda',
    '.addbdda.',
    '..aaaaa..',
])
icons['pip_water'] = text_art({'a': INK, 'b': '3f8fe0', 'c': 'bfe6ff', 'd': '2a5fb0'}, [
    '....a....',
    '...aba...',
    '...aba...',
    '..abbba..',
    '.abcbbba.',
    'abcbbbbda',
    'abbbbbbda',
    '.abbbdda.',
    '..aaaaa..',
])
icons['pip_wind'] = text_art({'a': INK, 'b': 'e8fff6', 'c': '9fe0cf'}, [
    '..aaaa...',
    '.abbbba..',
    'abaaaaba.',
    '.a.aaaba.',
    'aaabbbba.',
    'abbbaaa..',
    'aaaa.aaaa',
    '..abbbbca',
    '...aaaaa.',
])
icons['pip_earth'] = text_art({'a': INK, 'b': '5fbf4a', 'c': 'b6ec7a', 'd': '2f8a4a'}, [
    '.....aaa.',
    '...aabba.',
    '..abbcba.',
    '.abbcbba.',
    'abbcbbda.',
    'abcbbda..',
    'aabbdda..',
    'abaaaa...',
    'aa.......',
])
# the gate arrows: one drawn pointing north (the way the monsters come from), turned for the other three
arrow = text_art({'a': INK, 'b': RED, 'c': 'ff8a5c'}, [
    '....aaa....',
    '...acbba...',
    '..acbbbba..',
    '.acbbbbbba.',
    'acbbbbbbbba',
    'aaaacbbaaaa',
    '...acbba...',
    '...acbba...',
    '...acbba...',
    '...aaaaa...',
    '...........',
])
icons['gate_n'] = arrow
icons['gate_e'] = arrow.transpose(Image.ROTATE_270)
icons['gate_s'] = arrow.transpose(Image.ROTATE_180)
icons['gate_w'] = arrow.transpose(Image.ROTATE_90)

kit_path = OUT / 'ui' / 'kit.json'
kit = json.loads(kit_path.read_text())
for name, im in icons.items():
    save(im, f'ui/kit/{name}.png')
    kit['sprites'][name] = {'w': im.width, 'h': im.height}
kit['colors']['resisted'] = '#a9afb8'  # the grey of a resisted hit's number
kit_path.write_text(json.dumps(kit, indent=1))

for path, size in made:
    print(path, *size)
