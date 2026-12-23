// The tower's hill: the mage's home ground, west of the town along its lane. A clearing ringed by woods with the
// tower in the middle, a path up to its door and a small pond. Its ground and props as data (see ../area.ts for
// the shapes). Nothing spawns here. The layout is a stand-in. The tower stands on high ground that falls to the garden and the
// pond in a ledge, which the path climbs by a slope, and the woods rise behind it (see ./shaping.ts).
import { blob, cornerAt, newArea, patch, stroke, TILE, type Area, type Prop } from '../area';
import { ease, level, shape, sinkWater, swell, terrace } from './shaping';

export const COLS = 32;
export const ROWS = 22;

const hill: Area = newArea('hill', COLS, ROWS);
patch(hill, 'forest', 0, 0, COLS, 3);     // woods along the north, with a ragged edge
patch(hill, 'forest', 0, 0, 4, ROWS);     // ... the west
patch(hill, 'forest', 0, 19, 15, ROWS);   // ... and the south-west
patch(hill, 'forest', 27, 0, COLS, 9);    // ... and the north-east corner
// a worn dirt path winds in from the town and up to the tower, where it widens into a cobbled apron at the door
stroke(hill, 'dirt', [[COLS, 16], [28, 16.3], [24.5, 15.6], [21.5, 16.2], [19.6, 15], [19, 13.2], [17, 12.4]], 2);
blob(hill, 'cobble', 16.4, 12.1, 3.6, 1.3);
blob(hill, 'water', 8.6, 15.5, 2.1, 2);   // the pond

/** How high the tower's own ground stands, in map pixels. */
const HIGH = 44;
// the high ground: a ledge along its front, and long slopes down its west and east sides and where the path comes up
terrace(hill, (x, y) => Math.min(14 + 0.28 * Math.sin(x * 1.25) + 0.12 * Math.sin(x * 2.9) - y, x - 8, 25 - x), HIGH,
  [{ x: 22.6, y: 14.6, r: 5.8, run: 3.4 }, { x: 8, y: 7, r: 9, run: 4.5 }, { x: 25, y: 7, r: 9, run: 4.5 }]);
// a second, lower ledge east of the tower, climbed from the west, and the woods behind it rise on
terrace(hill, (x, y) => 6.6 + 0.3 * Math.sin(x * 1.1 + 2) + 0.14 * Math.sin(x * 2.7) - y, 32, [{ x: 6, y: 6.6, r: 18, run: 5 }, { x: 31, y: 6.6, r: 5, run: 5 }]);
shape(hill, (_x, y, h) => h + 24 * ease((6 - y) / 7));
swell(hill, 3, 22.5, 8, 6, 26);                         // a low rise in the south-west woods
swell(hill, 27, 22.5, 7, 5, 20);                        // ... and one in the south-east corner
level(hill, 16, 11, 3, 2, HIGH);                        // the tower and its apron stand level
sinkWater(hill);

const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footX: number, footY: number,
  solid?: Prop['solid'], use?: string): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: footX, y: footY }, solid, use });
const oak = (n: number, tx: number, ty: number): Prop => ({ ...prop(`tree-${n}`, 'tree', tx, ty, 64, 80, 32, 74, { halfW: 8, up: 8, down: 2 }), tree: 'oak' });
const pine = (id: string, tx: number, ty: number): Prop => ({ ...prop(id, 'pine', tx, ty, 64, 96, 32, 90, { halfW: 7, up: 8, down: 2 }), tree: 'pine' });
const lamp = (n: number, tx: number, ty: number): Prop => prop(`lamp-${n}`, 'lamp', tx, ty, 16, 75, 8, 73, { halfW: 4, up: 4, down: 1 });
const fence = (n: number, tx: number, ty: number): Prop => prop(`fence-${n}`, 'fence', tx, ty, 60, 27, 30, 25, { halfW: 30, up: 4, down: 1 });
const flowers = (n: number, tx: number, ty: number): Prop => prop(`flowers-${n}`, 'flowers', tx, ty, 24, 25, 12, 23);
const bush = (n: number, tx: number, ty: number): Prop => prop(`bush-${n}`, 'bush', tx, ty, 32, 32, 16, 27, { halfW: 11, up: 8, down: 1 });
const rock = (n: number, tx: number, ty: number): Prop => prop(`rock-${n}`, 'rock', tx, ty, 32, 32, 16, 27, { halfW: 13, up: 10, down: 1 });
const stump = (n: number, tx: number, ty: number): Prop => prop(`stump-${n}`, 'stump', tx, ty, 32, 32, 16, 27, { halfW: 11, up: 9, down: 1 });

