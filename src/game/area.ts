// An area is one map the mage can walk on: its ground, the props standing on it, its exits and its spawn points.
// The town is one (areas/town.ts); the forest, the hill, the tower's inside and the beach are others. An Area is fixed data and
// is never saved. What changes on it during play (who is there, prop states) is an AreaState inside the World.
//
// Ground. An area is cols by rows tiles of 32px. Terrain is stored on the tile CORNERS, not on the tiles: a grid
// of (cols+1) by (rows+1) corner points, each one grass, dirt, cobble, water, forest floor, planks, sand, stone or rock. A tile is
// then picked by its four corners (corner tiles, also called Wang tiles), which is what gives the wavy borders.
// Which pictures a tile is drawn with, and the small details scattered over the ground, are worked out in
// ground.ts. Roads and patches are laid with `stroke`, `blob` and `patch` below, which wobble their edges so
// nothing on a map is a ruler-straight box; `paint` fills an exact block.
import { alive, hurtBox, type Actor, type Dir, type Feet } from './actors';
import { steepAt } from './height';
import { must } from '../must';

export const TILE = 32;

/**
 * Every kind of ground. Stone is the bare rock floor of the mountain and the mine; rock is the solid cave rock of
 * the mine's walls, which nothing walks or flies through. New kinds go at the end: a map's corners are indices here.
 */
export const TERRAINS = ['grass', 'dirt', 'cobble', 'water', 'forest', 'planks', 'sand', 'stone', 'rock'] as const;
export type Terrain = typeof TERRAINS[number];

/**
 * Something that stands still on an area. (x, y) is where it meets the ground: the middle of its base, in map
 * pixels. The sprite is drawn with its `foot` point there. `solid` is the part of the ground it blocks, centred
 * on x and reaching `up` pixels above y and `down` below. `use` names what interacting with it does.
 */
/** The four ways a piece of furniture can face. South is toward the camera. */
export type Face = 'n' | 'e' | 's' | 'w';
export const FACES: readonly Face[] = ['s', 'e', 'n', 'w'];

/** How a prop looks and what ground it blocks when it faces one way. */
export interface Facing {
  sprite: string;
  w: number; h: number;
  foot: { x: number; y: number };
  solid?: { halfW: number; up: number; down: number };
}

export interface Prop {
  id: string;
  sprite: string;
  x: number; y: number;
  w: number; h: number;
  foot: { x: number; y: number };
  solid?: { halfW: number; up: number; down: number };
  /**
   * What a spell must reach to land on it, when that is bigger than `solid`: a thin thing a spell is meant for
   * (Wick's lantern) is a small target by its blocked ground alone. A shot's aim assist also bends toward a prop
   * that has one (spells.ts, `aimShot`). Walking never looks at it.
   */
  hit?: { halfW: number; up: number; down: number };
  use?: string;
  /** Furniture the player can move about its room (furniture.ts). Only pieces in the tower's home and workshop are. */
  movable?: boolean;
  /** Which way it faces, for furniture that can be turned. Left out, it faces south, toward the camera. */
  face?: Face;
  /**
   * Its other facings, for furniture that can be turned: the sprite, its size, base point and blocked ground when it
   * faces that way. The prop's own fields are its south view. Read through `faced` and `faces`.
   */
  faces?: Partial<Record<Face, Facing>>;
  /**
   * Other looks, by stage: while a request has put the prop in stage n (requests.ts, propStage), it is drawn with
   * stages[n - 1] instead of `sprite`. An empty path draws nothing, here and in `sprite`.
   */
  stages?: string[];
  /** A building going up (features/growing/): how many courses of its walls stand, which is the shape of its model file it is drawn with. */
  course?: number;
  /** Makes it a tree a wind spell can cut down where trees can be cut: a row id of the tree table (features/timber/). */
  tree?: string;
  /** A tower upgrade's id (data/upgrades.ts): the prop is part of the tower's look and is drawn only once that upgrade is built. A solid one is not on its area at all until then (here.ts). */
  upgrade?: string;
  /** The floor of the tower these stairs lead to, by area id: until that is open (floors.ts) they are not on their area at all (here.ts). */
  floor?: string;
  /** The floor of the tower that takes this away, by area id: once that is open (floors.ts) the prop is no longer on its area (here.ts). The home's alchemy bench goes up to the workshop. */
  until?: string;
  /** The floor is open under it (a stairwell): this far to each side of its base point and this far up the map from it, the stage draws no ground, and its model shows what is below. */
  opening?: { halfW: number; up: number };
  /** Makes it a gathering spot: a row id in data/plants.ts. Its sprite then follows the plant (see bag.ts). */
  plant?: string;
  /** Rain waters or fills it, as a water spell does (weather.ts): Tobin's plots and his trough. */
  drinks?: true;
  /**
   * It catches fire, and so holds lasting states (states.ts, `landPropElement`): fire sets it Burning, water leaves
   * it Wet or puts it out, earth smothers it, and wind dries it or fans its flames onto the next one. `fed`: the
   * fire never burns out by itself (hay), only when something puts it out. `burnsTo`: once its fire burns out, the
   * prop is put in this stage and is gone for spells (brambles burned away).
   */
  catches?: { fed?: boolean; burnsTo?: number };
}

