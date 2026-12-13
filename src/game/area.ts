// An area is one map the mage can walk on: its ground, the props standing on it, its exits and its spawn points.
// The town is one (areas/town.ts); the forest and the tower's inside will be others. An Area is fixed data and
// is never saved. What changes on it during play (who is there, prop states) is an AreaState inside the World.
//
// Ground. An area is cols by rows tiles of 32px. Terrain is stored on the tile CORNERS, not on the tiles: a grid
// of (cols+1) by (rows+1) corner points, each one grass, dirt, cobble, water or forest floor. A tile is then
// picked by its four corners (corner tiles, also called Wang tiles), which is what gives the rounded borders.
// The art has one atlas per non-grass terrain, each blending that terrain with grass (assets/tiles/), so a tile
// may touch at most one non-grass terrain: different terrains need a strip of grass between them.
import { alive, type Actor, type Dir, type Feet } from './actors';

export const TILE = 32;

export const TERRAINS = ['grass', 'dirt', 'cobble', 'water', 'forest', 'planks'] as const;
export type Terrain = typeof TERRAINS[number];

/**
 * Something that stands still on an area. (x, y) is where it meets the ground: the middle of its base, in map
 * pixels. The sprite is drawn with its `foot` point there. `solid` is the part of the ground it blocks, centred
 * on x and reaching `up` pixels above y and `down` below. `use` names what interacting with it does.
 */
export interface Prop {
  id: string;
  sprite: string;
  x: number; y: number;
  w: number; h: number;
  foot: { x: number; y: number };
  solid?: { halfW: number; up: number; down: number };
  use?: string;
  /**
   * Other looks, by stage: while a request has put the prop in stage n (requests.ts, propStage), it is drawn with
   * stages[n - 1] instead of `sprite`. An empty path draws nothing, here and in `sprite`.
   */
  stages?: string[];
  /** Makes it a gathering spot: a row id in data/plants.ts. Its sprite then follows the plant (see bag.ts). */
  plant?: string;
}

/** A strip of ground (map pixels, edges included) that moves the mage to a spot in another area. */
export interface Exit {
  id: string;
  x0: number; y0: number; x1: number; y1: number;
  to: string;
  at: { x: number; y: number };
  /** Which way he faces on arriving (unchanged when left out). */
  dir?: Dir;
}

/** A named spot where something appears. `monster` is a row id in data/monsters.ts. */
export interface Spawn { id: string; x: number; y: number; monster?: string }

export interface Area {
  id: string;
  cols: number; rows: number;
  /** Corner points, row by row: an index into TERRAINS. */
  corners: Uint8Array;
  props: Prop[];
  exits: Exit[];
  spawns: Spawn[];
  /** Where the mage stands when a new game starts here. */
  start: { x: number; y: number };
}

/** An all-grass area with nothing on it. */
export function newArea(id: string, cols: number, rows: number): Area {
  return { id, cols, rows, corners: new Uint8Array((cols + 1) * (rows + 1)), props: [], exits: [], spawns: [], start: { x: TILE, y: TILE * 2 } };
}

export const areaW = (a: Area): number => a.cols * TILE;
export const areaH = (a: Area): number => a.rows * TILE;

/** Paint a block of corner points, edges included. */
export function paint(a: Area, t: Terrain, x0: number, y0: number, x1: number, y1: number): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) a.corners[y * (a.cols + 1) + x] = TERRAINS.indexOf(t);
}

/** The terrain at a corner point (grass outside the map). */
export function cornerAt(a: Area, cx: number, cy: number): Terrain {
  if (cx < 0 || cy < 0 || cx > a.cols || cy > a.rows) return 'grass';
  return TERRAINS[a.corners[cy * (a.cols + 1) + cx]];
}

/**
 * What to draw for a tile: null for plain grass, or the terrain atlas and the tile index in it.
 * Index = NW*1 + NE*2 + SW*4 + SE*8, counting the corners that are that terrain (see scripts/tiles.py).
 */
export function tileAt(a: Area, tx: number, ty: number): { terrain: Terrain; index: number } | null {
  const c = [cornerAt(a, tx, ty), cornerAt(a, tx + 1, ty), cornerAt(a, tx, ty + 1), cornerAt(a, tx + 1, ty + 1)];
  const terrain = c.find(t => t !== 'grass');
  if (!terrain) return null;
  let index = 0;
  c.forEach((t, i) => { if (t === terrain) index |= 1 << i; });
  return { terrain, index };
}