/** A building's sign: the same post and hanging board everywhere, with the building's icon (scripts/signs.py). */
const signOf = (kind: string, tx: number, ty: number): Prop => prop(`sign-${kind}`, `sign-${kind}`, tx, ty, 42, 66, 6, 64, { halfW: 3, up: 3, down: 1 });

/** The tower: five tiles wide and nine tall. It blocks the ground under its walls; the door is in the middle. */
const tower = prop('tower', 'tower', 16, 11.1, 172, 346, 85, 334, { halfW: 60, up: 54, down: 0 }, 'tower-door');

/**
 * A piece an upgrade adds to the tower's outside: its top left corner is at (sx, sy) of the tower's own sprite. Its
 * ground line is just under the tower's, so it is drawn over the tower and under anyone at the door. Never solid:
 * all of them are on the tower or on ground the tower already blocks.
 */
const onTower = (upgrade: string, sprite: string, sx: number, sy: number, w: number, h: number): Prop =>
  ({ id: `up-${upgrade}`, sprite: `props/upgrade-${sprite}.png`, x: tower.x, y: tower.y + 1, w, h, foot: { x: tower.foot.x - sx, y: tower.foot.y + 1 - sy }, upgrade });

/** Where to stand at the tower's door, in map pixels. */
export const TOWER_DOOR = { x: tower.x, y: tower.y + 10 };

/** A number from 0 to 1 that is always the same for the same tile, so the pines stand in the same places every time. */
const hash = (tx: number, ty: number, salt: number): number => {
  let h = (tx * 374761393 + ty * 668265263 + salt * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// Pines fill the woods: one on about half of the tiles whose four corners are all forest floor, as in the forest.
const pines: Prop[] = [];
for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
  const deep = ([[0, 0], [1, 0], [0, 1], [1, 1]] as const).every(([dx, dy]) => cornerAt(hill, tx + dx, ty + dy) === 'forest');
  if (!deep || hash(tx, ty, 5) > 0.5) continue;
  pines.push(pine(`pine-${tx}-${ty}`, tx + 0.5 + (hash(tx, ty, 6) - 0.5) * 0.4, Math.max(1.2, ty + 0.75 + (hash(tx, ty, 7) - 0.5) * 0.3)));
}

hill.props = [
  ...pines,
  tower, signOf('tower', 18, 11.7),
  // what the tower's upgrades add to its outside (data/upgrades.ts), each drawn only once it is built: a crystal on
  // the spire, a smoking chimney on the roof, runes on the door's arch, a drying rack and a copper barrel at its foot
  onTower('crystal', 'crystal-top', 80, -3, 10, 17), onTower('pot', 'chimney', 96, 42, 25, 45), onTower('door', 'door-runes', 65, 270, 42, 46),
  onTower('rack', 'rack', 4, 290, 42, 42), onTower('still', 'barrel', 130, 292, 22, 40),
  // ... and the weather vane on the battlements, over the top floor where the stormglass stands (towerTop.ts)
  onTower('stormglass', 'vane', 16, 62, 24, 54),
  lamp(1, 13.4, 12.8), lamp(2, 20.5, 14.6),
  flowers(1, 13.6, 11.2), flowers(2, 18.5, 11), flowers(3, 12.2, 13), flowers(4, 23.6, 12.6), flowers(5, 6.4, 13.6), flowers(6, 11, 16.4),
  bush(1, 12.4, 10.2), bush(2, 19.8, 10), rock(1, 6.2, 17.6), rock(2, 23.5, 5.5), stump(1, 24.5, 19.6), stump(2, 6.5, 8),
  oak(1, 8.5, 6.5), oak(2, 23, 8.4), oak(3, 11.5, 18.6), oak(4, 28.5, 12.5), oak(5, 21, 20.6), oak(6, 5.6, 11),
  fence(1, 22.4, 14.6), fence(2, 24.3, 14.6), fence(3, 26.2, 14.6),
  prop('sign-town', 'sign', 29.5, 14.6, 32, 52, 14, 50, { halfW: 4, up: 4, down: 1 }),
];

// Walking off the east end of the path leads back to the town's west lane (the other half is in town.ts).
hill.exits = [
  // the tower's door: walking up to it leads inside (the other half is in tower.ts)
  { id: 'to-tower', x0: tower.x - 9, y0: tower.y, x1: tower.x + 9, y1: tower.y + 8, to: 'tower', at: { x: 144, y: 232 }, dir: 'north' },
  { id: 'to-town', x0: COLS * TILE - 14, y0: 15 * TILE, x1: COLS * TILE, y1: 17 * TILE, to: 'town', at: { x: 1.5 * TILE, y: 9 * TILE }, dir: 'east' },
];

/** On the path, below the tower. */
hill.start = { x: 19 * TILE, y: 14 * TILE };

export { hill };
