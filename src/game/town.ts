// The town: its ground and everything standing on it. Plain data and pure functions (no drawing, no DOM), so
// tests and tools can run it in Node.
//
// Ground. The map is COLS by ROWS tiles of 32px. Terrain is stored on the tile CORNERS, not on the tiles: a grid
// of (COLS+1) by (ROWS+1) corner points, each one grass, dirt, cobble, water or forest floor. A tile is then
// picked by its four corners (corner tiles, also called Wang tiles), which is what gives the rounded borders.
// The art has one atlas per non-grass terrain, each blending that terrain with grass (assets/tiles/), so a tile
// may touch at most one non-grass terrain: different terrains need a strip of grass between them.
//
// This layout is a stand-in modelled on the art thread's town mock (docs/town-mock.png).

export const TILE = 32;
export const COLS = 40;
export const ROWS = 24;
export const MAP_W = COLS * TILE;
export const MAP_H = ROWS * TILE;

export const TERRAINS = ['grass', 'dirt', 'cobble', 'water', 'forest'] as const;
export type Terrain = typeof TERRAINS[number];

// corner points, row by row: an index into TERRAINS
const corners = new Uint8Array((COLS + 1) * (ROWS + 1));
/** Paint a block of corner points, edges included. */
function paint(t: Terrain, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) corners[y * (COLS + 1) + x] = TERRAINS.indexOf(t);
}
paint('cobble', 12, 9, 28, 14);   // the square
paint('cobble', 18, 14, 21, 24);  // road south, off the map
paint('cobble', 5, 10, 12, 12);   // lane west to the tower
paint('cobble', 28, 11, 40, 12);  // road east, off the map
paint('dirt', 3, 18, 11, 22);     // Tobin's field
paint('water', 27, 17, 36, 22);   // the pond
paint('forest', 31, 0, 40, 7);    // the edge of the wilds

/** The terrain at a corner point (grass outside the map). */
export function cornerAt(cx: number, cy: number): Terrain {
  if (cx < 0 || cy < 0 || cx > COLS || cy > ROWS) return 'grass';
  return TERRAINS[corners[cy * (COLS + 1) + cx]];
}

/**
 * What to draw for a tile: null for plain grass, or the terrain atlas and the tile index in it.
 * Index = NW*1 + NE*2 + SW*4 + SE*8, counting the corners that are that terrain (see scripts/tiles.py).
 */
export function tileAt(tx: number, ty: number): { terrain: Terrain; index: number } | null {
  const c = [cornerAt(tx, ty), cornerAt(tx + 1, ty), cornerAt(tx, ty + 1), cornerAt(tx + 1, ty + 1)];
  const terrain = c.find(t => t !== 'grass');
  if (!terrain) return null;
  let index = 0;
  c.forEach((t, i) => { if (t === terrain) index |= 1 << i; });
  return { terrain, index };
}

/** The terrain under a point in map pixels: the nearest corner point's, which follows the drawn borders closely. */
export const terrainAtPx = (x: number, y: number): Terrain => cornerAt(Math.round(x / TILE), Math.round(y / TILE));

/**
 * Something standing in the town. (x, y) is where it meets the ground: the middle of its base, in map pixels.
 * The sprite is drawn with its `foot` point there. `solid` is the part of the ground it blocks, centred on x
 * and reaching `up` pixels above y and `down` below.
 */
export interface Thing {
  id: string;
  kind: 'prop' | 'villager' | 'monster';
  sprite: string;
  x: number; y: number;
  w: number; h: number;
  foot: { x: number; y: number };
  solid?: { halfW: number; up: number; down: number };
}

const prop = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, footY: number,
  solid: Thing['solid']): Thing =>
  ({ id, kind: 'prop', sprite: `props/${sprite}.png`, x: tx * TILE, y: ty * TILE, w, h, foot: { x: w / 2, y: footY }, solid });
const tree = (n: number, tx: number, ty: number): Thing => prop(`tree-${n}`, 'tree', tx, ty, 64, 80, 74, { halfW: 8, up: 8, down: 2 });
const hut = (n: number, tx: number, ty: number): Thing => prop(`hut-${n}`, 'hut', tx, ty, 96, 96, 88, { halfW: 36, up: 40, down: 0 });
const person = (kind: 'villager' | 'monster', id: string, tx: number, ty: number): Thing =>
  ({ id, kind, sprite: `${kind}s/${id}.png`, x: tx * TILE, y: ty * TILE, w: 48, h: 48, foot: { x: 24, y: 43 }, solid: { halfW: 9, up: 6, down: 3 } });

export const things: Thing[] = [
  prop('tower', 'tower', 7, 10.1, 96, 160, 148, { halfW: 34, up: 44, down: 0 }),
  hut(1, 16, 9), hut(2, 24, 9), hut(3, 8.5, 17.4),
  prop('well', 'well', 20, 12, 48, 64, 58, { halfW: 17, up: 16, down: 2 }),
  prop('board', 'board', 24.5, 11.4, 48, 48, 44, { halfW: 14, up: 6, down: 2 }),
  tree(1, 2, 3.5), tree(2, 14.5, 3), tree(3, 1.5, 12.5), tree(4, 27, 5), tree(5, 37.5, 16), tree(6, 14, 21),
  tree(7, 34, 3), tree(8, 38.5, 5.5), tree(9, 25, 21.5), tree(10, 10, 6),
  // the starting five
  person('villager', 'maren', 16.5, 10.8), person('villager', 'fen', 25.6, 10.4), person('villager', 'isolde', 27.5, 13.2),
  person('villager', 'wick', 21.5, 15.5), person('villager', 'tobin', 7, 20.5),
  // placeholder monsters, standing still at the forest edge
  person('monster', 'capling', 33, 6), person('monster', 'bramble-imp', 35.5, 6.8), person('monster', 'lantern-shade', 37.5, 9.5),
];

/** Where the mage starts: on the square, west of the well. */
export const START = { x: 13 * TILE, y: 13 * TILE };

/** Half the width and depth of the ground a walker stands on (the mage's feet). */
export const FEET = { halfW: 7, halfD: 4 };

/** Can a walker's feet be centred at (x, y)? Blocked by the map edge, water and anything solid. */
export function canStand(x: number, y: number): boolean {
  if (x < FEET.halfW || y < 24 || x > MAP_W - FEET.halfW || y > MAP_H - FEET.halfD) return false;
  if (terrainAtPx(x, y) === 'water') return false;
  for (const t of things) {
    const s = t.solid;
    if (!s) continue;
    if (Math.abs(x - t.x) < s.halfW + FEET.halfW && y + FEET.halfD > t.y - s.up && y - FEET.halfD < t.y + s.down) return false;
  }
  return true;
}

/** Does a spell flying through the air stop at (x, y)? Solid things and the map edge stop it; water does not. */
export function blocksShot(x: number, y: number): boolean {
  if (x < 0 || y < 0 || x > MAP_W || y > MAP_H) return true;
  for (const t of things) {
    const s = t.solid;
    if (s && Math.abs(x - t.x) < s.halfW && y > t.y - s.up && y < t.y + s.down) return true;
  }
  return false;
}
