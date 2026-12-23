// The town: the first area. Its ground, props and spawn points as data (see ../area.ts for the shapes).
// Who stands here is decided when a world is made: villagers by ../villagers.ts, monsters by ../monsters.ts.
//
// The layout is a stand-in: a cobbled square with the inn on its north side and the well in the middle, a dirt lane
// that winds north-west to the tower's hill (areas/hill.ts), a road that winds north-east past the smithy to the forest
// (areas/forest.ts), a road south to the beach (areas/beach.ts), Old Fen's cottage by the lane, Tobin's farm in the south-west and the pond in the south-east.
//
// It steps down from the north: a green shelf behind the houses, which the mountain's path climbs, then the square and both of its
// roads, and lowest Tobin's farm and the pond, down the south road. Ledges part them, but east of the square it is all one green slope to the pond.
import { blob, newArea, patch, stroke, TILE, type Area, type Prop } from '../area';
import { ease, level, shape, sinkWater, terrace } from './shaping';

export const COLS = 48;
export const ROWS = 28;

const town: Area = { ...newArea('town', COLS, ROWS), wards: true };
// The square is cobbled and its edge is uneven. The cobbles run a little way out along each road and then give
// way to worn dirt lanes, which wind instead of turning square corners. Footpaths lead to the doors off the road.
blob(town, 'dirt', 7.2, 22.6, 4.6, 3);                                                                    // Tobin's field
stroke(town, 'dirt', [[19, 14.2], [14.5, 14.3], [11.5, 13.4], [9.6, 11.4], [7.4, 9.6], [3.5, 9], [0, 9]], 2.4);   // lane west, off the map to the tower's hill
stroke(town, 'dirt', [[13.5, 10.9], [13.3, 12.2], [13.8, 13.8]], 1.5);                                    // ... with a footpath to Fen's door
stroke(town, 'dirt', [[29, 14.2], [33.5, 14.2], [35.6, 13.4], [37.2, 12.2], [41, 11.8], [44.5, 12.3], [48, 12]], 2.4); // road east, off the map to the forest
stroke(town, 'dirt', [[36.5, 10.2], [36.3, 11.2], [36.9, 12.2]], 1.5);                                    // ... with a footpath to the smithy
stroke(town, 'dirt', [[24, 17], [24.4, 20.5], [23.5, 24], [24.2, 28]], 2.4);                              // road south, off the map to the beach
stroke(town, 'dirt', [[16, 23], [16.8, 24.4], [20, 24.9], [23.6, 24.2]], 1.5);                            // ... with a footpath to the farmhouse
stroke(town, 'dirt', [[11.5, 23], [13.5, 24.2], [16.8, 24.4]], 1.5);                                      // ... and on to the field
blob(town, 'cobble', 24, 14.4, 6.4, 3.5);                                                                 // the square
blob(town, 'cobble', 20.2, 12.6, 2.6, 2.2);                                                               // ... reaching up to the inn on both sides
blob(town, 'cobble', 28.2, 12.6, 2.8, 2.2);
stroke(town, 'cobble', [[22.5, 11.2], [22.8, 13]], 2);                                                    // ... and to its door
stroke(town, 'cobble', [[18, 14.3], [15.6, 14.3]], 2.2);                                                  // cobbles a little way along each road
stroke(town, 'cobble', [[30, 14.2], [32.4, 14.2]], 2.2);
stroke(town, 'cobble', [[24, 17.5], [24.3, 19.6]], 2.2);
blob(town, 'water', 38, 22.6, 5.2, 2.9);                                                                  // the pond
blob(town, 'water', 39.6, 21.2, 3, 2.4);
blob(town, 'water', 1.3, 21.6, 1.7, 2);                                                                   // Tobin's duck pond, just west of his field: a ditch from it waters his plots
patch(town, 'forest', 42, 0, 48, 8);    // the edge of the wilds, ragged
patch(town, 'forest', 31, 0, 48, 2);
patch(town, 'forest', 0, 0, 6, 4);      // the woods below the hill
stroke(town, 'dirt', [[9.6, 11.4], [9.1, 8.4], [9.6, 5], [9.2, 0]], 1.7); // a footpath north off the lane, up to the mountain and the mine

// the square and its roads stand over the farm: a ledge the south road comes down through, and a slope at the square's south-east corner
terrace(town, (x, y) => Math.min(18.35 + 1.25 * ease((x - 18.6) / 1.6) + 0.16 * Math.sin(x * 1.3) + 0.08 * Math.sin(x * 2.9) - y, 30.4 - x), 26,
  [{ x: 24.2, y: 19.6, r: 3, run: 3.4 }, { x: 31, y: 16.4, r: 3.6, run: 2.6 }]);
