// Moving the furniture of the mage's room. An Area is fixed data, so where a piece stands once the player has
// moved it is kept in the World (`world.tower.layout`, by prop id) and laid over the room's props by `areaIn`:
// everything that asks the World for an area (walking, reach, spells, drawing, shadows) then sees the piece where
// it stands now. Only props marked `movable` in areas/tower.ts can be moved.
//
// A piece is moved by an `Act` like everything else a screen asks for (`move`), and `canPlace` is the one rule
// that says where it may stand: on the floor, on no other piece and not on the mage, and never where it would
// shut him off from the door, the bed or the bench. The grid and the reasons are Claude's picks.
import type { Feet } from './actors';
import { areaH, areaW, canStand, exitAt, type Area, type Prop } from './area';
import { areaOf } from './areas';
import { ROOM, tower } from './areas/tower';
import type { GameEvent, RefuseReason } from './events';
import type { World } from './world';

/** Which way a piece faces. Every piece is drawn facing south until it is turned. */
export type Face = 's' | 'w' | 'n' | 'e';
/** The order a piece turns in. */
export const FACES: readonly Face[] = ['s', 'w', 'n', 'e'];

/** Where a moved piece stands: its base point in map pixels, and its facing once it has been turned. */
export interface Spot { x: number; y: number; face?: Face }
/** Every moved piece by prop id. It is replaced, never changed in place, on each move (see `areaIn`). */
export type Layout = Record<string, Spot>;

/** The area whose furniture can be moved. */
export const FURNISHED = tower.id;
/** Pieces are set down on a grid this many pixels apart: half a tile. */
export const GRID = 16;
/** How near the bed or the bench the mage must be able to get for it to count as within reach: what the interact key reaches when he faces it. */
const NEAR = 20;

type Box = NonNullable<Prop['solid']>;

// Until the room's four-way sprites land (the cozier tower change adds `faced` and `faces` to area.ts) a piece has
// its one south-facing look, so it cannot be turned.
/** The facings a piece has art for. */
export const faces = (_p: Prop): readonly Face[] => ['s'];
/** A piece as it is when it faces `face`: its sprite, size, foot and blocked ground. */
export const faced = (p: Prop, _face: Face): Prop => p;

/** The ground a piece takes: what it blocks, or for something lying flat (a rug) the whole of its picture. */
export const groundOf = (p: Prop): Box => p.solid ?? { halfW: p.w / 2, up: p.foot.y, down: p.h - p.foot.y };

const isSpot = (v: unknown): v is Spot => typeof v === 'object' && v !== null && Number.isFinite((v as Spot).x) && Number.isFinite((v as Spot).y);

const laid = new WeakMap<Layout, Area>();
const withSpot = (p: Prop, s: Spot): Prop => faced({ ...p, x: s.x, y: s.y }, s.face ?? 's');

/**
 * An area as it is in this World: the fixed area, with the furniture where the player has put it. Kept per layout,
 * which is why a move replaces `world.tower.layout` rather than writing into it.
 */
export function areaIn(world: World, id: string): Area {
  const base = areaOf(id), layout = world.tower.layout;
  if (id !== FURNISHED || !layout) return base;
  let area = laid.get(layout);
  if (!area) {
    const moved = base.props.some(p => p.movable && isSpot(layout[p.id]));
    area = moved ? { ...base, props: base.props.map(p => (p.movable && isSpot(layout[p.id]) ? withSpot(p, layout[p.id]) : p)) } : base;
    laid.set(layout, area);
  }
  return area;
}

/** The pieces of the room that can be moved, where they stand now. */
export const furniture = (world: World): Prop[] => areaIn(world, FURNISHED).props.filter(p => p.movable);

const snap = (v: number): number => Math.round(v / GRID) * GRID;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** The spot on the grid nearest (x, y) where the piece is still wholly on the floor: pushed at a wall, it stops against it. */
export function settle(world: World, id: string, x: number, y: number, face?: Face): Spot {
  const base = areaOf(FURNISHED).props.find(p => p.id === id);
  const turned = face ?? world.tower.layout[id]?.face ?? 's';
  if (!base) return { x, y, face: turned };
  const g = groundOf(withSpot(base, { x, y, face: turned }));
  return { x: clamp(snap(x), ROOM.x0 + g.halfW, ROOM.x1 - g.halfW), y: clamp(snap(y), ROOM.y0 + g.up, ROOM.y1 - g.down), face: turned };
}

const overlap = (a: Prop, ga: Box, b: Prop, gb: Box): boolean =>
  Math.abs(a.x - b.x) < ga.halfW + gb.halfW && a.y + ga.down > b.y - gb.up && a.y - ga.up < b.y + gb.down;

/**
 * Can the mage, from where he stands, walk to the door, to within reach of the bed and the bench, and to every other
 * free bit of floor? Worked out pixel by pixel, so the answer does not depend on where exactly he stands.
 */
