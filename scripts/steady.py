"""Keeps a character's face the same from frame to frame. Shared by the scripts that build characters (needs Pillow).

The art comes a frame at a time, and each frame draws the face a little differently: an eye a pixel wider, a lock of
hair gone. Played one after the other they make the face jitter. So each direction has one face, the one on its
standing frame, and every other frame gets that face where its own was.

The mage's two diagonal faces are not PixelLab's: its own had no chin, a mouth under one eye and a different fringe, so he
looked like someone else as he turned. art-src/mage/face-south-east.png is that face drawn again with the eyes, mouth,
chin, hair and colours of his south one, turned: the near cheek and ear show, and the mouth and chin sit toward the way he
faces, as on his east one. South-west is it mirrored (`steady_face`).

The mage is also made larger here (`enlarge`), 64px cells to 72px, by doubling 8 columns and 8 rows of pixels. They are
picked so none runs through an eye or the mouth, and the ones over his head move with it, so his face comes out the
same in every frame. No row is doubled in his face at all: rows doubled there with no column to match made it too tall. The game then draws his sheets as they are. It must not enlarge them itself: at 1.125 times every
ninth pixel falls exactly between two of the sheet's, and a graphics card rounds that one way in one frame and the
other way in the next.
"""
from collections.abc import Iterable
from pathlib import Path
from PIL import Image

REDRAWN = Path(__file__).resolve().parent.parent / 'art-src' / 'mage' / 'face-south-east.png'

CELL = 64
BIG = 72
RGBA = tuple[int, int, int, int]
Point = tuple[int, int]
Box = tuple[int, int, int, int]
BLACK: RGBA = (0, 0, 0, 255)

# the mage's face in PixelLab's standing frame, with the black line round it: each row of pixels, and its first and last
# column. It says where the face is in every other frame too, also for the two directions whose face is drawn again.
FACE: dict[str, dict[int, Point]] = {
    'south': {27: (26, 37), 28: (24, 39), 29: (24, 39), 30: (24, 39), 31: (24, 39), 32: (24, 39), 33: (25, 38), 34: (26, 37), 35: (28, 35), 36: (29, 34)},
    'south-east': {26: (34, 40), 27: (30, 40), 28: (28, 40), 29: (28, 40), 30: (26, 39), 31: (26, 39), 32: (27, 39), 33: (29, 39), 34: (31, 38), 35: (32, 36)},
    'east': {27: (35, 39), 28: (33, 40), 29: (31, 39), 30: (30, 38), 31: (28, 38), 32: (26, 38), 33: (26, 38), 34: (31, 38), 35: (33, 37), 36: (34, 36)},
    'south-west': {26: (24, 29), 27: (23, 33), 28: (23, 35), 29: (23, 35), 30: (24, 37), 31: (24, 37), 32: (24, 36), 33: (24, 34), 34: (25, 32), 35: (26, 30)},
}
# the colours of his hair and skin, to find what is left of an old face round the new one
SKIN_AND_HAIR = [bytes.fromhex(c) for c in ('f4f1ec', 'ddd7e1', 'a09ab0', 'b1acbe', 'c5bbb7', 'f4ce9c', 'd99b59', 'fbf3e4', 'fbdeb7', 'cc925e', 'e4af72')]

# the columns and rows that are doubled: over his head (they move with it), and elsewhere. Four columns are left of
# his feet's (32) and seven rows above it (52), so his feet land on (36, 59) of the larger cell. None runs through the
# staff, which moves from frame to frame and would get thicker and thinner.
HEAD_COLUMNS = {'south': (25, 38), 'south-east': (28, 34), 'east': (30, 37), 'south-west': (29, 35)}
COLUMNS = {'south': (3, 8, 13, 48, 54, 60), 'south-east': (3, 11, 19, 48, 54, 60), 'east': (3, 11, 21, 48, 54, 60), 'south-west': (3, 11, 19, 47, 53, 60)}
HEAD_ROWS = (3, 9, 14, 19, 37)
ROWS = (43, 51, 59)
EVERY_EIGHTH = (3, 11, 19, 27, 35, 43, 51, 59)


def pixels(face: dict[int, Point]) -> list[Point]:
    return [(x, y) for y, (first, last) in face.items() for x in range(first, last + 1)]


def differs(a: RGBA, b: RGBA) -> float:
    """How unlike two pixels are, 0 to 1."""
    if (a[3] < 128) != (b[3] < 128):
        return 1
    return min(1.0, sum(abs(a[i] - b[i]) for i in range(3)) / 150)


def find(face: Image.Image, frame: Image.Image, at: list[Point], reach: int = 4, across: Iterable[int] | None = None) -> tuple[float, int, int]:
    """How far the pixels `at` of `face` have moved in `frame`: how unlike the best place is, and its (dx, dy)."""
    a, b = face.load(), frame.load()
    best = (float('inf'), 0, 0)
    for dy in range(-reach, reach + 1):
        for dx in across if across is not None else range(-reach, reach + 1):
            off = 0.01 * (abs(dx) + abs(dy))
            for x, y in at:
                u, v = x + dx, y + dy
                off += differs(a[x, y], b[u, v]) if 0 <= u < frame.width and 0 <= v < frame.height else 1
            if off < best[0]:
                best = (off, dx, dy)
    return best


