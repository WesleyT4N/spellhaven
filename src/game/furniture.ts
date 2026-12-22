// Moving the furniture of the mage's home and his workshop. An Area is fixed data, so where a piece stands once the player has
// moved it is kept in the World (`world.tower.layout`, by prop id) and laid over the room's props by `areaIn`:
// everything that asks the World for an area (walking, reach, spells, drawing, shadows) then sees the piece where
// it stands now. Only props marked `movable` in areas/tower.ts and areas/workshop.ts can be moved,
// each about its own room: their ids are never the same, so one layout holds both rooms.
//
// He moves a piece by floating it with a spell (decided by Wes): he lifts the one in front of him (`world.tower.held`),
// it hangs in the air ahead of him as he walks, and he sets it down on the square of floor before him. While it is
// in the air it is not in the room at all, so he can walk where it stood. `placeRefusal` is the one rule that says
// where a piece may stand: on the floor, on no other piece and not on the mage, and never where it would shut him
// off from the door, the bed or the bench. Pieces line up on a grid that starts in the room's top-left corner
// (decided by Wes: a fine grid that matches the room). The reasons a spot is refused are Claude's picks.
import { vecOf, type Feet } from './actors';
import { BENCH_USE } from './alchemy';
import { areaH, areaW, canStand, FACES, faces, standable, type Area, type Face, type Prop } from './area';
import { areaOf } from './areas';
import { HOME_FLOOR } from './areas/floors';
import { ARRANGE_USE, ROOM } from './areas/room';
import type { GameEvent, RefuseReason } from './events';
import type { Intent } from './intent';
import { areaHere, areaIn, builtArea, FURNISHED, roomAsBuilt, withSpot } from './here';
import { reachTarget } from './reach';
import type { World } from './world';
import { must } from '../must';

/** Where a moved piece stands: its base point in map pixels, and its facing once it has been turned. */
export interface Spot { x: number; y: number; face?: Face }
/** Every moved piece by prop id. It is replaced, never changed in place, on each move (see `areaIn`). */
export type Layout = Record<string, Spot>;
/** The piece floating in front of the mage, and the way it is turned. Where it stood stays in the layout until it is set down. */
export interface Held { prop: string; face: Face }

/** Pieces are set down on a grid this many pixels apart: half a tile. Its lines start at the room's top-left corner
 *  (`ROOM.x0`, `ROOM.y0`), and a piece's square of floor has its top-left corner on a crossing. */
export const GRID = 16;
/** How far in front of the mage's feet a floating piece's square of floor begins, before it is brought onto the grid. */
const AHEAD = 6;
/** How near the bed or the bench the mage must be able to get for it to count as within reach: what the interact key reaches when he faces it. */
const NEAR = 20;

type Box = NonNullable<Prop['solid']>;

/** The ways a piece can be turned. */
export const turnsOf = (_world: World, p: Prop): Face[] => faces(p);

/** The ground a piece takes: what it blocks, or for something lying flat (a rug) the whole of its picture. */
export const groundOf = (p: Prop): Box => p.solid ?? { halfW: p.w / 2, up: p.foot.y, down: p.h - p.foot.y };

/** The furnished room the mage is in, or his home while he is in none. */
const roomOf = (world: World): string => (FURNISHED.includes(world.mage.area) ? world.mage.area : HOME_FLOOR);
/** The room a piece belongs to, whether or not it stands there in this World. */
const homeOf = (id: string): string | undefined => FURNISHED.find(r => areaOf(r).props.some(p => p.id === id && p.movable));
const baseOf = (id: string): Prop | undefined => { const r = homeOf(id); return r === undefined ? undefined : areaOf(r).props.find(p => p.id === id); };

/** The pieces that can be moved in the room he is in (his home, from anywhere else), where they stand now. */
export const furniture = (world: World): Prop[] => areaIn(world, roomOf(world)).props.filter(p => p.movable);

/** The grid line nearest v, counted from the room's corner at `from`; with a lean, the next line that way. */
const snap = (v: number, from: number, lean = 0): number => from + (lean > 0 ? Math.ceil((v - from) / GRID - 1e-6) : lean < 0 ? Math.floor((v - from) / GRID + 1e-6) : Math.round((v - from) / GRID)) * GRID;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * The spot nearest (x, y) where the piece's square of floor has its top-left corner on the grid and is still wholly
 * on the floor: pushed at a wall, it stops flush against it. `lean` picks the grid line on that side instead of the
 * nearest one (a floating piece is kept clear of the mage that way).
 */