shape(town, (_x, y, had) => Math.max(had, 26 * ease((15.3 - y) / 2.8 + 0.5)));        // from the road east it is a slope down to the pond
// the shelf behind the houses: the path to the mountain climbs it, and so does the edge of the wilds in the east
terrace(town, (x, y) => 7.05 + 0.5 * ease((x - 25) / 2) - 1.1 * ease((x - 30) / 2.5) + 0.14 * Math.sin(x * 1.2 + 1) + 0.07 * Math.sin(x * 2.7) - y, 30,
  [{ x: 9.4, y: 6.8, r: 3, run: 3.6 }, { x: 45, y: 6.4, r: 6.5, run: 4 }]);
sinkWater(town, 2.6);
level(town, 43.2, 16.6, 1.9, 0.9, 14, 1.2); // a flat place on the slope for the way gate (features/growing)

const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footX: number, footY: number,
  solid?: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: footX, y: footY }, solid, use });
const tree = (n: number, tx: number, ty: number): Prop => ({ ...prop(`tree-${n}`, 'tree', tx, ty, 64, 80, 32, 74, { halfW: 8, up: 8, down: 2 }), tree: 'oak' });
const pine = (n: number, tx: number, ty: number): Prop => ({ ...prop(`pine-${n}`, 'pine', tx, ty, 64, 96, 32, 90, { halfW: 7, up: 8, down: 2 }), tree: 'pine' });
const lamp = (n: number, tx: number, ty: number): Prop => prop(`lamp-${n}`, 'lamp', tx, ty, 16, 75, 8, 73, { halfW: 4, up: 4, down: 1 });
const fence = (n: number, tx: number, ty: number): Prop => prop(`fence-${n}`, 'fence', tx, ty, 60, 27, 30, 25, { halfW: 30, up: 4, down: 1 });
const barrel = (n: number, tx: number, ty: number): Prop => prop(`barrel-${n}`, 'barrel', tx, ty, 18, 26, 9, 24, { halfW: 8, up: 8, down: 1 });
/** A bale of hay at Tobin's farm. It catches fire, and the fire is fed: it burns until it is put out (states.ts). */
const hay = (n: number, tx: number, ty: number): Prop =>
  ({ ...prop(`hay-${n}`, 'hay', tx, ty, 35, 35, 17, 31, { halfW: 15, up: 16, down: 1 }), catches: { fed: true } });
const flowers = (n: number, tx: number, ty: number): Prop => prop(`flowers-${n}`, 'flowers', tx, ty, 24, 25, 12, 23);
const bush = (n: number, tx: number, ty: number): Prop => prop(`bush-${n}`, 'bush', tx, ty, 32, 32, 16, 27, { halfW: 11, up: 8, down: 1 });
const rock = (n: number, tx: number, ty: number): Prop => prop(`rock-${n}`, 'rock', tx, ty, 32, 32, 16, 27, { halfW: 13, up: 10, down: 1 });

/** A building's sign: the same post and hanging board everywhere, with the building's icon (scripts/signs.py). */
const signOf = (kind: string, tx: number, ty: number): Prop => prop(`sign-${kind}`, `sign-${kind}`, tx, ty, 42, 66, 6, 64, { halfW: 3, up: 3, down: 1 });

/** A prop a request changes: `stages` are its other looks (see Prop.stages), '' for nothing drawn. */
const staged = (id: string, sprite: string, stages: string[], tx: number, ty: number, w: number, h: number, footY: number, solid?: Prop['solid'], hit?: Prop['hit']): Prop =>
  ({ id, sprite: sprite && `props/${sprite}.png`, stages: stages.map(s => s && `props/${s}.png`), x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: w / 2, y: footY }, solid, ...(hit ? { hit } : {}) });
/**
 * One of Tobin's six plots, on the tile whose top-left corner is tx, ty: the same soil as a plot the mage makes in his
 * own garden (gardenView.ts), dry until watered. Walked over, so a wide spell cast from the middle reaches them all.
 */
const plot = (n: number, tx: number, ty: number): Prop => ({ ...staged(`plot-${n}`, 'plot-soil', ['plot-soil-wet'], tx + 0.5, ty + 0.5, 32, 32, 16), drinks: true });
/** The turnips growing on a plot of Tobin's, standing where a crop stands on a garden plot (cropProps in gardenView.ts). */
const turnips = (n: number, tx: number, ty: number): Prop =>
  ({ id: `turnips-${n}`, sprite: 'plants/turnips.png', x: Math.round((tx + 0.5) * TILE), y: Math.round((ty + 0.5) * TILE) + 7, w: 32, h: 32, foot: { x: 16, y: 27 } });