/** The terrain under a point in map pixels: the nearest corner point's, which follows the drawn borders closely. */
export const terrainAtPx = (a: Area, x: number, y: number): Terrain => cornerAt(a, Math.round(x / TILE), Math.round(y / TILE));

/** How far from the top edge feet must stay, so a walker's body stays on the map. */
export const HEAD_ROOM = 24;

/** Do two actors' feet overlap if the first stands at (x, y)? */
const feetMeet = (x: number, y: number, feet: Feet, o: Actor): boolean =>
  Math.abs(x - o.x) < feet.halfW + o.feet.halfW && Math.abs(y - o.y) < feet.halfD + o.feet.halfD;

/**
 * Can feet be centred at (x, y)? Blocked by the map edge, water, solid props, and the living actors in
 * `others` (pass the actors of the area; `self` is skipped).
 */
export function canStand(a: Area, x: number, y: number, feet: Feet, others: readonly Actor[] = [], self?: Actor): boolean {
  if (x < feet.halfW || y < HEAD_ROOM || x > areaW(a) - feet.halfW || y > areaH(a) - feet.halfD) return false;
  if (terrainAtPx(a, x, y) === 'water') return false;
  for (const p of a.props) {
    const s = p.solid;
    if (!s) continue;
    if (Math.abs(x - p.x) < s.halfW + feet.halfW && y + feet.halfD > p.y - s.up && y - feet.halfD < p.y + s.down) return false;
  }
  for (const o of others) if (o !== self && alive(o) && feetMeet(x, y, feet, o)) return false;
  return true;
}

/**
 * Move an actor by (dx, dy), one axis at a time, so it slides along walls instead of sticking to them.
 * Returns true if it moved at all.
 */
export function moveActor(a: Area, others: readonly Actor[], actor: Actor, dx: number, dy: number): boolean {
  let moved = false;
  if (dx && canStand(a, actor.x + dx, actor.y, actor.feet, others, actor)) { actor.x += dx; moved = true; }
  if (dy && canStand(a, actor.x, actor.y + dy, actor.feet, others, actor)) { actor.y += dy; moved = true; }
  return moved;
}

/** The solid prop whose blocked ground covers (x, y), if any. */
export function propAt(a: Area, x: number, y: number): Prop | null {
  for (const p of a.props) {
    const s = p.solid;
    if (s && Math.abs(x - p.x) < s.halfW && y > p.y - s.up && y < p.y + s.down) return p;
  }
  return null;
}

/** Is (x, y) off the map? */
export const offMap = (a: Area, x: number, y: number): boolean => x < 0 || y < 0 || x > areaW(a) || y > areaH(a);

/** Does a spell flying through the air stop at (x, y)? Solid props and the map edge stop it; water does not. */
export const blocksShot = (a: Area, x: number, y: number): boolean => offMap(a, x, y) || propAt(a, x, y) !== null;

/** The living actor whose feet are within `pad` pixels of (x, y), if any (`skip` is never returned). */
export function actorAt(actors: readonly Actor[], x: number, y: number, pad: number, skip?: string): Actor | null {
  for (const o of actors) {
    if (o.id === skip || !alive(o)) continue;
    if (Math.abs(x - o.x) < o.feet.halfW + pad && Math.abs(y - o.y) < o.feet.halfD + pad) return o;
  }
  return null;
}

/** The exit whose strip covers (x, y), if any. */
export function exitAt(a: Area, x: number, y: number): Exit | null {
  for (const e of a.exits) if (x >= e.x0 && x <= e.x1 && y >= e.y0 && y <= e.y1) return e;
  return null;
}

/**
 * The spot nearest (x, y) where feet can stand, looking outward in rings 8 pixels apart: (x, y) itself when it is
 * free. Never a spot on an exit, so an arrival is not sent straight back. Falls back to (x, y) if nothing is free.
 */
export function roomNear(a: Area, x: number, y: number, feet: Feet, others: readonly Actor[] = [], self?: Actor): { x: number; y: number } {
  for (let r = 0; r <= 12; r++) for (let i = 0; i < Math.max(1, r * 8); i++) {
    const turn = (i / Math.max(1, r * 8)) * Math.PI * 2;
    const p = { x: x + Math.round(Math.cos(turn) * r * 8), y: y + Math.round(Math.sin(turn) * r * 8) };
    if (canStand(a, p.x, p.y, feet, others, self) && !exitAt(a, p.x, p.y)) return p;
  }
  return { x, y };
}
