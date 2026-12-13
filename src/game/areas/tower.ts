// The inside of the mage's tower: one small room with the alchemy bench, a bed and a bookshelf. Stream H
// (alchemy, repair and store) owns this file. The room is smaller than the screen, so the play scene centres it.
//
// The layout is a stand-in. The floor is one plank tile; the back wall is a prop that blocks the top two rows.
import { newArea, paint, TILE, type Area, type Prop } from '../area';

export const COLS = 13;
export const ROWS = 9;
const W = COLS * TILE, H = ROWS * TILE;
/** The back wall is two tiles high. */
const WALL = 2 * TILE;

const tower: Area = newArea('tower', COLS, ROWS);
paint(tower, 'planks', 0, 0, COLS, ROWS);

const prop = (id: string, sprite: string, x: number, y: number, w: number, h: number, footY: number, solid?: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: footY }, solid, use });

tower.props = [
  prop('wall', 'tower-wall', W / 2, WALL, W, WALL, WALL, { halfW: W / 2, up: WALL, down: 0 }),
  // the alchemy bench, against the wall on the left. Its sprite follows whether it has been repaired (scenes/towerView.ts)
  prop('bench', 'bench', 3 * TILE, WALL + 22, 64, 64, 58, { halfW: 27, up: 16, down: 2 }, 'bench'),
  prop('shelf', 'bookshelf', 6.5 * TILE, WALL + 8, 48, 64, 62, { halfW: 21, up: 8, down: 2 }),
  // the bed, in the far corner. Sleeping in it arrives with the day loop
  prop('bed', 'bed', W - 34, WALL + 58, 48, 64, 62, { halfW: 21, up: 50, down: 0 }, 'bed'),
  // the mat inside the door: flat on the floor, so its ground line is its top edge and anyone on it draws over it
  { id: 'mat', sprite: 'props/doormat.png', x: W / 2, y: H - 30, w: 48, h: 32, foot: { x: 24, y: 0 } },
];

// Walking onto the mat's far edge, at the bottom of the room, leads out to the tower's door in town (the other half is in town.ts).
tower.exits = [
  { id: 'to-town', x0: W / 2 - 16, y0: H - 9, x1: W / 2 + 16, y1: H, to: 'town', at: { x: 7 * TILE, y: 10.1 * TILE + 22 }, dir: 'south' },
];

/** Beside the bed. */
tower.start = { x: W - 80, y: WALL + 60 };

export { tower };