/** Tobin's field: two rows of three plots, each with its turnips, and a path between the rows where he stands. */
const FIELD = [[6, 21], [7, 21], [8, 21], [6, 23], [7, 23], [8, 23]] as const;

/**
 * The four buildings, all facing south and seen from a high three-quarter camera (roof from above, front wall below it). Each is five to seven tiles wide, so a door is taller than the people who use
 * it. A building blocks the ground under its walls; `DOORS` says where somebody stands at each front door.
 */
const inn = prop('inn', 'inn', 22.5, 10.9, 220, 198, 109, 196, { halfW: 100, up: 72, down: 0 });
const cottage = prop('cottage', 'cottage', 13.5, 10.5, 174, 179, 86, 177, { halfW: 75, up: 62, down: 0 });
const smithy = prop('smithy', 'smithy', 36.5, 9.7, 224, 227, 111, 225, { halfW: 95, up: 76, down: 0 });
const farmhouse = prop('farmhouse', 'farmhouse', 16, 22.6, 199, 200, 99, 198, { halfW: 84, up: 66, down: 0 });

/** Where to stand at each building's front door (and at the smithy's anvil), in map pixels. */
export const DOORS = {
  inn: { x: inn.x, y: inn.y + 8 },
  cottage: { x: cottage.x, y: cottage.y + 8 },
  smithy: { x: smithy.x, y: smithy.y + 8 },
  anvil: { x: smithy.x - 59, y: smithy.y + 12 },
  farmhouse: { x: farmhouse.x, y: farmhouse.y + 8 },
};

