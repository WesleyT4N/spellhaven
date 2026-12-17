#!/usr/bin/env python3
"""Builds the two "!" marks from the PixelLab stills in art-src/marks/.

usage: python3 scripts/markart.py        (needs Pillow)

- assets/ui/kit/marker_request.png: the note pinned over a villager who has a request, and over the board with a
  note to take. The still from art-src/marks/request.png, trimmed. Its size goes into assets/ui/kit.json.
- assets/fx/notice-mark.png: the "!" that pops over a monster when it notices someone, eight 32 by 32 frames. Made
  from the one still in art-src/marks/notice.png by moving its pieces, never by scaling them: the mark comes up
  squashed (rows taken out of its bar), stretches past its place (a row of its bar doubled), the burst lines flash
  round it and fly outward, and it settles and holds. Its entry in assets/fx/effects.json is rewritten.

Both stills are create_image_pro picks (job ids in docs/ASSETS.md).
"""
import json
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'art-src' / 'marks'
CELL = 32
# rows of the notice still that are the same all the way across, so taking them out or doubling them keeps its shape
SQUASH_ROWS = [6, 7, 16, 17, 18, 19]
STRETCH_ROW = 17
# the still's one loose outline pixel, sticking out of the bar's right side
NUB = (20, 12)
SHADE = (200, 53, 47, 255)
# the note's colours, one step darker each, and its outline black
REQUEST_COLOURS = {
    (255, 246, 230, 255): (243, 207, 160, 255),  # paper: cream to the kit's parchment
    (243, 207, 160, 255): (232, 184, 120, 255),
    (232, 184, 120, 255): (221, 154, 85, 255),
    (42, 34, 48, 255): (0, 0, 0, 255),
}


def mend(im: Image.Image) -> Image.Image:
    """Take off the loose nub, and fill the holes the background cut left inside the dot with the dot's shade."""
    im = im.copy()
    px = im.load()
    px[NUB] = (0, 0, 0, 0)
    w, h = im.size
    outside, todo = set(), [(0, 0)]
    while todo:
        x, y = todo.pop()
        if (x, y) in outside or not (0 <= x < w and 0 <= y < h) or px[x, y][3]:
            continue
        outside.add((x, y))
        todo += [(x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)]
    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0 and (x, y) not in outside:
                px[x, y] = SHADE
    return im


def pieces(im: Image.Image) -> list:
    """The still's pixels as groups that touch (corners count), biggest first."""
    w, h = im.size
    px = im.load()
    seen = set()
    groups = []
    for y in range(h):
        for x in range(w):
            if px[x, y][3] == 0 or (x, y) in seen:
                continue
            group, todo = [], [(x, y)]
            seen.add((x, y))
            while todo:
                cx, cy = todo.pop()
                group.append((cx, cy))
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        nx, ny = cx + dx, cy + dy
                        if 0 <= nx < w and 0 <= ny < h and (nx, ny) not in seen and px[nx, ny][3]:
                            seen.add((nx, ny))
                            todo.append((nx, ny))
            groups.append(group)
    return sorted(groups, key=len, reverse=True)


def layer(im: Image.Image, cells: list) -> Image.Image:
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    src, dst = im.load(), out.load()
    for x, y in cells:
        dst[x, y] = src[x, y]
    return out


def rows(im: Image.Image, order: list) -> Image.Image:
    """A picture made of the still's rows in this order, standing on the same bottom row."""
    out = Image.new('RGBA', im.size, (0, 0, 0, 0))
    bottom = im.height
    for i, r in enumerate(reversed(order)):
        out.paste(im.crop((0, r, im.width, r + 1)), (0, bottom - 1 - i))
    return out


def notice() -> list:
    still = mend(Image.open(SRC / 'notice.png').convert('RGBA'))
    groups = pieces(still)
    body = layer(still, groups[0] + groups[1])  # the bar and its dot
    cx = sum(x for x, _ in groups[0]) / len(groups[0])
    cy = sum(y for _, y in groups[0]) / len(groups[0])
    inner, outer = [], []
    for g in groups[2:]:
        far = sorted(g, key=lambda p: (p[0] - cx) ** 2 + (p[1] - cy) ** 2)
        half = max(1, len(far) // 2)
        inner += far[:half]
        outer += far[half:]
    burst_in, burst_all, burst_out = layer(still, inner), layer(still, inner + outer), layer(still, outer)
    all_rows = list(range(still.height))
    squashed = rows(body, [r for r in all_rows if r not in SQUASH_ROWS])
    stretched = rows(body, sorted(all_rows + [STRETCH_ROW, STRETCH_ROW]))

    def frame(mark: Image.Image, dy: int, burst=None) -> Image.Image:
        f = Image.new('RGBA', (CELL, CELL), (0, 0, 0, 0))
        if burst is not None:
            f.alpha_composite(burst, (0, dy))
        f.alpha_composite(mark, (0, dy))
        return f

    # stretched keeps the bottom row, so its top runs two rows higher; raise it so the dot leaves the head
    return [
        frame(squashed, 2),
        frame(stretched, -1, burst_in),
        frame(body, -2, burst_all),
        frame(body, 0, burst_all),
        frame(body, 0, burst_out),
        frame(body, 0),
        frame(body, 0),
        frame(body, 0),
    ]


def request() -> Image.Image:
    """The note, trimmed, its paper a shade darker (the kit's parchment rather than near white) and its plum outline
    made black like the kit's. The stage's bloom catches anything near white, and a note of white paper glowed
    enough to wash out its own outline and "!"."""
    still = Image.open(SRC / 'request.png').convert('RGBA')
    px = still.load()
    for y in range(still.height):
        for x in range(still.width):
            px[x, y] = REQUEST_COLOURS.get(px[x, y], px[x, y])
    return still.crop(still.getbbox())


def main() -> None:
    frames = notice()
    sheet = Image.new('RGBA', (CELL * len(frames), CELL), (0, 0, 0, 0))
    for i, f in enumerate(frames):
        sheet.alpha_composite(f, (i * CELL, 0))
    sheet.save(ROOT / 'assets' / 'fx' / 'notice-mark.png')
    path = ROOT / 'assets' / 'fx' / 'effects.json'
    data = json.loads(path.read_text())
    data['effects']['notice-mark'] = {
        'file': 'fx/notice-mark.png', 'frameWidth': CELL, 'frameHeight': CELL, 'frames': len(frames), 'columns': len(frames),
        'fps': 12, 'loop': False, 'anchor': [16, 30], 'layer': 'front',
        'note': 'The "!" over a monster that noticed someone: pops up squashed, stretches, flashes its burst lines and holds. '
                'Anchor = the foot of its dot, just above the head. Built by scripts/markart.py from a PixelLab still.'}
    path.write_text(json.dumps(data, indent=1) + '\n')

    note = request()
    note.save(ROOT / 'assets' / 'ui' / 'kit' / 'marker_request.png')
    kit_path = ROOT / 'assets' / 'ui' / 'kit.json'
    text = kit_path.read_text()
    old = json.loads(text)['sprites']['marker_request']
    # rewrite only the entry's two numbers: the rest of the file keeps its own layout
    at = text.index('"marker_request": {')
    end = text.index('}', at)
    entry = text[at:end].replace(f'"w": {old["w"]}', f'"w": {note.width}').replace(f'"h": {old["h"]}', f'"h": {note.height}')
    kit_path.write_text(text[:at] + entry + text[end:])
    print(f'notice-mark: {len(frames)} frames of {CELL}x{CELL}; marker_request: {note.width}x{note.height}')


if __name__ == '__main__':
    main()