export function settle(world: World, id: string, x: number, y: number, face?: Face, lean: { x: number; y: number } = { x: 0, y: 0 }): Spot {
  const base = baseOf(id);
  const turned = face ?? world.tower.layout[id]?.face ?? 's';
  if (!base) return { x, y, face: turned };
  const g = groundOf(withSpot(base, { x, y, face: turned }));
  const left = clamp(snap(x - g.halfW, ROOM.x0, lean.x), ROOM.x0, ROOM.x1 - g.halfW * 2);
  const top = clamp(snap(y - g.up, ROOM.y0, lean.y), ROOM.y0, ROOM.y1 - g.up - g.down);
  return { x: left + g.halfW, y: top + g.up, face: turned };
}

/** The piece floating in front of the mage as a prop where it would be set down now, or null with nothing in the air. */
export function floating(world: World): Prop | null {
  const h = world.tower.held, base = h && baseOf(h.prop);
  if (!h || !base) return null;
  const m = world.mage, v = vecOf(m.dir), sx = Math.sign(Math.round(v.x * 2)), sy = Math.sign(Math.round(v.y * 2));
  const g = groundOf(withSpot(base, { x: 0, y: 0, face: h.face }));
  // its square of floor begins just past his feet the way he faces, centred on him the other way
  const x = m.x + sx * (m.feet.halfW + AHEAD + g.halfW);
  const mid = m.y + sy * (m.feet.halfD + AHEAD + (g.up + g.down) / 2);
  return withSpot(base, settle(world, h.prop, x, mid + (g.up - g.down) / 2, h.face, { x: sx, y: sy }));
}

/** The piece of furniture the mage would lift now: the one the interact key reaches, or null. */
export function liftablePiece(world: World): Prop | null {
  const m = world.mage;
  if (!FURNISHED.includes(m.area) || world.tower.held || m.hp <= 0 || (m.state !== 'idle' && m.state !== 'walk')) return null;
  const reached = reachTarget(world);
  if (reached?.target.kind !== 'prop') return null;
  const id = reached.target.id;
  return furniture(world).find(p => p.id === id) ?? null;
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
  const free = standable(area, feet);
  let open = 0;
  for (const f of free) open += f;
  // he stands between pixels: start from a corner of his pixel that is free
  const fx = Math.floor(from.x), fy = Math.floor(from.y);
  const start = ([[fx, fy], [fx + 1, fy], [fx, fy + 1], [fx + 1, fy + 1]] as const).find(([x, y]) => x >= 0 && y >= 0 && x < W && y < H && free[y * W + x]);
  if (!start) return false;
  // walk over every pixel he can get to, a step up, down, left or right at a time
  const first = start[1] * W + start[0], queue = new Int32Array(open);
  let queued = 0, reached = 0;
  const reach = (at: number): void => { free[at] = 2; queue[queued++] = at; };
  reach(first);
  while (reached < queued) {
    const at = queue[reached++] ?? 0, x = at % W;
    if (x < W - 1 && free[at + 1] === 1) reach(at + 1);
    if (x > 0 && free[at - 1] === 1) reach(at - 1);
    if (free[at + W] === 1) reach(at + W);
    if (free[at - W] === 1) reach(at - W);
  }
  // no corner of the floor may be walled off: he wakes on the free ground nearest the middle of the room, wherever that is
  if (reached !== open) return false;
  /** Is there a pixel he gets to in this box (map pixels, edges included) that `ok` takes? */
  const some = (x0: number, y0: number, x1: number, y1: number, ok: (x: number, y: number) => boolean = () => true): boolean => {
    for (let y = Math.max(0, Math.ceil(y0)); y <= Math.min(H - 1, y1); y++) for (let x = Math.max(0, Math.ceil(x0)); x <= Math.min(W - 1, x1); x++) if (free[y * W + x] === 2 && ok(x, y)) return true;
    return false;
  };
  if (!area.exits.every(e => some(e.x0, e.y0, e.x1, e.y1))) return false;
  return area.props.filter(p => p.use === 'bed' || p.use === BENCH_USE).every(p => {
    const s = groundOf(p), x0 = p.x - s.halfW, x1 = p.x + s.halfW, y0 = p.y - s.up, y1 = p.y + s.down;
    return some(x0 - NEAR, y0 - NEAR, x1 + NEAR, y1 + NEAR, (x, y) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) <= NEAR);
  });
}