def inside(boxes: Iterable[Box]) -> list[Point]:
    """The pixels of some boxes (left, top, right, bottom, all inside)."""
    return [(x, y) for x0, y0, x1, y1 in boxes for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)]


def copy_over(face: Image.Image, frame: Image.Image, at: Iterable[Point], move: Point) -> Image.Image:
    """`frame` with the pixels `at` of `face` in place of its own, moved by `move`."""
    out = frame.copy()
    a, b = face.load(), out.load()
    for x, y in at:
        b[x + move[0], y + move[1]] = a[x, y]
    return out


def face_coloured(p: RGBA) -> bool:
    return p[3] > 127 and any(sum(abs(p[i] - c[i]) for i in range(3)) < 40 for c in SKIN_AND_HAIR)


def beside(x: int, y: int) -> tuple[Point, ...]:
    return (x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)


def steady_face(standing: Image.Image, direction: str) -> tuple[Image.Image, list[Point]]:
    """The face every frame facing `direction` gets, and its pixels: the standing frame's, or on the diagonals the one drawn again."""
    if direction not in ('south-east', 'south-west'):
        return standing, pixels(FACE[direction])
    face = Image.open(REDRAWN).convert('RGBA')
    if direction == 'south-west':
        face = mirrored(face)
    a = face.load()
    return face, [(x, y) for y in range(CELL) for x in range(CELL) if a[x, y][3]]


def give_face(standing: Image.Image, frame: Image.Image, direction: str, move: Point, keep: Iterable[Box] = (), tidy: bool = True, line: bool = False) -> Image.Image:
    """`frame` with the steady face on it, moved by `move`.

    What is in front of his face stays: the pixels in the boxes of `keep` (left, top, right, bottom, all inside).
    `tidy` blacks out what is left of the old face just outside the new one. `line` draws the whole line round his face
    over what is there, for a frame where a hand would run into his chin."""
    out = frame.copy()
    face, at_face = steady_face(standing, direction)
    a, b = face.load(), out.load()
    dx, dy = move
    mask, before = set(at_face), set(pixels(FACE[direction]))
    moved = {(x + dx, y + dy) for x, y in mask}
    near = moved | {(x + dx, y + dy) for x, y in before}
    boxes = list(keep)

    def kept(x: int, y: int) -> bool:
        return any(x0 <= x <= x1 and y0 <= y <= y1 for x0, y0, x1, y1 in boxes)

    new: dict[Point, RGBA] = {}
    seen: set[Point] = set()
    # where the old face was and the new one is not
    for x, y in before - mask:
        at = (x + dx, y + dy)
        if not kept(*at) and face_coloured(b[at]):
            new[at] = BLACK
            seen.add(at)
    for x, y in mask:
        p, at = a[x, y], (x + dx, y + dy)
        edge = p[:3] == (0, 0, 0) and any(q not in mask for q in beside(x, y))
        # a face drawn again reaches lower than the old one, so the line under its chin is not there yet
        chin = mask != before and (x, y - 1) in mask and (x, y + 1) not in mask
        if edge and (line or (chin and not kept(*at))):
            new[at] = p
            if chin:
                seen.add(at)
            continue
        # the line round his face goes only where there is nothing yet, or his old face: his hat and robe have theirs
        if kept(*at) or (edge and b[at][3] > 127 and not face_coloured(b[at])):
            continue
        new[at] = p
        seen.add(at)
    # skin lower than a chin drawn again is his hand, not the old face
    lowest = max(y for _, y in before) + dy if mask != before else CELL
    todo, old = list(seen), []
    while tidy and todo:
        for q in beside(*todo.pop()):
            if q in seen or q in moved or kept(*q) or q[1] > lowest or not (0 <= q[0] < CELL and 0 <= q[1] < CELL):
                continue
            if face_coloured(b[q]) and any((q[0] + i, q[1] + j) in near for i in range(-2, 3) for j in range(-2, 3)):
                seen.add(q)
                old.append(q)
                todo.append(q)
    for at, p in new.items():
        b[at] = p
    for at in old:
        b[at] = BLACK
    return out


def enlarge(frame: Image.Image, direction: str, head: Point | None) -> Image.Image:
    """A 64px cell of the mage as a 72px one. `head` is how far his face has moved from the standing frame's, or None where he shows none (from behind, or falling)."""
    if head is None or direction not in FACE:
        columns, up = set(EVERY_EIGHTH), 0
    else:
        columns, up = {x + head[0] for x in HEAD_COLUMNS[direction]} | set(COLUMNS[direction]), head[1]
    rows = {y + up for y in HEAD_ROWS} | set(ROWS)
    xs = [x for x in range(CELL) for _ in range(2 if x in columns else 1)]
    ys = [y for y in range(CELL) for _ in range(2 if y in rows else 1)]
    assert len(xs) == BIG and len(ys) == BIG, f'{direction} {head}: {len(xs)}x{len(ys)}'
    out = Image.new('RGBA', (BIG, BIG))
    a, b = frame.load(), out.load()
    for v, y in enumerate(ys):
        for u, x in enumerate(xs):
            b[u, v] = a[x, y]
    return out


def mirrored(frame: Image.Image) -> Image.Image:
    return frame.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