function wayOpen(area: Area, from: { x: number; y: number }, feet: Feet): boolean {
  const W = areaW(area) + 1, H = areaH(area) + 1;
  // 1 where feet can be centred, 2 once he is known to get there
  const free = new Uint8Array(W * H);
  let open = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (canStand(area, x, y, feet)) { free[y * W + x] = 1; open++; }
  // he stands between pixels: start from a corner of his pixel that is free
  const fx = Math.floor(from.x), fy = Math.floor(from.y);
  const start = [[fx, fy], [fx + 1, fy], [fx, fy + 1], [fx + 1, fy + 1]].find(([x, y]) => x >= 0 && y >= 0 && x < W && y < H && free[y * W + x]);
  if (!start) return false;
  const need = area.props.filter(p => p.use === 'bed' || p.use === 'bench'), found = new Set<Prop>();
  const queue = [start[1] * W + start[0]];
  free[queue[0]] = 2;
  let out = area.exits.length === 0, reached = 1;
  while (queue.length) {
    const at = queue.pop()!, x = at % W, y = (at - x) / W;
    if (!out && exitAt(area, x, y)) out = true;
    for (const p of need) {
      if (found.has(p)) continue;
      const s = groundOf(p), dx = Math.max(p.x - s.halfW - x, 0, x - (p.x + s.halfW)), dy = Math.max(p.y - s.up - y, 0, y - (p.y + s.down));
      if (Math.hypot(dx, dy) <= NEAR) found.add(p);
    }
    for (const next of [at + 1, at - 1, at + W, at - W]) {
      if (next < 0 || next >= free.length || free[next] !== 1 || (next === at + 1 && x === W - 1) || (next === at - 1 && x === 0)) continue;
      free[next] = 2; reached++;
      queue.push(next);
    }
  }
  // no corner of the floor is walled off either: he wakes on the free ground nearest the middle of the room, wherever that is
  return out && found.size === need.length && reached === open;
}

/**
 * Why the piece cannot stand at this spot, or null if it can: `unknown` for something that is not furniture, `spot`
 * off the floor, on another piece or on the mage, `way` where it would shut him off from the door, the bed or the
 * bench. Something lying flat (the rug) blocks nothing, so it only has to stay on the floor and clear of what is
 * built into the room.
 */
export function placeRefusal(world: World, id: string, spot: Spot): RefuseReason | null {
  const base = areaOf(FURNISHED).props.find(p => p.id === id);
  if (!base?.movable) return 'unknown';
  const now = areaIn(world, FURNISHED);
  const piece = withSpot(base, spot), g = groundOf(piece);
  if (piece.x - g.halfW < ROOM.x0 || piece.x + g.halfW > ROOM.x1 || piece.y - g.up < ROOM.y0 || piece.y + g.down > ROOM.y1) return 'spot';
  for (const p of now.props) {
    if (p.id === id || !p.solid || (!piece.solid && p.movable)) continue;
    if (overlap(piece, g, p, p.solid)) return 'spot';
  }
  if (!piece.solid) return null;
  const m = world.mage, here = m.area === FURNISHED;
  if (here && Math.abs(m.x - piece.x) < g.halfW + m.feet.halfW && m.y + m.feet.halfD > piece.y - g.up && m.y - m.feet.halfD < piece.y + g.down) return 'spot';
  const after: Area = { ...now, props: now.props.map(p => (p.id === id ? piece : p)) };
  return wayOpen(after, here ? m : now.start, m.feet) ? null : 'way';
}

/**
 * What is wrong with the room as it is laid out, or null if nothing is: a piece off the floor or on another, the
 * mage inside one, or the door, the bed or the bench shut off. A move never leaves the room so; a save from a build
 * whose room was different can, and is then given the room as it first was (save.ts).
 */
export function roomFault(world: World): string | null {
  const area = areaIn(world, FURNISHED), m = world.mage, here = m.area === FURNISHED;
  for (const p of area.props) {
    if (!p.movable) continue;
    const g = groundOf(p);
    if (p.x - g.halfW < ROOM.x0 || p.x + g.halfW > ROOM.x1 || p.y - g.up < ROOM.y0 || p.y + g.down > ROOM.y1) return `${p.id} is off the floor`;
    for (const q of area.props) if (q.id !== p.id && q.solid && (p.solid || !q.movable) && overlap(p, g, q, q.solid)) return `${p.id} is on ${q.id}`;
  }
  if (here && !canStand(area, m.x, m.y, m.feet)) return 'the mage is inside something';
  const from = here ? m : area.start;
  return !canStand(area, from.x, from.y, m.feet) || wayOpen(area, from, m.feet) ? null : 'something is shut off';
}

/** Move a piece (the `move` act). Only from inside the room; the spot is brought onto the grid first. */
export function moveFurniture(world: World, events: GameEvent[], id: string, x: number, y: number, face?: Face): boolean {
  const refuse = (reason: RefuseReason): false => { events.push({ type: 'act-refused', act: 'move', reason }); return false; };
  if (world.mage.area !== FURNISHED) return refuse('far');
  const base = areaOf(FURNISHED).props.find(p => p.id === id);
  if (!base?.movable) return refuse('unknown');
  if (face && !faces(base).includes(face)) return refuse('unknown');
  const spot = settle(world, id, x, y, face), why = placeRefusal(world, id, spot);
  if (why) return refuse(why);
  world.tower.layout = { ...world.tower.layout, [id]: spot.face === 's' ? { x: spot.x, y: spot.y } : spot };
  events.push({ type: 'furniture-moved', prop: id, x: spot.x, y: spot.y, face: spot.face ?? 's' });
  return true;
}

/** Put every piece back where the room first had it (the `tidy` act). */
export function tidyFurniture(world: World, events: GameEvent[]): boolean {
  if (world.mage.area !== FURNISHED) { events.push({ type: 'act-refused', act: 'tidy', reason: 'far' }); return false; }
  const m = world.mage;
  // he may be standing where a piece belongs: then nothing is put back
  if (!canStand(areaOf(FURNISHED), m.x, m.y, m.feet)) { events.push({ type: 'act-refused', act: 'tidy', reason: 'spot' }); return false; }
  world.tower.layout = {};
  events.push({ type: 'furniture-tidied' });
  return true;
}
