// The town: the first area. Its ground, props and spawn points as data (see ../area.ts for the shapes).
// Who stands here is decided when a world is made: villagers by ../villagers.ts, monsters by ../monsters.ts.
//
// The layout is a stand-in: a square with the inn on its north side and the well in the middle, a lane that bends
// north-west to the tower's hill (areas/hill.ts), a road that bends north-east past the smithy to the forest
// (areas/forest.ts), Old Fen's cottage by the lane, Tobin's farm in the south-west and the pond in the south-east.
import { newArea, paint, TILE, type Area, type Prop } from '../area';

export const COLS = 48;
export const ROWS = 28;

const town: Area = newArea('town', COLS, ROWS);
// each terrain needs a strip of grass between it and the next (see ../area.ts)
paint(town, 'cobble', 18, 11, 30, 17);  // the square
paint(town, 'cobble', 21, 17, 27, 19);  // its south end
paint(town, 'cobble', 23, 19, 25, 28);  // road south, off the map
paint(town, 'cobble', 8, 13, 18, 15);   // lane west
paint(town, 'cobble', 8, 8, 10, 15);    // ... turning north
paint(town, 'cobble', 0, 8, 10, 10);    // ... and west again, off the map to the tower's hill
paint(town, 'cobble', 30, 13, 37, 15);  // road east
paint(town, 'cobble', 35, 11, 37, 15);  // ... turning north below the smithy
paint(town, 'cobble', 35, 11, 48, 13);  // ... and east again, off the map to the forest
paint(town, 'dirt', 3, 20, 11, 25);     // Tobin's field
paint(town, 'water', 33, 21, 43, 24);   // the pond
paint(town, 'water', 35, 19, 41, 26);
paint(town, 'forest', 42, 0, 48, 8);    // the edge of the wilds
paint(town, 'forest', 31, 0, 48, 2);
paint(town, 'forest', 0, 0, 6, 4);      // the woods below the hill

const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footX: number, footY: number,
  solid?: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: footX, y: footY }, solid, use });
const tree = (n: number, tx: number, ty: number): Prop => prop(`tree-${n}`, 'tree', tx, ty, 64, 80, 32, 74, { halfW: 8, up: 8, down: 2 });
const pine = (n: number, tx: number, ty: number): Prop => prop(`pine-${n}`, 'pine', tx, ty, 64, 96, 32, 90, { halfW: 7, up: 8, down: 2 });
const lamp = (n: number, tx: number, ty: number): Prop => prop(`lamp-${n}`, 'lamp', tx, ty, 12, 61, 6, 59, { halfW: 4, up: 4, down: 1 });
const fence = (n: number, tx: number, ty: number): Prop => prop(`fence-${n}`, 'fence', tx, ty, 60, 27, 30, 25, { halfW: 30, up: 4, down: 1 });
const barrel = (n: number, tx: number, ty: number): Prop => prop(`barrel-${n}`, 'barrel', tx, ty, 22, 28, 11, 26, { halfW: 10, up: 8, down: 1 });
const hay = (n: number, tx: number, ty: number): Prop => prop(`hay-${n}`, 'hay', tx, ty, 28, 22, 14, 20, { halfW: 13, up: 8, down: 1 });
const flowers = (n: number, tx: number, ty: number): Prop => prop(`flowers-${n}`, 'flowers', tx, ty, 24, 25, 12, 23);
const bush = (n: number, tx: number, ty: number): Prop => prop(`bush-${n}`, 'bush', tx, ty, 32, 32, 16, 27, { halfW: 11, up: 8, down: 1 });
const rock = (n: number, tx: number, ty: number): Prop => prop(`rock-${n}`, 'rock', tx, ty, 32, 32, 16, 27, { halfW: 13, up: 10, down: 1 });

/** A building's sign: the same post and hanging board everywhere, with the building's icon (scripts/signs.py). */
const signOf = (kind: string, tx: number, ty: number): Prop => prop(`sign-${kind}`, `sign-${kind}`, tx, ty, 39, 59, 7, 57, { halfW: 3, up: 3, down: 1 });

