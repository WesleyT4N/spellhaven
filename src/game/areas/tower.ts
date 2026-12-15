// The inside of the mage's tower: one small round room with a fireplace in the middle of the back wall and a window
// either side of it, the alchemy bench, a bookshelf, a bed, and a rug and an armchair by the fire. The room is
// smaller than the screen, so the play scene centres it.
//
// The room is one picture (assets/props/tower-room.png, built by scripts/tower.py): a round plank floor with the
// curved wall behind it. The map under it is a plain rectangle, so the round wall is a ring of unseen solid props
// (`edge-...`) that leave only the circle to walk on. The fire in the fireplace and the sky in the windows are
// drawn by scenes/towerView.ts. The layout is a stand-in.
import { newArea, paint, TILE, type Area, type Prop } from '../area';
import { TOWER_DOOR } from './hill';

export const COLS = 9;
export const ROWS = 9;
const W = COLS * TILE, H = ROWS * TILE;
/** The floor's circle, in map pixels. scripts/tower.py draws the picture from the same numbers. */
export const ROOM = { cx: 144, cy: 172, r: 108 };
/** The fireplace's base point, in the middle of the back wall. Things that stand by the fire are placed from it. */
export const FIREPLACE = { x: 144, y: 74 };
/** The alchemy bench's base point, by the wall on the left. */
export const BENCH = { x: 71, y: 140 };
/** The top-left corner of each window's picture (32 by 48) on the back wall, either side of the fireplace. */
export const WINDOWS = [{ x: 74, y: 23 }, { x: 182, y: 23 }];

const tower: Area = newArea('tower', COLS, ROWS);
paint(tower, 'planks', 0, 0, COLS, ROWS);

const prop = (id: string, sprite: string, x: number, y: number, w: number, h: number, footY: number, solid?: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: footY }, solid, use });

/** The round wall as blocks: in each band of the room's height, everything left and right of the circle is solid. */
function edges(): Prop[] {
  const out: Prop[] = [], BAND = 8, { cx, cy, r } = ROOM;
  const block = (id: string, x0: number, x1: number, y0: number, y1: number): void => {
    if (x1 > x0) out.push({ id, sprite: '', x: (x0 + x1) / 2, y: y1, w: x1 - x0, h: y1 - y0, foot: { x: (x1 - x0) / 2, y: y1 - y0 }, solid: { halfW: (x1 - x0) / 2, up: y1 - y0, down: 0 } });
  };
  block('edge-top', 0, W, 0, cy - r);
  for (let y0 = cy - r; y0 < H; y0 += BAND) {
    const y1 = Math.min(H, y0 + BAND);
    // the narrowest the circle is anywhere in this band
    const far = Math.max(Math.abs(y0 - cy), Math.abs(y1 - cy));
    const half = far < r ? Math.sqrt(r * r - far * far) : 0;
    // the doorway keeps the last bands open as wide as the door
    const open = y0 >= cy + r - 16 ? Math.max(half, 16) : half;
    block(`edge-w${y0}`, 0, cx - open, y0, y1);
    block(`edge-e${y0}`, cx + open, W, y0, y1);
  }
  return out;
}

/** Something lying flat on the floor: its ground line is its top edge, so anyone standing on it draws over it. */
const flat = (id: string, sprite: string, x: number, y: number, w: number, h: number): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: 0 } });

tower.props = [
  // the room itself: drawn first (its ground line is the top of the map), nothing about it is solid
  { id: 'room', sprite: 'props/tower-room.png', x: W / 2, y: 0, w: W, h: H, foot: { x: W / 2, y: 0 } },
  ...edges(),
  // the fireplace, in the middle of the back wall. Its fire is an effect drawn over it (scenes/towerView.ts)
  prop('fireplace', 'fireplace', FIREPLACE.x, FIREPLACE.y, 80, 78, 72, { halfW: 33, up: 12, down: 0 }),
  // the rug in front of the fire, and the armchair beside it
  flat('rug', 'rug', W / 2, 88, 60, 60),
  prop('armchair', 'armchair', 192, 122, 48, 48, 45, { halfW: 17, up: 10, down: 0 }),
  // the alchemy bench, by the wall on the left. Its sprite follows whether it has been repaired (scenes/towerView.ts)
  prop('bench', 'bench', BENCH.x, BENCH.y, 64, 64, 58, { halfW: 27, up: 16, down: 2 }, 'bench'),
  prop('shelf', 'bookshelf', 226, 136, 48, 64, 62, { halfW: 17, up: 8, down: 2 }),
  // the bed, on the right, with tea on the table beside it
  prop('bed', 'bed', 216, 216, 48, 64, 62, { halfW: 21, up: 50, down: 0 }, 'bed'),
  prop('tea-table', 'tea-table', 180, 208, 32, 48, 44, { halfW: 11, up: 8, down: 0 }),
  prop('plant', 'plant', 190, 256, 32, 48, 45, { halfW: 8, up: 6, down: 0 }),
  // the mat inside the door
  flat('mat', 'doormat', W / 2, H - 40, 48, 32),
];

// Walking down through the doorway, at the bottom of the room, leads out to the tower's door on the hill (the other half is in hill.ts).
tower.exits = [
  { id: 'to-hill', x0: W / 2 - 16, y0: H - 7, x1: W / 2 + 16, y1: H, to: 'hill', at: { x: TOWER_DOOR.x, y: TOWER_DOOR.y + 12 }, dir: 'south' },
];

/** In the middle of the floor. */
tower.start = { x: 144, y: 184 };

export { tower };
