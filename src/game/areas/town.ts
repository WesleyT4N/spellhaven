// The town: the first area. Its ground, props and spawn points as data (see ../area.ts for the shapes).
// Who stands here is decided when a world is made: villagers by ../villagers.ts, monsters by ../monsters.ts.
//
// This layout is a stand-in modelled on the art thread's town mock (docs/town-mock.png).
import { newArea, paint, TILE, type Area, type Prop } from '../area';

export const COLS = 40;
export const ROWS = 24;

const town: Area = newArea('town', COLS, ROWS);
paint(town, 'cobble', 12, 9, 28, 14);   // the square
paint(town, 'cobble', 18, 14, 21, 24);  // road south, off the map
paint(town, 'cobble', 5, 10, 12, 12);   // lane west to the tower
paint(town, 'cobble', 28, 11, 40, 12);  // road east, off the map
paint(town, 'dirt', 3, 18, 11, 22);     // Tobin's field
paint(town, 'water', 27, 17, 36, 22);   // the pond
paint(town, 'forest', 31, 0, 40, 7);    // the edge of the wilds

const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footY: number,
  solid: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: tx * TILE, y: ty * TILE, w, h, foot: { x: w / 2, y: footY }, solid, use });
const tree = (n: number, tx: number, ty: number): Prop => prop(`tree-${n}`, 'tree', tx, ty, 64, 80, 74, { halfW: 8, up: 8, down: 2 });
const hut = (n: number, tx: number, ty: number): Prop => prop(`hut-${n}`, 'hut', tx, ty, 96, 96, 88, { halfW: 36, up: 40, down: 0 });

town.props = [
  prop('tower', 'tower', 7, 10.1, 96, 160, 148, { halfW: 34, up: 44, down: 0 }, 'tower-door'),
  hut(1, 16, 9), hut(2, 24, 9), hut(3, 8.5, 17.4),
  prop('well', 'well', 20, 12, 48, 64, 58, { halfW: 17, up: 16, down: 2 }, 'well'),
  prop('board', 'board', 24.5, 11.4, 48, 48, 44, { halfW: 14, up: 6, down: 2 }, 'board'),
  tree(1, 2, 3.5), tree(2, 14.5, 3), tree(3, 1.5, 12.5), tree(4, 27, 5), tree(5, 37.5, 16), tree(6, 14, 21),
  tree(7, 34, 3), tree(8, 38.5, 5.5), tree(9, 25, 21.5), tree(10, 10, 6),
  prop('sign-forest', 'sign', 35.5, 10.4, 32, 48, 44, { halfW: 4, up: 4, down: 1 }),
  // the general store's stall, at the north-west corner of the square (stream H). A stand-in for a store building
  prop('stall', 'stall', 13.3, 9.3, 96, 96, 88, { halfW: 40, up: 20, down: 2 }, 'store'),
];

// Walking off the east end of the road leads into the forest (the other half is in forest.ts).
town.exits = [
  // the tower's door: walking up to it leads inside (the other half is in tower.ts)
  { id: 'to-tower', x0: 7 * TILE - 9, y0: 10.1 * TILE, x1: 7 * TILE + 9, y1: 10.1 * TILE + 8, to: 'tower', at: { x: 6.5 * TILE, y: 9 * TILE - 30 }, dir: 'north' },
  { id: 'to-forest', x0: COLS * TILE - 14, y0: 10.5 * TILE, x1: COLS * TILE, y1: 12.5 * TILE, to: 'forest', at: { x: 1.5 * TILE, y: 11.5 * TILE }, dir: 'east' },
];

// placeholder monster spawns at the forest edge
town.spawns = [
  { id: 'edge-1', x: 33 * TILE, y: 6 * TILE, monster: 'capling' },
  { id: 'edge-2', x: 35.5 * TILE, y: 6.8 * TILE, monster: 'bramble-imp' },
  { id: 'edge-3', x: 37.5 * TILE, y: 9.5 * TILE, monster: 'lantern-shade' },
];

/** On the square, west of the well. */
town.start = { x: 13 * TILE, y: 13 * TILE };

export { town };
