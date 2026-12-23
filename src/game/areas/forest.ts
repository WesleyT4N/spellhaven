// The forest: the second area, east of the town along its road. One map as big as the town (decided). Its ground,
// props, gathering spots and spawn points as data (see ../area.ts for the shapes).
//
// The layout, where it joins the town and what grows here are stand-ins: the design leaves them open. The forest
// floor is thick with trees; the grass is clearings, joined by a dirt path. Herbs grow in the clearings and redcaps
// under the trees. The ground steps up from the south: the grove lies lowest, a ledge above it is the shelf the path runs
// along, and the far clearing and the woods in the north-west stand higher still. The pond lies in a hollow of that shelf.
import { blob, cornerAt, newArea, paint, patch, stroke, TILE, type Area, type Prop } from '../area';
import { steepIn } from '../height';
import { ease, sinkWater, terrace } from './shaping';

export const COLS = 40;
export const ROWS = 24;

const forest: Area = newArea('forest', COLS, ROWS);
paint(forest, 'forest', 0, 0, COLS, ROWS);
// clearings, each with a ragged edge
patch(forest, 'grass', 0, 9, 31, 14);    // along the path from the town
patch(forest, 'grass', 5, 6, 15, 17);    // the west glade
patch(forest, 'grass', 15, 1, 28, 6);    // the pond clearing
patch(forest, 'grass', 15, 6, 21, 9);    // up to the pond
patch(forest, 'grass', 10, 14, 15, 20);  // down to the grove
patch(forest, 'grass', 6, 18, 20, 22);   // the south grove
patch(forest, 'grass', 28, 5, 38, 18);   // the far clearing, where the monsters are
stroke(forest, 'dirt', [[0, 11.5], [3, 11.6], [7, 12.4], [12, 11], [18, 12.2], [24, 10.8], [30.5, 11.8]], 2);  // the path in from the town, winding
stroke(forest, 'dirt', [[18.4, 11.8], [19.2, 8.5], [18, 6.5], [19.5, 4.8]], 1.6);                   // a footpath north to the pond
stroke(forest, 'dirt', [[12.4, 11.2], [13.2, 15], [12, 17.5], [12.8, 19.6]], 1.6);                  // a footpath south to the grove
blob(forest, 'water', 24.5, 3.5, 2.1, 1.9);                                                           // the pond

// the shelf the path runs along, over the south grove: the footpath goes down to it, and there is a way at each end
terrace(forest, (x, y) => 16.5 + 2.9 * ease((x - 23) / 4) + 0.26 * Math.sin(x * 1.15) + 0.12 * Math.sin(x * 2.7) - y, 28,
  [{ x: 12.3, y: 16.4, r: 3.4, run: 3.6 }, { x: 0, y: 16.4, r: 4, run: 3.6 }, { x: 24.5, y: 17.6, r: 3.6, run: 3.6 }]);
// the far clearing, where the monsters are: a long slope up from the path, and a ledge along its south
terrace(forest, (x, y) => Math.min(x - 28.4, 18.1 + 0.2 * Math.sin(x * 1.5) - y), 26, [{ x: 28, y: 9, r: 10, run: 3.6 }, { x: 27.5, y: 17.5, r: 4.5, run: 3.6 }]);
// the woods north of the west glade, climbed from the pond's clearing
terrace(forest, (x, y) => Math.min(4.9 + 0.26 * Math.sin(x * 1.2 + 1) + 0.12 * Math.sin(x * 2.6) - y, 16 - x), 30, [{ x: 16, y: 3, r: 5, run: 4.5 }]);
sinkWater(forest, 4.2);

const at = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footY: number, solid?: Prop['solid']): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: w / 2, y: footY }, solid });
const oak = (id: string, tx: number, ty: number): Prop => ({ ...at(id, 'tree', tx, ty, 64, 80, 74, { halfW: 8, up: 8, down: 2 }), tree: 'oak' });
const pine = (id: string, tx: number, ty: number): Prop => ({ ...at(id, 'pine', tx, ty, 64, 96, 90, { halfW: 7, up: 8, down: 2 }), tree: 'pine' });
const bush = (n: number, tx: number, ty: number): Prop => at(`bush-${n}`, 'bush', tx, ty, 32, 32, 27, { halfW: 11, up: 8, down: 1 });
const rock = (n: number, tx: number, ty: number): Prop => at(`rock-${n}`, 'rock', tx, ty, 32, 32, 27, { halfW: 13, up: 10, down: 1 });
/**
 * A patch of brambles across the path in from the town, which Fen asks to have cleared (data/requests.ts). It
 * catches fire and burns away when its fire burns out (stage 1, drawn as nothing); wind fans the flames onto the
 * next patch (states.ts). Walked through, so it never blocks the way. Spots are placeholders.
 */
const brambles = (n: number, tx: number, ty: number): Prop =>
  ({ ...at(`brambles-${n}`, 'brambles', tx, ty, 32, 34, 31), stages: [''], hit: { halfW: 15, up: 16, down: 4 }, catches: { burnsTo: 1 } });
const stump = (n: number, tx: number, ty: number): Prop => at(`stump-${n}`, 'stump', tx, ty, 32, 32, 27, { halfW: 11, up: 9, down: 1 });
/** A gathering spot: walked over, picked with the interact key. Its sprite follows the plant (data/plants.ts). */
const plant = (id: string, row: string, tx: number, ty: number): Prop =>
  ({ id, sprite: '', x: Math.round(tx * TILE), y: Math.round(ty * TILE), w: 32, h: 32, foot: { x: 16, y: 27 }, use: 'gather', plant: row });