/** A strip of ground (map pixels, edges included) that moves the mage to a spot in another area. */
/** The stairs an exit leads up or down: he walks them before the screen closes on him (crossing.ts). */
export interface Stairs {
  /** The middle of the first stair he sets foot on. */
  x: number; y: number;
  /** How many there are, and from each to the next how far it is across the map (below 0 is north) and how far up (below 0 is down). */
  steps: number; run: number; rise: number;
}

export interface Exit {
  id: string;
  x0: number; y0: number; x1: number; y1: number;
  to: string;
  at: { x: number; y: number };
  /** Which way he faces on arriving (unchanged when left out). */
  dir?: Dir;
  /** The floor of the tower it leads to, by area id: until that is open (floors.ts) it is not on its area at all (here.ts). */
  floor?: string;
  stairs?: Stairs;
}

/** A named spot where something appears. `monster` is a row id in data/monsters.ts; with `returns`, one beaten here is back the next morning. */
export interface Spawn { id: string; x: number; y: number; monster?: string; returns?: boolean }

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
  /**
   * An area with a tide (the beach): how high each corner point stands above the sea at low water, in tiles, as
   * areas/sea.ts builds it. The tide (areas/sea.ts, tide.ts) covers the sand lower than its level that the sea can reach.
   */
  sea?: Float32Array;
  /** How high the ground stands, in map pixels, on a grid finer than the tiles (height.ts). An area without it is flat. */
  heights?: Float32Array;
  /** The mage's defenses can be set down here (defense/placing.ts): the town, and the mine. */
  wards?: true;
  /** Its rock is a cliff that stands up as a model (the mountain), not the mine's walls painted into the ground: the ground under it is plain stone. */
  rockStands?: true;
  /** Something tall stands along its top edge (the mountain): near it, the camera looks this many pixels further up, past the edge of the map. */
  skyline?: number;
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
  return must(TERRAINS[a.corners[cy * (a.cols + 1) + cx] ?? -1], `the corner (${cx}, ${cy}) of ${a.id}`);
}

/**
 * A number from 0 to 1 that is always the same for the same spot and salt. Maps use it where they want something
 * to look irregular but be the same in every game (ragged edges, which plain tile, where a pine stands).
 */