/** A prop a request changes: `stages` are its other looks (see Prop.stages), '' for nothing drawn. */
const staged = (id: string, sprite: string, stages: string[], tx: number, ty: number, w: number, h: number, footY: number, solid?: Prop['solid']): Prop =>
  ({ id, sprite: sprite && `props/${sprite}.png`, stages: stages.map(s => s && `props/${s}.png`), x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: w / 2, y: footY }, solid });
/** One of Tobin's six plots: dry until watered. Walked over, so a wide spell cast from the middle reaches them all. */
const plot = (n: number, tx: number, ty: number): Prop => staged(`plot-${n}`, 'plot-dry', ['plot-wet'], tx, ty, 32, 32, 22);

/**
 * The four buildings, all drawn front on (facing south). Each is five to seven tiles wide, so a door is taller than the people who use
 * it. A building blocks the ground under its walls; `DOORS` says where somebody stands at each front door.
 */
const inn = prop('inn', 'inn', 22.5, 10.9, 203, 172, 101, 170, { halfW: 96, up: 60, down: 0 });
const cottage = prop('cottage', 'cottage', 13.5, 10.5, 172, 164, 86, 162, { halfW: 75, up: 52, down: 0 });
const smithy = prop('smithy', 'smithy', 36.5, 9.7, 203, 180, 101, 174, { halfW: 82, up: 56, down: 0 });
const farmhouse = prop('farmhouse', 'farmhouse', 16, 22.6, 180, 175, 90, 172, { halfW: 72, up: 56, down: 0 });

/** Where to stand at each building's front door (and at the smithy's anvil), in map pixels. */
export const DOORS = {
  inn: { x: inn.x, y: inn.y + 8 },
  cottage: { x: cottage.x, y: cottage.y + 8 },
  smithy: { x: smithy.x, y: smithy.y + 8 },
  anvil: { x: smithy.x - 59, y: smithy.y + 12 },
  farmhouse: { x: farmhouse.x - 3, y: farmhouse.y + 8 },
};

