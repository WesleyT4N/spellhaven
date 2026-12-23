// The beach: south of the town, down its south road. Grass and a few trees along the top, where the road comes
// in; then sand, a cove with a tide pool, and the sea along the bottom. Its ground, props and gathering spots as
// data (see ../area.ts for the shapes). Three Shell Crabs live on the sand.
//
// The sea has a tide (../tide.ts). What is painted water here is the sea at low water; the sand below the old
// waterline is the flats, which the tide covers each evening. In the east a creek runs up from the bay to a
// hollow, the net flat, where Isolde sets her nets: an Earth wall across the creek's neck keeps it dry.
//
// The layout and what is gathered here are stand-ins: seashells (to sell; the ones out on the flats only at low
// tide), salt crusts on the rocks (the store's Moon salt) and driftwood (firewood).
import { blob, newArea, paint, patch, stroke, TILE, type Area, type Prop } from '../area';
import { WEATHER } from '../data/skies';
import { carve, covered, HIGH_LEVEL, hollow, seaHeights } from './sea';
import { ease, shape, sinkWater, terrace } from './shaping';

export const COLS = 44;
export const ROWS = 26;

const beach: Area = newArea('beach', COLS, ROWS);
patch(beach, 'sand', 0, 6, COLS, ROWS);                 // the sand, with a ragged top edge where the grass gives out
blob(beach, 'sand', 9, 5.6, 5, 2);                      // ... reaching up into the grass in two places
blob(beach, 'sand', 31, 5.8, 6, 2.2);
blob(beach, 'grass', 40.5, 8, 4.2, 3.2);                // a grassy headland in the east
paint(beach, 'water', 0, 23, COLS, ROWS);               // the sea at low water
blob(beach, 'water', 8, 23.4, 9, 2.4);                  // ... coming further up the flats in the west,
blob(beach, 'water', 22, 23.6, 6.5, 3.2);               // the cove in the middle,
blob(beach, 'water', 38, 23.6, 6, 1.6);                 // and a shallow bay in the east
blob(beach, 'water', 30.4, 11.2, 2.3, 1.5);             // the tide pool
// the road from the town comes in at the top and gives out on the sand
stroke(beach, 'dirt', [[22, 0], [21.6, 2.2], [22.6, 4.4], [22, 6.6], [22.5, 8.4]], 2.4);

// How high the sand stands above low water: the distance up from the sea, then the creek and the net flat cut into
// it. The flat lies far above high water, but lower than the creek, so the tide fills it once it runs up the creek.
/** The net flat, where Isolde's nets lie, and the narrow neck of the creek that feeds it (in tiles). */
export const NET_FLAT = { x: 35, y: 14.6 }, CREEK_NECK = { x: 36, y: 17 };
const heights = seaHeights(beach);
hollow(beach, heights, NET_FLAT.x, NET_FLAT.y, 2.8, 1.5, 1.6);
carve(beach, heights, [[35.6, 15.6], [CREEK_NECK.x, CREEK_NECK.y], [36.4, 19], [37.2, 21.4], [37.6, 23]], 1.2, 3.5);
beach.sea = heights;

// How high the land stands: dunes rise from the high-water line to the foot of a bluff, which the grass and the trees are on
// top of. The road comes down through a gap in it, and in the east it reaches out over the sand as the headland. All that a
// thunderstorm's high water covers lies at 0, as every water does.
shape(beach, (x, y) => (24 + 5 * Math.sin(x * 0.9)) * ease((13.5 - y) / 8));
terrace(beach, (x, y) => 5.7 - 1.7 * Math.exp(-(((x - 9) / 3.6) ** 2)) - 1.8 * Math.exp(-(((x - 31) / 4) ** 2)) + 4.6 * ease((x - 36.4) / 2.4)
  + 0.24 * Math.sin(x * 1.3) + 0.12 * Math.sin(x * 2.9) - y, 36, [{ x: 22.3, y: 5.6, r: 4.6, run: 5 }]);
sinkWater(beach, 2, covered(beach, HIGH_LEVEL + WEATHER.surge));

const at = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footY: number, solid?: Prop['solid']): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: w / 2, y: footY }, solid });
const oak = (n: number, tx: number, ty: number): Prop => at(`tree-${n}`, 'tree', tx, ty, 64, 80, 74, { halfW: 8, up: 8, down: 2 });
const bush = (n: number, tx: number, ty: number): Prop => at(`bush-${n}`, 'bush', tx, ty, 32, 32, 27, { halfW: 11, up: 8, down: 1 });
const rock = (n: number, tx: number, ty: number): Prop => at(`rock-${n}`, 'rock', tx, ty, 32, 32, 27, { halfW: 13, up: 10, down: 1 });
/** A tuft of beach grass: walked through, like the town's flowers. */
const dune = (n: number, tx: number, ty: number): Prop => at(`dune-${n}`, 'dune-grass', tx, ty, 26, 27, 25);
/** A big rock standing in the sea. Nobody can reach it, but it still stops a shot. */
const seaRock = (n: number, tx: number, ty: number): Prop => at(`sea-rock-${n}`, 'sea-rock', tx, ty, 50, 45, 41, { halfW: 21, up: 14, down: 2 });
/** A gathering spot: walked over, picked with the interact key. Its sprite follows the plant (data/plants.ts). */
const plant = (id: string, row: string, tx: number, ty: number): Prop =>
  ({ id, sprite: '', x: Math.round(tx * TILE), y: Math.round(ty * TILE), w: 32, h: 32, foot: { x: 16, y: 27 }, use: 'gather', plant: row });