export function spotHash(x: number, y: number, salt: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(salt, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const setCorner = (a: Area, t: Terrain, x: number, y: number): void => {
  if (x >= 0 && y >= 0 && x <= a.cols && y <= a.rows) a.corners[y * (a.cols + 1) + x] = TERRAINS.indexOf(t);
};

/** How far the point (px, py) is from the line from (ax, ay) to (bx, by). */
function fromSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}

/**
 * Lay a road or path: every corner point within about half of `width` of the line through `points` (in tiles,
 * fractions allowed). The reach wobbles from point to point, so the sides are uneven, but it never falls below
 * what keeps the road in one piece. About 1.6 gives a footpath a tile wide, 2.6 a road two tiles wide.
 */
export function stroke(a: Area, t: Terrain, points: ReadonlyArray<readonly [number, number]>, width: number): void {
  const salt = TERRAINS.indexOf(t) + 11;
  for (let y = 0; y <= a.rows; y++) for (let x = 0; x <= a.cols; x++) {
    let d = Infinity;
    for (let i = 0; i + 1 < points.length; i++) {
      const [x0, y0] = must(points[i], 'a stroke point'), [x1, y1] = must(points[i + 1], 'a stroke point');
      d = Math.min(d, fromSegment(x, y, x0, y0, x1, y1));
    }
    if (d <= Math.max(0.71, width / 2 + (spotHash(x, y, salt) - 0.5) * 0.7)) setCorner(a, t, x, y);
  }
}

/** Lay a rounded patch: an ellipse around (cx, cy) with radii rx and ry, in tiles, with an uneven rim. */
export function blob(a: Area, t: Terrain, cx: number, cy: number, rx: number, ry: number): void {
  const salt = TERRAINS.indexOf(t) + 23;
  for (let y = 0; y <= a.rows; y++) for (let x = 0; x <= a.cols; x++) {
    if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 + (spotHash(x, y, salt) - 0.5) * 0.4) setCorner(a, t, x, y);
  }
}

/**
 * Lay a block of corner points like `paint`, then let it spill unevenly one point past its edges, so its outline
 * is ragged. It never covers less than the block, so what a map counts on being there still is.
 */
export function patch(a: Area, t: Terrain, x0: number, y0: number, x1: number, y1: number): void {
  const salt = TERRAINS.indexOf(t) + 37;
  for (let y = y0 - 1; y <= y1 + 1; y++) for (let x = x0 - 1; x <= x1 + 1; x++) {
    const inside = x >= x0 && x <= x1 && y >= y0 && y <= y1;
    const corner = (x < x0 || x > x1) && (y < y0 || y > y1);
    // the spill comes in runs of two points along an edge, so it reads as bumps and not as a sawtooth
    if (inside || (!corner && spotHash(x >> 1, y >> 1, salt) < 0.5)) setCorner(a, t, x, y);
  }
}

/** The terrain under a point in map pixels: the nearest corner point's, which follows the drawn borders closely. */
export const terrainAtPx = (a: Area, x: number, y: number): Terrain => cornerAt(a, Math.round(x / TILE), Math.round(y / TILE));

/** How far from the top edge feet must stay, so a walker's body stays on the map. */
export const HEAD_ROOM = 24;

/**
 * The room the mage and a villager keep between them, on top of their feet: their drawn bodies are much bigger than
 * their feet, and without it he could walk up close enough to stand in them.
 */
export const PERSONAL_SPACE: Feet = { halfW: 10, halfD: 8 };

export const spaceBetween = (self: Actor | undefined, o: Actor): number =>
  (self?.kind === 'mage' && o.kind === 'villager') || (self?.kind === 'villager' && o.kind === 'mage') ? 1 : 0;

/** Do two actors' feet overlap if the first stands at (x, y)? `space` 1 adds PERSONAL_SPACE. */
export const feetMeet = (x: number, y: number, feet: Feet, o: Actor, space = 0): boolean => o.feet.round
  ? Math.hypot(Math.max(0, Math.abs(x - o.x) - feet.halfW), Math.max(0, Math.abs(y - o.y) - feet.halfD)) < o.feet.halfW
  : Math.abs(x - o.x) < feet.halfW + o.feet.halfW + space * PERSONAL_SPACE.halfW &&
  Math.abs(y - o.y) < feet.halfD + o.feet.halfD + space * PERSONAL_SPACE.halfD;

