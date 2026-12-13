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

/** A prop a request changes: `stages` are its other looks (see Prop.stages), '' for nothing drawn. */
const staged = (id: string, sprite: string, stages: string[], tx: number, ty: number, w: number, h: number, footY: number, solid?: Prop['solid']): Prop =>
  ({ id, sprite: sprite && `props/${sprite}.png`, stages: stages.map(s => s && `props/${s}.png`), x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: w / 2, y: footY }, solid });
/** One of Tobin's six plots: dry until watered. Walked over, so a wide spell cast from the middle reaches them all. */
const plot = (n: number, tx: number, ty: number): Prop => staged(`plot-${n}`, 'plot-dry', ['plot-wet'], tx, ty, 32, 32, 22);

town.props = [
  prop('tower', 'tower', 7, 10.1, 96, 160, 148, { halfW: 34, up: 44, down: 0 }, 'tower-door'),
  hut(1, 16, 9), hut(2, 24, 9), hut(3, 8.5, 17.4),
  prop('well', 'well', 20, 12, 48, 64, 58, { halfW: 17, up: 16, down: 2 }, 'well'),
  prop('board', 'board', 24.5, 11.4, 48, 48, 44, { halfW: 14, up: 6, down: 2 }, 'board'),
  tree(1, 2, 3.5), tree(2, 14.5, 3), tree(3, 1.5, 12.5), tree(4, 27, 5), tree(5, 37.5, 16), tree(6, 14, 21),
  tree(7, 34, 3), tree(8, 38.5, 5.5), tree(9, 25, 21.5), tree(10, 10, 6),
  prop('sign-forest', 'sign', 35.5, 10.4, 32, 48, 44, { halfW: 4, up: 4, down: 1 }),
  // what the requests are about (stream G). Spots are placeholders.
  staged('lantern', 'lantern', ['lantern-lit'], 17.5, 12.7, 32, 64, 62, { halfW: 4, up: 4, down: 1 }),
  staged('hearth', 'hearth', ['hearth-cold'], 13.9, 9.7, 48, 48, 43, { halfW: 15, up: 12, down: 1 }),
  staged('forge', 'forge', ['forge-hot'], 29.4, 13.9, 64, 64, 56, { halfW: 22, up: 18, down: 2 }),
  plot(1, 4.5, 19.6), plot(2, 6, 19.6), plot(3, 7.5, 19.6), plot(4, 4.5, 21.1), plot(5, 6, 21.1), plot(6, 7.5, 21.1),
  staged('cabbages', 'cabbages', ['cabbages-beetles', 'cabbages-burnt'], 10, 20.6, 64, 32, 27, { halfW: 24, up: 8, down: 1 }),
  // the inn cat: by the door on most days, up on the inn roof (drawn 46 pixels above her spot) while Wick's request is open
  staged('cat-ground', 'cat', [''], 14.9, 10.5, 32, 32, 29),
  staged('cat-roof', '', ['cat-stuck'], 16.5, 9.05, 32, 32, 29 + 46),
  // the general store's stall, on the north side of the square between the two huts (stream H). A stand-in for a store building
  prop('stall', 'stall', 19.6, 9.3, 96, 96, 88, { halfW: 40, up: 20, down: 2 }, 'store'),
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
