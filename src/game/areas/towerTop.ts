// The top floor of the mage's tower: one room under the roof, with three tall windows over the hills to the sea and the
// stormglass in the middle of it, where spells make tomorrow's weather (weather.ts). The stairs to it stand in the tower's
// room only once the floor is open (floors.ts), and the stormglass on it only once it is built (data/upgrades.ts). None of its furniture can be moved.
//
// Like the tower's room it is one picture (assets/props/tower-top-room.png, built by scripts/towertop.py) on a map a
// little bigger than its floor, walled in by unseen solid props. What the windows show is drawn by scenes/towerView.ts.
// The layout is a stand-in.
import { newArea, paint, TILE, type Area, type Prop } from '../area';

export const TOWER_TOP = 'tower-top';
export const COLS = 9;
export const ROWS = 9;
const W = COLS * TILE, H = ROWS * TILE;
/** The floor, in map pixels. scripts/towertop.py draws the picture from the same numbers. */
export const TOP_ROOM = { x0: 32, y0: 64, x1: 256, y1: 264 };
/** The top-left corner of the picture of its windows (200 by 56) on the back wall. */
export const TOP_WINDOWS = { x: 44, y: 3 };
/** The stormglass's base point: over the star in the floor. */
export const GLASS_AT = { x: 150, y: 150 };
/** The near edge of the hole the stairs come up through. */
export const HATCH = { x: 66, y: 172 };
/** The size of that hole, and the stairs in it: how many and how far down each is from the one above. They climb away from the viewer, as they do in the room below, and end at its far edge, the highest level with the floor. */
export const STAIRWELL = { halfW: 14, deep: 38, steps: 8, rise: 4.6 };
const FAR_EDGE = HATCH.y - STAIRWELL.deep;
/** Where he stands when he has come up the stairs. */
export const TOP_LANDING = { x: HATCH.x, y: FAR_EDGE - 20 };

const towerTop: Area = newArea(TOWER_TOP, COLS, ROWS);
paint(towerTop, 'planks', 0, 0, COLS, ROWS);

const prop = (id: string, sprite: string, x: number, y: number, w: number, h: number, footY: number, solid?: Prop['solid']): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: footY }, solid });
/** The walls as blocks: everything outside the floor is solid. */
const block = (id: string, x0: number, x1: number, y0: number, y1: number): Prop =>
  ({ id, sprite: '', x: (x0 + x1) / 2, y: y1, w: x1 - x0, h: y1 - y0, foot: { x: (x1 - x0) / 2, y: y1 - y0 }, solid: { halfW: (x1 - x0) / 2, up: y1 - y0, down: 0 } });

towerTop.props = [
  // the room itself: drawn first (its ground line is the top of the map), nothing about it is solid
  { id: 'room', sprite: 'props/tower-top-room.png', x: W / 2, y: 0, w: W, h: H, foot: { x: W / 2, y: 0 } },
  block('edge-top', 0, W, 0, TOP_ROOM.y0), block('edge-w', 0, TOP_ROOM.x0, TOP_ROOM.y0, H),
  block('edge-e', TOP_ROOM.x1, W, TOP_ROOM.y0, H), block('edge-s', TOP_ROOM.x0, TOP_ROOM.x1, TOP_ROOM.y1, H),
  // the hole the stairs come up through, railed on three sides: he goes down it from its open far side
  { ...prop('hatch', 'stair-hatch', HATCH.x, HATCH.y, 46, 44, 43, { halfW: STAIRWELL.halfW + 3, up: STAIRWELL.deep, down: 2 }), opening: { halfW: STAIRWELL.halfW, up: STAIRWELL.deep } },
  // spells cast into it make tomorrow's weather
  { ...prop('stormglass', 'stormglass', GLASS_AT.x, GLASS_AT.y, 64, 100, 94, { halfW: 21, up: 18, down: 3 }), hit: { halfW: 25, up: 30, down: 8 }, upgrade: 'stormglass' },
  prop('telescope', 'telescope', 106, 98, 33, 51, 49, { halfW: 13, up: 10, down: 0 }),
  prop('star-globe', 'star-globe', 236, 92, 28, 44, 42, { halfW: 11, up: 8, down: 0 }),
  prop('star-desk', 'star-desk', 224, 214, 53, 50, 48, { halfW: 24, up: 18, down: 0 }),
  prop('plant', 'plant', 50, 246, 32, 55, 53, { halfW: 10, up: 8, down: 1 }),
];

// Down the stairs, back into the tower's room (the other half is in tower.ts, whose STAIRS this spot is in front of).
towerTop.exits = [
  { id: 'to-tower', x0: HATCH.x - 14, y0: FAR_EDGE - 8, x1: HATCH.x + 14, y1: FAR_EDGE, to: 'tower', at: { x: 48, y: 122 }, dir: 'south',
    stairs: { x: HATCH.x, y: FAR_EDGE + 1.5 * STAIRWELL.deep / STAIRWELL.steps, steps: STAIRWELL.steps - 1, run: STAIRWELL.deep / STAIRWELL.steps, rise: -STAIRWELL.rise } },
];
towerTop.start = { ...TOP_LANDING };

export { towerTop };