town.props = [
  inn, cottage, smithy, farmhouse,
  signOf('inn', 25.1, 11.3), signOf('smithy', 38.5, 10.2),
  prop('well', 'well', 24, 14.6, 52, 66, 26, 62, { halfW: 22, up: 18, down: 2 }, 'well'),
  prop('board', 'board', 26.5, 12, 44, 50, 22, 48, { halfW: 14, up: 6, down: 2 }, 'board'),
  prop('sign-forest', 'sign', 44.2, 10.6, 32, 52, 14, 50, { halfW: 4, up: 4, down: 1 }),
  prop('sign-hill', 'sign', 2.5, 7.6, 32, 52, 14, 50, { halfW: 4, up: 4, down: 1 }),
  prop('sign-beach', 'sign', 26.2, 26.4, 32, 52, 14, 50, { halfW: 4, up: 4, down: 1 }),
  prop('sign-mountain', 'sign', 10.7, 6.2, 32, 52, 14, 50, { halfW: 4, up: 4, down: 1 }),
  // the square
  lamp(1, 18.6, 17.4), lamp(2, 29.6, 17.4), 
  flowers(1, 19, 11), flowers(2, 28.8, 18.4), flowers(3, 20, 18.6),
  // the lane and Fen's cottage
  lamp(4, 10.7, 12.8), flowers(4, 11.1, 10.9), flowers(5, 15.9, 10.8), flowers(6, 11.6, 11.4), bush(1, 16.4, 10.2),
  tree(1, 3, 6.5), tree(2, 17.6, 6.4), tree(3, 5.5, 12.6), tree(4, 2, 16.5), tree(5, 7, 6.6),
  pine(1, 1.5, 2.8), pine(2, 3.8, 3.6), pine(3, 5.2, 2.2),
  // the smithy and the road to the forest
  lamp(5, 34.5, 12.8), barrel(3, 40.1, 9.9), rock(1, 40.6, 14.2), bush(2, 31.5, 9), flowers(7, 38.5, 14),
  tree(6, 28.6, 6.8), tree(7, 31.2, 5), tree(8, 41, 9.4), tree(9, 46.5, 16),
  pine(4, 44, 4), pine(5, 47.2, 4.6), pine(6, 34, 1.9), pine(7, 38.5, 1.8), pine(8, 43, 1.6), pine(9, 46.8, 2.6),
  // Tobin's farm
  fence(1, 4, 19.5), fence(2, 5.9, 19.5), fence(3, 7.8, 19.5), fence(4, 9.7, 19.5),
  hay(1, 12.3, 24.6), hay(2, 13.2, 25.1), hay(3, 12.8, 25.8), flowers(8, 18.7, 23), barrel(4, 12.6, 21.8),
  tree(10, 2.5, 27), tree(11, 19.5, 25.5), tree(12, 9, 17.6), tree(13, 15, 27.4),
  // the pond
  rock(2, 32.4, 25.4), rock(3, 43.8, 20.4), bush(3, 32.2, 19.6), flowers(9, 44, 23.5), flowers(10, 34.3, 18.4),
  tree(14, 29, 22.5), tree(15, 45, 18.6), tree(16, 46, 26.5), tree(17, 31, 27), tree(18, 39.5, 17.4),
  // what the requests are about (stream G). Spots are placeholders.
  // Wick's, on the square. A thin post to walk round, with a much bigger box for spells so lighting it is not fiddly (numbers are placeholders)
  staged('lantern', 'lantern', ['lantern-lit'], 19, 15.2, 18, 72, 70, { halfW: 4, up: 4, down: 1 }, { halfW: 12, up: 14, down: 8 }),
  staged('hearth', 'hearth', ['hearth-cold'], 18.2, 11.9, 56, 58, 54, { halfW: 24, up: 22, down: 1 }),  // Maren's, beside the inn
  staged('forge', 'forge', ['forge-hot'], 31.9, 10.6, 67, 74, 72, { halfW: 30, up: 22, down: 2 }),      // Isolde's, beside the smithy
  ...FIELD.flatMap(([tx, ty], i) => [plot(i + 1, tx, ty), turnips(i + 1, tx, ty)]),
  staged('cabbages', 'cabbages', ['cabbages-beetles', 'cabbages-burnt'], 10, 24.2, 64, 32, 27, { halfW: 24, up: 8, down: 1 }),
  // the daily chores' own two: the inn's washing line in the gap west of the inn (wet while Maren's job is open), and
  // the trough east of Tobin's farmhouse (empty while his is). Spots and boxes are placeholders
  staged('washing', 'washing', ['washing-wet', 'washing-scorched'], 17.6, 9.7, 64, 48, 36, { halfW: 22, up: 3, down: 1 }, { halfW: 24, up: 18, down: 6 }),
  { ...staged('trough', 'trough', ['trough-empty'], 20.2, 22.9, 48, 32, 21, { halfW: 21, up: 8, down: 1 }, { halfW: 24, up: 14, down: 6 }), drinks: true },
  // the smith's order book, by the smithy's door: where the tower's upgrades are ordered (upgrades.ts). The spot is a placeholder
  prop('orders', 'orders', 33.7, 10.2, 27, 43, 13.5, 42, { halfW: 8, up: 5, down: 1 }, 'orders'),
  // the inn cat: by the door on most days, up on the inn roof (drawn 115 pixels above her spot) while Wick's request is open
  staged('cat-ground', 'cat', [''], 23.5, 11.35, 32, 32, 29),
  staged('cat-roof', '', ['cat-stuck'], 24.1, 10.95, 32, 32, 29 + 115),
  // the general store's stall, on the north-east corner of the square with its sign beside it (stream H). A stand-in for a store building
  prop('stall', 'stall', 28.8, 11.6, 98, 96, 49, 92, { halfW: 42, up: 20, down: 2 }, 'store'), signOf('store', 30.5, 11.9),
];

// Walking off the east end of the road leads into the forest, off the west end of the lane to the tower's hill and
// off the bottom of the south road to the beach (the other halves are in forest.ts, hill.ts and beach.ts).
town.exits = [
  { id: 'to-forest', x0: COLS * TILE - 14, y0: 11 * TILE, x1: COLS * TILE, y1: 13 * TILE, to: 'forest', at: { x: 1.5 * TILE, y: 11.5 * TILE }, dir: 'east' },
  { id: 'to-hill', x0: 0, y0: 8 * TILE, x1: 14, y1: 10 * TILE, to: 'hill', at: { x: 30.5 * TILE, y: 16 * TILE }, dir: 'west' },
  { id: 'to-mountain', x0: 8 * TILE, y0: 0, x1: 10.5 * TILE, y1: 38, to: 'mountain', at: { x: 15 * TILE, y: 18.5 * TILE }, dir: 'north' },
  { id: 'to-beach', x0: 22.5 * TILE, y0: ROWS * TILE - 14, x1: 25.5 * TILE, y1: ROWS * TILE, to: 'beach', at: { x: 22 * TILE, y: 2 * TILE }, dir: 'south' },
];

// No monster lives in the town: by day it is safe. The only ones ever here are the night's, which the defense
// night walks in from the gates and takes off the map again (see ../defense/night.ts).
town.spawns = [];

/** On the square, south-west of the well. */
town.start = { x: 22 * TILE, y: 16 * TILE };

export { town };