/**
 * Why the piece cannot stand at this spot, or null if it can: `unknown` for something that is not furniture, `spot`
 * off the floor, on another piece or on the mage, `way` where it would shut him off from the door, the bed or the
 * bench. Something lying flat (the rug) blocks nothing, so it only has to stay on the floor and clear of what is
 * built into the room.
 */
export function placeRefusal(world: World, id: string, spot: Spot): RefuseReason | null {
  const base = baseOf(id), room = homeOf(id);
  // (a bench that has gone up to the workshop is no longer the home's to move)
  if (!base || room === undefined || !builtArea(world, room).props.some(p => p.id === id)) return 'unknown';
  const now = areaIn(world, room);
  const piece = withSpot(base, spot), g = groundOf(piece);
  if (piece.x - g.halfW < ROOM.x0 || piece.x + g.halfW > ROOM.x1 || piece.y - g.up < ROOM.y0 || piece.y + g.down > ROOM.y1) return 'spot';
  for (const p of now.props) {
    if (p.id === id || !p.solid || (!piece.solid && p.movable)) continue;
    if (overlap(piece, g, p, p.solid)) return 'spot';
  }
  if (!piece.solid) return null;
  const m = world.mage, here = m.area === room;
  if (here && Math.abs(m.x - piece.x) < g.halfW + m.feet.halfW && m.y + m.feet.halfD > piece.y - g.up && m.y - m.feet.halfD < piece.y + g.down) return 'spot';
  const after: Area = { ...now, props: [...now.props.filter(p => p.id !== id), piece] };
  return wayOpen(after, here ? m : now.start, m.feet) ? null : 'way';
}

/**
 * What is wrong with a room as it is laid out, or null if nothing is: a piece off the floor or on another, the
 * mage inside one, or the door, the bed or the bench shut off. A move never leaves the room so; a save from a build
 * whose room was different can, and is then given the room as it first was (save.ts).
 */