/** The width of a column in columnsOf. */
const COLUMN = 64;
const NONE: readonly Prop[] = [];
/** A prop list sorted into COLUMN-wide strips of the map, and the list's length when it was. */
type Columns = WeakMap<readonly Prop[], { length: number; columns: Prop[][] }>;
const solidOf: Columns = new WeakMap(), hitOf: Columns = new WeakMap();
/**
 * The props of a list by the COLUMN-wide strips of the map that the box `boxOf` gives each reaches into (a prop with
 * none is left out), in the list's own order, so a question about a point looks only at the props near it and not at
 * every prop of the area (the forest has over a hundred). Kept per list, in `kept`: areas are fixed data, and a list
 * that grows (a test adding a prop) is sorted again.
 */
function columnsOf(kept: Columns, props: readonly Prop[], boxOf: (p: Prop) => Prop['solid']): ReadonlyArray<readonly Prop[] | undefined> {
  const had = kept.get(props);
  if (had && had.length === props.length) return had.columns;
  const columns: Prop[][] = [];
  for (const p of props) {
    const box = boxOf(p);
    if (!box) continue;
    const last = Math.floor((p.x + box.halfW) / COLUMN);
    for (let c = Math.max(0, Math.floor((p.x - box.halfW) / COLUMN)); c <= last; c++) (columns[c] ??= []).push(p);
  }
  kept.set(props, { length: props.length, columns });
  return columns;
}
const solidBox = (p: Prop): Prop['solid'] => p.solid;
/** The ground a spell must reach to land on a prop: its `hit` box when it has one, else its `solid` box, else nothing. */
export const hitBox = (p: Prop): Prop['solid'] => p.hit ?? p.solid;

/** Ground feet can stand on. */
const walkable = (ground: Terrain): boolean => ground !== 'water' && ground !== 'rock';

/**
 * Can feet be centred at (x, y)? Blocked by the map edge, water, the mine's rock, the face of a ledge, solid props, and the living actors in
 * `others` (pass the actors of the area; `self` is skipped).
 */
export function canStand(a: Area, x: number, y: number, feet: Feet, others: readonly Actor[] = [], self?: Actor): boolean {
  if (x < feet.halfW || y < HEAD_ROOM || x > areaW(a) - feet.halfW || y > areaH(a) - feet.halfD) return false;
  const ground = terrainAtPx(a, x, y);
  if (!walkable(ground) || steepAt(a, x, y)) return false;
  const columns = columnsOf(solidOf, a.props, solidBox), last = Math.floor((x + feet.halfW) / COLUMN);
  for (let c = Math.floor((x - feet.halfW) / COLUMN); c <= last; c++) {
    for (const p of columns[c] ?? NONE) {
      const s = p.solid;
      if (!s) continue;
      if (Math.abs(x - p.x) < s.halfW + feet.halfW && y + feet.halfD > p.y - s.up && y - feet.halfD < p.y + s.down) return false;
    }
  }
  for (const o of others) {
    if (o === self || !alive(o)) continue;
    // a shield (something round) keeps out only the other side: its own walk, build and call up walls through it
    if (o.feet.round && (!self || self.team === o.team)) continue;
    const space = spaceBetween(self, o);
    if (!feetMeet(x, y, feet, o, space)) continue;
    // already too close (someone walked up, or a scene put them there): a step that does not come closer is let through
    if (self && space && feetMeet(self.x, self.y, feet, o, space) && Math.hypot(x - o.x, y - o.y) >= Math.hypot(self.x - o.x, self.y - o.y)) continue;
    return false;
  }
  return true;
}

/**
 * Where feet can be centred on the whole map, a byte a pixel (1 where they can), row by row and `areaW(a) + 1` wide:
 * canStand's answer at every whole pixel, with no actors, for a rule that looks at all of them. Each prop's box is
 * marked once, where asking pixel by pixel would look at every prop again for each.
 */