beach.props = [
  // the grass along the top, and the way back to town
  at('sign-town', 'sign', 23.8, 3, 32, 52, 50, { halfW: 4, up: 4, down: 1 }),
  oak(1, 3, 3.4), oak(2, 12.5, 2.6), oak(3, 17.5, 4), oak(4, 27.5, 3.2), oak(5, 36, 2.8), oak(6, 42, 4.6), oak(7, 7.5, 1.8), oak(8, 31.5, 1.6),
  bush(1, 15, 1.6), bush(2, 25.6, 1.4), bush(3, 39, 1.8), bush(4, 41.6, 9),
  // where the grass gives out
  dune(1, 5.5, 6.2), dune(2, 13.6, 6.6), dune(3, 18.4, 6), dune(4, 25.4, 6.4), dune(5, 27.6, 7), dune(6, 36.2, 6.4), dune(7, 2.4, 7.2), dune(8, 38.2, 10.8), dune(9, 20, 7.2),
  // Isolde's nets on the net flat: nothing until her job sets them out (stage 1); the sea tangles them (stage 2)
  { ...at('nets', 'nets', NET_FLAT.x, NET_FLAT.y, 48, 32, 24), sprite: '', stages: ['props/nets.png', 'props/nets-tangled.png'] },
  // the sand
  at('rowboat', 'rowboat', 9, 14.3, 52, 32, 29, { halfW: 24, up: 12, down: 1 }),
  at('driftlog', 'driftlog', 28.6, 13.2, 47, 21, 19, { halfW: 21, up: 7, down: 1 }),
  rock(1, 3.2, 10.6), rock(2, 27.6, 10.4), rock(3, 39.4, 12.2), rock(4, 18.6, 12.4), rock(5, 42.4, 15.4),
  // out in the sea
  seaRock(1, 4.5, 24.6), seaRock(2, 21.5, 25.2), seaRock(3, 41.5, 24.8),
  // seashells, along the high-water line
  plant('shell-1', 'shell-bed', 4.2, 14.6), plant('shell-2', 'shell-bed', 13.4, 14.2), plant('shell-3', 'shell-bed', 16, 17),
  plant('shell-4', 'shell-bed', 26.4, 16.6), plant('shell-5', 'shell-bed', 31.6, 15.8), plant('shell-6', 'shell-bed', 41, 16.4),
  plant('shell-7', 'shell-bed', 33.6, 9.6),
  // ... and out on the flats, reached only while the tide is out
  plant('flat-1', 'shell-bed', 3.6, 20.2), plant('flat-2', 'shell-bed', 14.6, 20.4), plant('flat-3', 'shell-bed', 29.6, 20.2),
  plant('flat-4', 'shell-bed', 42.2, 20.4),
  // salt crusts, where the sea dries on the rocks
  plant('salt-1', 'salt-rock', 28, 12.4), plant('salt-2', 'salt-rock', 41.4, 14.2), plant('salt-3', 'salt-rock', 1.6, 13.6), plant('salt-4', 'salt-rock', 19.6, 15.8),
  // driftwood, washed up higher on the sand
  plant('drift-1', 'driftwood', 7, 9.4), plant('drift-2', 'driftwood', 16, 9.8), plant('drift-3', 'driftwood', 26.4, 10.2), plant('drift-4', 'driftwood', 39.4, 12.8),
];

// Walking off the top of the road leads back to the town's south road (the other half is in town.ts).
beach.exits = [
  { id: 'to-town', x0: 20.5 * TILE, y0: 0, x1: 23.5 * TILE, y1: 38, to: 'town', at: { x: 24 * TILE, y: 27 * TILE - 8 }, dir: 'north' },
];

// The crabs. Like the forest's monsters, one beaten here is back the next morning. They keep to the far ends of the
// sand and the tide pool, well away from where the road comes in (spots and how many are placeholders).
beach.spawns = [
  { id: 'west-1', x: 6 * TILE, y: 12 * TILE, monster: 'shell-crab', returns: true },
  { id: 'cove-1', x: 27 * TILE, y: 15 * TILE, monster: 'shell-crab', returns: true },
  { id: 'pool-1', x: 31.5 * TILE, y: 13.4 * TILE, monster: 'shell-crab', returns: true },
];

/** On the road, just inside the beach. */
beach.start = { x: 22 * TILE, y: 2 * TILE };

export { beach };