town.props = [
  inn, cottage, smithy, farmhouse,
  signOf('inn', 25.1, 11.3), signOf('smithy', 38.5, 10.2),
  prop('well', 'well', 24, 14.6, 48, 64, 24, 58, { halfW: 17, up: 16, down: 2 }, 'well'),
  prop('board', 'board', 26.7, 12, 48, 48, 24, 44, { halfW: 14, up: 6, down: 2 }, 'board'),
  prop('sign-forest', 'sign', 44.2, 10.6, 32, 48, 16, 44, { halfW: 4, up: 4, down: 1 }),
  prop('sign-hill', 'sign', 2.5, 7.6, 32, 48, 16, 44, { halfW: 4, up: 4, down: 1 }),
  // the square
  lamp(1, 18.6, 17.4), lamp(2, 29.6, 17.4), 
  flowers(1, 19, 11), flowers(2, 28.8, 18.4), flowers(3, 20, 18.6),
  // the lane and Fen's cottage
  lamp(4, 10.7, 12.8), flowers(4, 11.1, 10.9), flowers(5, 15.9, 10.8), flowers(6, 11.6, 11.4), bush(1, 16.4, 10.2),
  tree(1, 3, 6.5), tree(2, 17.6, 6.4), tree(3, 5.5, 12.6), tree(4, 2, 16.5), tree(5, 7, 6.6),
  pine(1, 1.5, 2.8), pine(2, 3.8, 3.6), pine(3, 5.2, 2.2),
  // the smithy and the road to the forest
  lamp(5, 34.5, 12.8), barrel(3, 39.6, 9.9), rock(1, 40.6, 14.2), bush(2, 31.5, 9), flowers(7, 38.5, 14),
  tree(6, 28.6, 6.8), tree(7, 31.2, 5), tree(8, 41, 9.4), tree(9, 46.5, 16),
  pine(4, 44, 4), pine(5, 47.2, 4.6), pine(6, 34, 1.9), pine(7, 38.5, 1.8), pine(8, 43, 1.6), pine(9, 46.8, 2.6),
  // Tobin's farm
  fence(1, 4, 19.5), fence(2, 5.9, 19.5), fence(3, 7.8, 19.5), fence(4, 9.7, 19.5),
  hay(1, 12.3, 24.6), hay(2, 13.2, 25.1), hay(3, 12.8, 25.8), flowers(8, 18.7, 23), barrel(4, 13.4, 22.5),
  tree(10, 2.5, 27), tree(11, 19.5, 25.5), tree(12, 9, 17.6), tree(13, 15, 27.4),
  // the pond
  rock(2, 32.4, 25.4), rock(3, 43.8, 20.4), bush(3, 32.2, 19.6), flowers(9, 44, 23.5), flowers(10, 34.3, 18.4),
  tree(14, 29, 22.5), tree(15, 45, 18.6), tree(16, 46, 26.5), tree(17, 31, 27), tree(18, 39.5, 17.4),
  // what the requests are about (stream G). Spots are placeholders.
  staged('lantern', 'lantern', ['lantern-lit'], 19, 15.2, 32, 64, 62, { halfW: 4, up: 4, down: 1 }),   // Wick's, on the square
  staged('hearth', 'hearth', ['hearth-cold'], 18.6, 11.9, 48, 48, 43, { halfW: 15, up: 12, down: 1 }),  // Maren's, beside the inn
  staged('forge', 'forge', ['forge-hot'], 32.2, 10.6, 64, 64, 56, { halfW: 22, up: 18, down: 2 }),      // Isolde's, beside the smithy
  plot(1, 5, 21.6), plot(2, 6.5, 21.6), plot(3, 8, 21.6), plot(4, 5, 23.1), plot(5, 6.5, 23.1), plot(6, 8, 23.1),
  staged('cabbages', 'cabbages', ['cabbages-beetles', 'cabbages-burnt'], 10, 24.2, 64, 32, 27, { halfW: 24, up: 8, down: 1 }),
  // the inn cat: by the door on most days, up on the inn roof (drawn 115 pixels above her spot) while Wick's request is open
  staged('cat-ground', 'cat', [''], 23.5, 11.35, 32, 32, 29),
  staged('cat-roof', '', ['cat-stuck'], 24.1, 10.95, 32, 32, 29 + 115),
  // the general store's stall, on the north-east corner of the square with its sign beside it (stream H). A stand-in for a store building
  prop('stall', 'stall', 28.8, 11.6, 96, 96, 48, 88, { halfW: 40, up: 20, down: 2 }, 'store'), signOf('store', 30.35, 11.9),
];

// Walking off the east end of the road leads into the forest, and off the west end of the lane to the tower's
// hill (the other halves are in forest.ts and hill.ts).
town.exits = [
  { id: 'to-forest', x0: COLS * TILE - 14, y0: 11 * TILE, x1: COLS * TILE, y1: 13 * TILE, to: 'forest', at: { x: 1.5 * TILE, y: 11.5 * TILE }, dir: 'east' },
  { id: 'to-hill', x0: 0, y0: 8 * TILE, x1: 14, y1: 10 * TILE, to: 'hill', at: { x: 30.5 * TILE, y: 16 * TILE }, dir: 'west' },
];

// placeholder monster spawns at the forest edge
town.spawns = [
  { id: 'edge-1', x: 43 * TILE, y: 6 * TILE, monster: 'capling' },
  { id: 'edge-2', x: 45.5 * TILE, y: 6.8 * TILE, monster: 'bramble-imp' },
  { id: 'edge-3', x: 46.5 * TILE, y: 9.5 * TILE, monster: 'lantern-shade' },
];

/** On the square, south-west of the well. */
town.start = { x: 22 * TILE, y: 16 * TILE };

export { town };