export function roomFault(world: World, room: string = roomOf(world)): string | null {
  const area = areaIn(world, room), m = world.mage, here = m.area === room;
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

/** The layout with every piece of one room back where that room first had it. */
const without = (world: World, room: string): Layout => Object.fromEntries(Object.entries(world.tower.layout).filter(([id]) => homeOf(id) !== room));

/** A room may have changed under the furniture he moved, as when the stairs up come: what stands where they do goes back where the room first had it, or, if something is still wrong, every piece does. */
export function clearStairs(world: World): void { for (const room of FURNISHED) clearRoom(world, room); }
function clearRoom(world: World, room: string): void {
  if (!roomFault(world, room)) return;
  letGo(world);
  const area = areaIn(world, room), fixed = area.props.filter(q => q.floor !== undefined);
  const under = area.props.filter(p => p.movable && fixed.some(q => q.solid && overlap(p, groundOf(p), q, q.solid))).map(p => p.id);
  world.tower.layout = Object.fromEntries(Object.entries(world.tower.layout).filter(([id]) => !under.includes(id)));
  if (roomFault(world, room)) world.tower.layout = without(world, room);
}

const refusal = (events: GameEvent[], act: 'move' | 'tidy', reason: RefuseReason): false => { events.push({ type: 'act-refused', act, reason }); return false; };

/** Whatever is in the air goes back where it stood, with nothing said: he left the room, or the night took him. */
export function letGo(world: World): void {
  if (!world.tower.held) return;
  world.tower.held = null;
  world.tower.layout = { ...world.tower.layout };
}

/** Lift a piece into the air in front of him. */
function lift(world: World, events: GameEvent[], p: Prop): void {
  world.tower.held = { prop: p.id, face: world.tower.layout[p.id]?.face ?? 's' };
  world.tower.layout = { ...world.tower.layout };
  events.push({ type: 'furniture-lifted', prop: p.id });
}

/** Turn the piece in the air to its next facing. */
function turn(world: World, events: GameEvent[], h: Held): boolean {
  const base = baseOf(h.prop);
  const can = base ? turnsOf(world, base) : [];
  if (can.length < 2) return refusal(events, 'move', 'locked');
  h.face = must(can[(can.indexOf(h.face) + 1) % can.length], 'a facing');
  events.push({ type: 'furniture-turned', prop: h.prop, face: h.face });
  return true;
}

/** Set the piece in the air down on the square of floor in front of him, if it may stand there. */
function setDown(world: World, events: GameEvent[], h: Held): boolean {
  const at = floating(world);
  if (!at) { letGo(world); return false; }
  const spot: Spot = { x: at.x, y: at.y, face: h.face };
  const why = placeRefusal(world, h.prop, spot);
  if (why) return refusal(events, 'move', why);
  world.tower.held = null;
  world.tower.layout = { ...world.tower.layout, [h.prop]: h.face === 's' ? { x: spot.x, y: spot.y } : spot };
  events.push({ type: 'furniture-moved', prop: h.prop, x: spot.x, y: spot.y, face: h.face });
  return true;
}

/** Send the piece in the air back to where it stood. Not while he stands on that spot. */
function putBack(world: World, events: GameEvent[], h: Held): boolean {
  const m = world.mage;
  world.tower.held = null;
  world.tower.layout = { ...world.tower.layout };
  if (!canStand(areaHere(world), m.x, m.y, m.feet)) {
    world.tower.held = h;
    world.tower.layout = { ...world.tower.layout };
    return refusal(events, 'move', 'spot');
  }
  events.push({ type: 'furniture-returned', prop: h.prop });
  return true;
}

/**
 * The intent the rest of the step sees while a piece is in the air: he walks, and nothing else. The keys mean other
 * things then, which `stepFurniture` reads from the intent as it was asked.
 */
export const carryIntent = (world: World, intent: Intent): Intent =>
  world.tower.held ? { ...intent, cast: false, dodge: false, lock: false, rune: null, shape: undefined, interact: false, quick: null, saved: false, clear: undefined, sleep: undefined, hold: undefined, cycle: undefined, take: undefined, track: undefined } : intent;

/**
 * The floating spell, once a step (from stepTower), reading the intent as the player asked it. With nothing in the
 * air: interact on a piece that does nothing else lifts it, and the aim-lock key lifts any piece in reach (the bed
 * and the bench answer interact themselves). With a piece in the air: interact sets it down, cast or aim lock turns
 * it, and dodge sends it back where it stood. On the morning an upgrade is built, the stairs that may come with it get their room first.
 */
export function stepFurniture(world: World, asked: Intent, events: GameEvent[]): void {
  if (events.some(e => e.type === 'upgrade-built')) clearStairs(world);
  const held = world.tower.held;
  if (held) {
    if (world.mage.area !== homeOf(held.prop) || world.mage.hp <= 0) { letGo(world); return; }
    if (asked.interact) setDown(world, events, held);
    else if (asked.cast || asked.lock) turn(world, events, held);
    else if (asked.dodge) putBack(world, events, held);
    return;
  }
  const used = events.find(e => e.type === 'interact' && e.use === ARRANGE_USE);
  if (!used && !asked.lock) return;
  const p = liftablePiece(world);
  if (p && (asked.lock || (used?.type === 'interact' && used.target.kind === 'prop' && used.target.id === p.id))) lift(world, events, p);
}

/** Move a piece (the `move` act). Only from inside its room, and with nothing in the air; the spot is brought onto the grid first. */
export function moveFurniture(world: World, events: GameEvent[], id: string, x: number, y: number, asked?: string): boolean {
  const refuse = (reason: RefuseReason): false => refusal(events, 'move', reason);
  if (!FURNISHED.includes(world.mage.area)) return refuse('far');
  if (world.tower.held) return refuse('busy');
  const base = baseOf(id);
  if (!base) return refuse('unknown');
  if (homeOf(id) !== world.mage.area) return refuse('far');
  const face = FACES.find(f => f === asked);
  if (asked && !face) return refuse('unknown');
  if (face && face !== 's' && !turnsOf(world, base).includes(face)) return refuse(faces(base).includes(face) ? 'locked' : 'unknown');
  const spot = settle(world, id, x, y, face), why = placeRefusal(world, id, spot);
  if (why) return refuse(why);
  world.tower.layout = { ...world.tower.layout, [id]: spot.face === 's' ? { x: spot.x, y: spot.y } : spot };
  events.push({ type: 'furniture-moved', prop: id, x: spot.x, y: spot.y, face: spot.face ?? 's' });
  return true;
}

/** Put every piece of the room he is in back where the room first had it (the `tidy` act). */
export function tidyFurniture(world: World, events: GameEvent[]): boolean {
  const m = world.mage;
  if (!FURNISHED.includes(m.area)) return refusal(events, 'tidy', 'far');
  // he may be standing where a piece belongs: then nothing is put back
  if (!canStand(roomAsBuilt(world, m.area), m.x, m.y, m.feet)) return refusal(events, 'tidy', 'spot');
  world.tower.held = null;
  world.tower.layout = without(world, m.area);
  events.push({ type: 'furniture-tidied' });
  return true;
}