/** A number from 0 to 1 that is always the same for the same tile, so the trees stand in the same places every time. */
const hash = (tx: number, ty: number, salt: number): number => {
  let h = (tx * 374761393 + ty * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Trees fill the forest floor: one on about half of the tiles whose four corners are all forest floor, a little
// off-centre. A tree blocks only its trunk, so there is always a way between them. None stands on a ledge.
const trees: Prop[] = [];
for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
  const deep = ([[0, 0], [1, 0], [0, 1], [1, 1]] as const).every(([dx, dy]) => cornerAt(forest, tx + dx, ty + dy) === 'forest');
  if (!deep || hash(tx, ty, 1) > 0.5) continue;
  const x = tx + 0.5 + (hash(tx, ty, 2) - 0.5) * 0.4, y = Math.max(1.2, ty + 0.75 + (hash(tx, ty, 3) - 0.5) * 0.3);
  if (steepIn(forest, x * TILE - 10, y * TILE - 10, x * TILE + 10, y * TILE + 6)) continue;
  trees.push(hash(tx, ty, 4) < 0.55 ? pine(`pine-${tx}-${ty}`, x, y) : oak(`oak-${tx}-${ty}`, x, y));
}

forest.props = [
  ...trees,
  // the way back to town
  at('sign-town', 'sign', 2.5, 10.4, 32, 52, 50, { halfW: 4, up: 4, down: 1 }),
  // the west glade
  oak('glade-oak', 8, 8.5), stump(1, 13.5, 8), bush(1, 6.5, 15.5), rock(1, 14, 16),
  // the rune stone (lessons.ts): grown over with brambles until fire burns them off, then it teaches the Wall shape.
  // Its stages: overgrown, then bare. The place is a stand-in
  { ...at('rune-stone', 'rune-stone-overgrown', 11.6, 9.4, 44, 58, 50, { halfW: 12, up: 7, down: 2 }), stages: ['props/rune-stone.png'], use: 'stone', hit: { halfW: 16, up: 40, down: 14 } },
  // the brambles on the path, about a tile apart so fanned flames jump from each to the next
  brambles(1, 20.3, 11.85), brambles(2, 21.15, 11.25), brambles(3, 22.0, 11.75), brambles(4, 22.85, 11.15),
  plant('herb-1', 'herb-patch', 7, 10), plant('herb-2', 'herb-patch', 9.5, 14.5), plant('herb-3', 'herb-patch', 14, 9.5),
  // the pond clearing
  bush(2, 16.5, 3), rock(2, 27, 3.4), rock(3, 21.3, 7.6), stump(2, 21, 2.4),
  plant('herb-4', 'herb-patch', 21.5, 4.5), plant('herb-5', 'herb-patch', 27.2, 5.2), plant('herb-6', 'herb-patch', 16.5, 6),
  // the south grove
  bush(3, 18.5, 19.5), stump(3, 8, 21), rock(4, 15.5, 21.4), oak('grove-oak', 17, 21),
  plant('herb-7', 'herb-patch', 8.5, 19.4), plant('shroom-1', 'shroom-ring', 18.5, 21.2), plant('shroom-2', 'shroom-ring', 7.2, 21.6),
  // the far clearing
  rock(5, 30, 7), rock(6, 36.5, 16.5), bush(4, 37, 6.5), stump(4, 29.5, 16.5), bush(5, 33, 17.3),
  plant('herb-8', 'herb-patch', 36.5, 8), plant('herb-9', 'herb-patch', 31, 16),
  // fallen branches, for firewood (stream G: the hearth request)
  plant('wood-1', 'deadwood', 10.5, 7.6), plant('wood-2', 'deadwood', 20, 8.2), plant('wood-3', 'deadwood', 11.3, 17), plant('wood-4', 'deadwood', 29.5, 10.2),
  // under the trees
  plant('shroom-3', 'shroom-ring', 4.5, 3.5), plant('shroom-4', 'shroom-ring', 2.5, 19.5), plant('shroom-5', 'shroom-ring', 24.5, 17.5),
  plant('shroom-6', 'shroom-ring', 31.5, 2.5), plant('shroom-7', 'shroom-ring', 25, 21.5), plant('shroom-8', 'shroom-ring', 36, 21.5),
];

// Walking off the west end of the path leads back to the town's east road (the other half is in town.ts).
forest.exits = [
  { id: 'to-town', x0: 0, y0: 10 * TILE, x1: 14, y1: 13 * TILE, to: 'town', at: { x: 47 * TILE - 8, y: 12 * TILE }, dir: 'west' },
];

// placeholder monster spawns. The forest stays wild: each of these is back the morning after it is beaten (which
// appear on which days is not decided).
forest.spawns = [
  { id: 'far-1', x: 33 * TILE, y: 9 * TILE, monster: 'bramble-imp', returns: true },
  { id: 'far-2', x: 35 * TILE, y: 13 * TILE, monster: 'capling', returns: true },
  { id: 'far-3', x: 31.5 * TILE, y: 13.5 * TILE, monster: 'lantern-shade', returns: true },
  { id: 'grove-1', x: 16 * TILE, y: 19.5 * TILE, monster: 'bramble-imp', returns: true },
  // a livelier forest: one more of each in the clearings nearer the town, and a second Shade in the far south
  { id: 'north-1', x: 22 * TILE, y: 6 * TILE, monster: 'bramble-imp', returns: true },
  { id: 'west-1', x: 9 * TILE, y: 6 * TILE, monster: 'capling', returns: true },
  { id: 'grove-2', x: 9 * TILE, y: 20 * TILE, monster: 'capling', returns: true },
  { id: 'far-4', x: 32.5 * TILE, y: 15.5 * TILE, monster: 'lantern-shade', returns: true },
];

/** On the path, just inside the forest. */
forest.start = { x: 1.5 * TILE, y: 11.5 * TILE };

export { forest };