export function standable(a: Area, feet: Feet): Uint8Array {
  const w = areaW(a) + 1, h = areaH(a) + 1, free = new Uint8Array(w * h);
  const x0 = Math.ceil(feet.halfW), x1 = Math.floor(areaW(a) - feet.halfW), y1 = Math.floor(areaH(a) - feet.halfD);
  for (let y = HEAD_ROOM; y <= y1; y++) for (let cx = 0; cx <= a.cols; cx++) {
    const ground = cornerAt(a, cx, Math.round(y / TILE));
    // the pixels nearest this corner point, as terrainAtPx rounds
    if (walkable(ground)) free.fill(1, y * w + Math.max(x0, (cx - 0.5) * TILE), y * w + Math.max(x0, Math.min(x1 + 1, (cx + 0.5) * TILE)));
  }
  if (a.heights) for (let y = HEAD_ROOM; y <= y1; y++) for (let x = x0; x <= x1; x++) if (free[y * w + x] && steepAt(a, x, y)) free[y * w + x] = 0;
  for (const p of a.props) {
    const s = p.solid;
    if (!s) continue;
    const r = s.halfW + feet.halfW, from = Math.max(0, Math.floor(p.x - r) + 1), to = Math.min(w, Math.ceil(p.x + r));
    const bottom = Math.min(h, Math.ceil(p.y + s.down + feet.halfD));
    for (let y = Math.max(0, Math.floor(p.y - s.up - feet.halfD) + 1); y < bottom; y++) if (to > from) free.fill(0, y * w + from, y * w + to);
  }
  return free;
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

/** The prop a shot at (x, y) lands on, if any: the first whose hit box (see `hitBox`) covers the point. */
export function shotPropAt(a: Area, x: number, y: number): Prop | null {
  for (const p of columnsOf(hitOf, a.props, hitBox)[Math.max(0, Math.floor(x / COLUMN))] ?? NONE) {
    const s = hitBox(p);
    if (s && Math.abs(x - p.x) < s.halfW && y > p.y - s.up && y < p.y + s.down) return p;
  }
  return null;
}

/** Is (x, y) off the map? */
export const offMap = (a: Area, x: number, y: number): boolean => x < 0 || y < 0 || x > areaW(a) || y > areaH(a);

/** Does a spell flying through the air stop at (x, y)? A prop's hit box, the mine's solid rock and the map edge stop it; water does not. */
export const blocksShot = (a: Area, x: number, y: number): boolean => offMap(a, x, y) || terrainAtPx(a, x, y) === 'rock' || shotPropAt(a, x, y) !== null;

/** The living actor whose hurt box (a monster's body, anyone else's feet) is within `pad` pixels of (x, y), if any (`skip` is never returned). */
export function actorAt(actors: readonly Actor[], x: number, y: number, pad: number, skip?: string): Actor | null {
  for (const o of actors) {
    if (o.id === skip || !alive(o)) continue;
    const b = hurtBox(o);
    if (Math.abs(x - o.x) < b.halfW + pad && Math.abs(y - o.y) < b.halfD + pad) return o;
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

/** The ways a prop can face: south and every facing it has art for, clockwise from south. A prop that cannot be turned gives only south. */
export const faces = (p: Prop): Face[] => FACES.filter(f => f === 's' || p.faces?.[f] !== undefined);

/**
 * The prop turned to face `face`: a copy with that facing's sprite, size, base point and blocked ground, standing on
 * the same spot. A facing it has no art for gives the prop back unchanged, and so does the facing it already has.
 * The south view is kept in `faces.s` of the copy, so a turned prop can be turned back.
 */
export function faced(p: Prop, face: Face): Prop {
  const now = p.face ?? 's';
  if (face === now) return p;
  const south: Facing = p.faces?.s ?? { sprite: p.sprite, w: p.w, h: p.h, foot: p.foot, solid: p.solid };
  const to = face === 's' ? south : p.faces?.[face];
  if (!to) return p;
  return { ...p, sprite: to.sprite, w: to.w, h: to.h, foot: to.foot, solid: to.solid, face, faces: { ...p.faces, s: south } };
}
