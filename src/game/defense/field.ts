// How the monsters of the night find the inn: a flow field over the town (every walkable half-tile's way to the
// inn's door, which keeps to the middle of the roads and counts a raised barrier or a wall spell's pillar as a long
// detour), and marchOn, which monsters.ts asks where to go. raidWays is the same way worked out beforehand, gate by
// gate, for the arrows the player plans his defenses by (scenes/raidWaysView.ts).
// Fields are worked out from the World and never saved. wayTo is the same for a villager walking to anybody in town, by the shortest way.
import { alive, isPillar, type Actor, type Feet } from '../actors';
import { areaH, areaW, canStand, PERSONAL_SPACE, terrainAtPx, type Area } from '../area';
import { DOORS } from '../areas/town';
import { steepIn } from '../height';
import type { MonsterRow } from '../data/monsters';
import { sightShare } from '../sky';
import type { World } from '../world';
import { wardRow } from '../data/wards';
import { GATES } from '../data/waves';
import { DEFENSE, feetDist, feetOf, INN_DOOR, INN_SHIELD, innShield, isBarrier, MONSTER_FEET, shieldAhead, town, townActors } from './state';
import { must } from '../../must';

/** The field's cells are half-tiles. */
const CELL = 16;
interface Field {
  cols: number; rows: number;
  /** What the way to the inn's door costs from each cell: its length in cells, with ground off the road and barriers dearer. Infinity where nobody can stand. */
  dist: Float64Array;
  /** The next cell on that way; -1 at its end, and where there is none. */
  next: Int32Array;
  /** 0 open ground, 1 never walkable, 2 covered by a raised barrier. */
  kind: Uint8Array;
  /** What a step over each cell costs (`roughness`), or null where all ground is alike. */
  rough: Float32Array | null;
}
/** What a field needs to know of a barrier: the ground it blocks. */
type Wall = { x: number; y: number; feet: Feet };
/** What a half-tile of the march costs: on a road the middle is cheapest, so monsters keep off its edges, and off the road it is dear, so they stay on it. */
const ROUGH = { middle: 1, inside: 1.2, edge: 1.7, off: DEFENSE.offRoad };
/** Fields by the barriers standing. They are worked out from the World and never saved. */
const fields = new Map<string, Field>();
/** Which cells of each state of the town (features/growing/) nobody can stand on, and a number for it in a field's key. */
const grounds = new WeakMap<Area, Ground>();
interface Ground { id: number; blocked: Uint8Array; rough: Float32Array }
let towns = 0;

/**
 * What stands in the march's way: the raised barriers, and the pillars of a wall spell the mage has raised in the
 * town (the design's "walls block marching paths"). A monster goes round them if that is short, or breaks through.
 */
export const raisedBarriers = (world: World): Actor[] =>
  townActors(world).filter(a => alive(a) && (isBarrier(a) || (isPillar(a) && a.team === 'town')));

/** `over`: the field for a flier, which takes the road as if no barrier stood on it. */
function fieldFor(world: World, over = false): Field {
  return fieldRound(world, over ? [] : raisedBarriers(world));
}
function fieldRound(world: World, walls: readonly Wall[]): Field {
  const area = town(world), ground = groundOf(area);
  const key = `${ground.id} ` + walls.map(a => `${a.x},${a.y},${a.feet.halfW}`).sort().join(' ');
  let f = fields.get(key);
  if (!f) {
    if (fields.size > 32) fields.clear();
    f = buildField(area, walls, DOORS.inn, ground.rough);
    fields.set(key, f);
  }
  return f;
}

function groundOf(area: Area): Ground {
  let g = grounds.get(area);
  if (!g) {
    const cols = Math.ceil(areaW(area) / CELL), rows = Math.ceil(areaH(area) / CELL), blocked = new Uint8Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      // (a ledge is thinner than a cell, so it is looked for in all of it)
      if (!canStand(area, (cx + 0.5) * CELL, (cy + 0.5) * CELL, MONSTER_FEET) || steepIn(area, cx * CELL, cy * CELL, (cx + 1) * CELL, (cy + 1) * CELL)) blocked[cy * cols + cx] = 1;
    }
    g = { id: towns++, blocked, rough: roughness(area, cols, rows, blocked) };
    grounds.set(area, g);
  }
  return g;
}

/** What each cell costs a monster on the march: the roads are the town's dirt and cobbles, and a cell is nearer a road's middle the further it is from anything else. */
function roughness(area: Area, cols: number, rows: number, blocked: Uint8Array): Float32Array {
  const road = (cx: number, cy: number): boolean => {
    // past the map's edge a road goes on
    const x = Math.max(0, Math.min(cols - 1, cx)), y = Math.max(0, Math.min(rows - 1, cy));
    const t = terrainAtPx(area, (x + 0.5) * CELL, (y + 0.5) * CELL);
    return (t === 'dirt' || t === 'cobble') && blocked[y * cols + x] !== 1;
  };
  const clear = (cx: number, cy: number, by: number): boolean => {
    for (let y = cy - by; y <= cy + by; y++) for (let x = cx - by; x <= cx + by; x++) if (!road(x, y)) return false;
    return true;
  };
  const rough = new Float32Array(cols * rows);
  for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    rough[cy * cols + cx] = !road(cx, cy) ? ROUGH.off : clear(cx, cy, 2) ? ROUGH.middle : clear(cx, cy, 1) ? ROUGH.inside : ROUGH.edge;
  }
  return rough;
}

function buildField(area: Area, walls: readonly Wall[], to: { x: number; y: number }, rough: Float32Array | null): Field {
  const cols = Math.ceil(areaW(area) / CELL), rows = Math.ceil(areaH(area) / CELL);
  const kind = groundOf(area).blocked.slice(), next = new Int32Array(cols * rows).fill(-1);
  // which barrier covers each cell, from 1
  const wall = new Uint8Array(cols * rows);
  for (const [n, w] of walls.entries()) for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, i = cy * cols + cx;
    if (!kind[i] && Math.abs(x - w.x) < w.feet.halfW + MONSTER_FEET.halfW && Math.abs(y - w.y) < w.feet.halfD + MONSTER_FEET.halfD) { kind[i] = 2; wall[i] = n + 1; }
  }
  const dist = new Float64Array(cols * rows).fill(Infinity);
  // Dijkstra outward from the goal (the inn's doorstep), over eight neighbours, never cutting a corner
  const gx = Math.floor(to.x / CELL), gy = Math.floor(to.y / CELL), heap: Array<[number, number]> = [];
  const key = (k: number): number => heap[k]?.[0] ?? Infinity;
  const swap = (a: number, b: number): void => { const x = heap[a], y = heap[b]; if (x && y) { heap[a] = y; heap[b] = x; } };
  const push = (d: number, i: number): void => {
    let k = heap.push([d, i]) - 1;
    while (k > 0) { const up = (k - 1) >> 1; if (key(up) <= d) break; swap(k, up); k = up; }
  };
  const pop = (): [number, number] => {
    const top = must(heap[0], 'the top of the heap'), last = must(heap.pop(), 'the end of the heap');
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = k * 2 + 1, r = l + 1;
        let m = k;
        if (l < heap.length && key(l) < key(m)) m = l;
        if (r < heap.length && key(r) < key(m)) m = r;
        if (m === k) break;
        swap(k, m); k = m;
      }
    }
    return top;
  };
  const from = (cx: number, cy: number, d: number): void => { const i = cy * cols + cx; dist[i] = d; push(d, i); };
  if (kind[gy * cols + gx] !== 1) from(gx, gy, 0);
  // the goal is in a tight spot (a seat between the table and the well): the ways end in the open cells he can walk to it from in a straight line
  else for (let cy = Math.max(0, gy - 2); cy <= Math.min(rows - 1, gy + 2); cy++) for (let cx = Math.max(0, gx - 2); cx <= Math.min(cols - 1, gx + 2); cx++) {
    const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, d = Math.hypot(to.x - x, to.y - y);
    let open = kind[cy * cols + cx] !== 1;
    for (let k = 0; open && k <= d; k += 4) open = canStand(area, x + (to.x - x) * k / d, y + (to.y - y) * k / d, MONSTER_FEET);
    if (open) from(cx, cy, d / CELL);
  }
  while (heap.length) {
    const [d, i] = pop();
    if (d > (dist[i] ?? Infinity)) continue;
    const cx = i % cols, cy = Math.floor(i / cols);
    for (const [dx, dy] of NEAR) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (kind[n] === 1 || (dx && dy && (kind[cy * cols + nx] === 1 || kind[ny * cols + cx] === 1))) continue;
      // coming to a barrier on the way to the door costs the price of breaking it, once
      const nd = d + (dx && dy ? Math.SQRT2 : 1) * (rough ? ((rough[i] ?? 1) + (rough[n] ?? 1)) / 2 : 1) + (kind[i] === 2 && wall[i] !== wall[n] ? DEFENSE.barrierCost : 0);
      if (nd < (dist[n] ?? Infinity)) { dist[n] = nd; next[n] = i; push(nd, n); }
    }
  }
  return { cols, rows, dist, next, kind, rough };
}
const NEAR: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/**
 * The next half-tile on the way to the inn's door from a point, and whether a barrier stands on it. Null at the door, or where there is no way.
 * `over`: the way for a flier, straight down the road over any barrier.
 */
export function wayToInn(world: World, x: number, y: number, over = false): { x: number; y: number; barrier: boolean } | null {
  return nextOn(fieldFor(world, over), x, y);
}

/**
 * The next half-tile on the way from a point in town to another, round everything that stands still. Null once in the
 * goal's own half-tile, or beside it if nobody can stand in the middle of that (walk straight there), or where there is no way.
 * Barriers are not looked at: by day none is up. `past`: somebody to keep clear of on the way (the mage), with the room villagers leave him.
 */
export function wayTo(world: World, to: { x: number; y: number }, x: number, y: number, past?: { x: number; y: number; feet: Feet }): { x: number; y: number } | null {
  return nextOn(fieldTo(world, to, past), x, y);
}

/** Walking distance from a point in town to another, in pixels; Infinity where there is no way. */
export function walkLength(world: World, to: { x: number; y: number }, x: number, y: number): number {
  const f = fieldTo(world, to), near = cellNear(f, x, y);
  return near < 0 ? Infinity : (f.dist[near] ?? Infinity) * CELL;
}

function fieldTo(world: World, to: { x: number; y: number }, past?: { x: number; y: number; feet: Feet }): Field {
  // (to the nearest quarter tile, so it is not worked out again for every step of his)
  const round = (v: number): number => Math.round(v / (CELL / 2)) * (CELL / 2);
  const walls = past ? [{ x: round(past.x), y: round(past.y), feet: { halfW: past.feet.halfW + PERSONAL_SPACE.halfW, halfD: past.feet.halfD + PERSONAL_SPACE.halfD } }] : [];
  const area = town(world), key = `${groundOf(area).id} to ${Math.floor(to.x / CELL)},${Math.floor(to.y / CELL)} past ${walls.map(w => `${w.x},${w.y}`).join()}`;
  let f = fields.get(key);
  if (!f) {
    if (fields.size > 32) fields.clear();
    f = buildField(area, walls, to, null);
    fields.set(key, f);
  }
  return f;
}

function nextOn(f: Field, x: number, y: number): { x: number; y: number; barrier: boolean } | null {
  const cx = Math.max(0, Math.min(f.cols - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(f.rows - 1, Math.floor(y / CELL)));
  if ((f.dist[cy * f.cols + cx] ?? Infinity) === Infinity) {
    // standing where the field has no cell (tight against a wall, between two cells): make for the nearest cell that has a way
    const near = cellNear(f, x, y);
    return near < 0 ? null : { ...middle(f, near), barrier: f.kind[near] === 2 };
  }
  const best = f.next[cy * f.cols + cx] ?? -1;
  if (best < 0) return null;
  return { ...middle(f, best), barrier: f.kind[best] === 2 };
}
/** The middle of a cell, in map pixels. */
const middle = (f: Field, i: number): { x: number; y: number } => ({ x: (i % f.cols + 0.5) * CELL, y: (Math.floor(i / f.cols) + 0.5) * CELL });

/** How many half-tiles down its road a marching monster looks for somewhere to walk straight to. */
const LOOK = 6;
/**
 * Where a monster on the march walks to from a point: as far down its way (LOOK cells at most) as it can go in a
 * straight line over open ground with room round it, without leaving the road the way keeps to. So it walks a road's
 * bends smoothly, not from half-tile to half-tile. With a barrier or a tight spot next on the way, just the next half-tile, as wayToInn.
 */
function ahead(f: Field, x: number, y: number): { x: number; y: number; barrier: boolean } | null {
  const next = nextOn(f, x, y);
  if (!next || next.barrier) return next;
  let best = next, i = Math.floor(next.y / CELL) * f.cols + Math.floor(next.x / CELL);
  for (let k = 1; k < LOOK; k++) {
    i = f.next[i] ?? -1;
    if (i < 0 || f.kind[i] === 2) break;
    const to = middle(f, i);
    if (!straight(f, x, y, to.x, to.y)) break;
    best = { ...to, barrier: false };
  }
  return best;
}
/** Whether the straight line between two points runs over open road all the way, with an open half-tile on every side. */
function straight(f: Field, x0: number, y0: number, x1: number, y1: number): boolean {
  const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (CELL / 2));
  for (let s = 0; s <= steps; s++) {
    const cx = Math.floor((x0 + (x1 - x0) * s / steps) / CELL), cy = Math.floor((y0 + (y1 - y0) * s / steps) / CELL);
    if ((f.rough?.[cy * f.cols + cx] ?? 0) >= ROUGH.off) return false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if (nx >= 0 && ny >= 0 && nx < f.cols && ny < f.rows && f.kind[ny * f.cols + nx] !== 0) return false;
    }
  }
  return true;
}

/** What the march from a point to the inn's door costs, in pixels of open road: ground off the road and barriers count for more than their length. Infinity if there is no way. For tests and the dev tools. */
export function distToInn(world: World, x: number, y: number): number {
  const f = fieldFor(world), cx = Math.max(0, Math.min(f.cols - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(f.rows - 1, Math.floor(y / CELL)));
  const here = f.dist[cy * f.cols + cx] ?? Infinity;
  if (here < Infinity) return here * CELL;
  const near = cellNear(f, x, y);
  return near < 0 ? Infinity : (f.dist[near] ?? Infinity) * CELL + Math.hypot((near % f.cols + 0.5) * CELL - x, (Math.floor(near / f.cols) + 0.5) * CELL - y);
}

/** The cell with a way to the inn whose middle is nearest a point, looking a few cells round it; -1 if there is none. */
function cellNear(f: Field, x: number, y: number): number {
  const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL);
  let best = -1, bestD = Infinity;
  for (let ny = cy - 3; ny <= cy + 3; ny++) for (let nx = cx - 3; nx <= cx + 3; nx++) {
    if (nx < 0 || ny < 0 || nx >= f.cols || ny >= f.rows || f.dist[ny * f.cols + nx] === Infinity) continue;
    const d = Math.hypot((nx + 0.5) * CELL - x, (ny + 0.5) * CELL - y);
    if (d < bestD) { bestD = d; best = ny * f.cols + nx; }
  }
  return best;
}

/** Whether the straight line between two points runs through a barrier's ground. */
export function crosses(from: { x: number; y: number }, to: { x: number; y: number }, wall: Actor): boolean {
  if (wall.feet.round) {
    // the line's nearest point to the middle of the circle
    const dx = to.x - from.x, dy = to.y - from.y, l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((wall.x - from.x) * dx + (wall.y - from.y) * dy) / l)) : 0;
    return Math.hypot(from.x + dx * k - wall.x, from.y + dy * k - wall.y) < wall.feet.halfW;
  }
  // the part of the line inside the wall's box on each axis (0 at `from`, 1 at `to`); the line crosses if the two parts overlap
  let t0 = 0, t1 = 1;
  for (const [p, d, half] of [[from.x - wall.x, to.x - from.x, wall.feet.halfW], [from.y - wall.y, to.y - from.y, wall.feet.halfD]] as const) {
    if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= half) return false; continue; }
    const a = (-half - p) / d, b = (half - p) / d;
    t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}

/** How close to the inn's door (or a barrier) each kind of monster starts its attack on it, in pixels. */
const siegeReach = (row: MonsterRow): number => row.behavior === 'chaser' ? 52 : row.behavior === 'brute' ? 44 : row.range;

/**
 * What a monster of the night does when it has nobody to fight: who to go for (and from how far it can start its
 * attack), or the next spot to walk to. Somebody close by comes first, then the inn's door once it is in reach,
 * then the way there, and a barrier standing on that way gets broken. While the shield stands over the inn, it is
 * what gets struck in place of the door, and whoever is under it or behind it is left alone. monsters.ts calls this for a Brain with `march`.
 * `over`: it is flying (the Dusk Moth, dry), so barriers are neither in its way nor between it and anybody.
 */
export function marchOn(world: World, a: Actor, row: MonsterRow, blind: boolean, over = false): { foe: Actor; reach?: number } | { to: { x: number; y: number } } | null {
  const others = [world.mage, ...townActors(world)], shield = innShield(world);
  if (!blind) {
    const walls = [...(over ? [] : raisedBarriers(world)), ...(shield ? [shield] : [])];
    let best: Actor | null = null, bestD = row.notice * DEFENSE.notice * sightShare(world);
    for (const o of others) {
      const d = Math.hypot(o.x - a.x, o.y - a.y);
      // somebody on the far side of a barrier is out of reach: it keeps to its road, and breaks the barrier if that is the road
      if (o.team !== a.team && o.kind !== 'obstacle' && alive(o) && d <= bestD && !walls.some(w => crosses(a, o, w))) { best = o; bestD = d; }
    }
    if (best) return { foe: best };
  }
  const door = shield ?? others.find(o => o.id === INN_DOOR.id && alive(o));
  if (door && feetDist(a, door) <= siegeReach(row)) return { foe: door, reach: siegeReach(row) };
  const next = ahead(fieldFor(world, over), a.x, a.y);
  if (!next) return null;
  if (next.barrier && !over) {
    const wall = raisedBarriers(world).find(w => Math.abs(next.x - w.x) < w.feet.halfW + MONSTER_FEET.halfW && Math.abs(next.y - w.y) < w.feet.halfD + MONSTER_FEET.halfD);
    if (wall) return { foe: wall, reach: siegeReach(row) };
  }
  return { to: next };
}

/** The way one gate's monsters will march, as points a few pixels apart from the gate to where they strike the inn. */
export interface RaidWay { gate: string; points: Array<{ x: number; y: number }> }
/** How far apart the points of a RaidWay are, in pixels. */
export const WAY_STEP = 4;
const ways = new WeakMap<Field, Map<string, RaidWay>>();

/**
 * The ways the raid takes from these gates, walked as marchOn walks them, with every barrier set down in the town
 * counted as if it were already up: what the player sees while he plans, and what a barrier he moves changes. A way
 * runs through a barrier that will be broken, and ends at the shield if one will stand over the inn. Kept, so asking each frame is cheap.
 */
export function raidWays(world: World, gates: readonly string[]): RaidWay[] {
  const up = raisedBarriers(world), planned = world.defense.placed.flatMap((p): Wall[] => {
    const row = p.area ? undefined : wardRow(p.ward);
    return row?.kind === 'barrier' && !up.some(a => a.id === p.id) ? [{ x: p.x, y: p.y, feet: feetOf(row) }] : [];
  });
  const f = fieldRound(world, [...up, ...planned]), stop = innShield(world) !== null || (!world.defense.night && shieldAhead(world) > 0) ? DEFENSE.shieldRadius : 0;
  let known = ways.get(f);
  if (!known) ways.set(f, known = new Map<string, RaidWay>());
  const out: RaidWay[] = [];
  for (const gate of gates) {
    const key = `${gate} ${stop}`;
    let way = known.get(key);
    if (!way) known.set(key, way = { gate, points: walkFrom(f, must(GATES[gate], `the gate ${gate}`), stop) });
    out.push(way);
  }
  return out;
}
function walkFrom(f: Field, gate: { x: number; y: number }, stop: number): RaidWay['points'] {
  const at = { x: gate.x, y: gate.y }, points = [{ ...at }];
  for (let n = 0; n < 2000; n++) {
    const to = ahead(f, at.x, at.y);
    if (!to) break;
    const dx = to.x - at.x, dy = to.y - at.y, d = Math.hypot(dx, dy), k = d > WAY_STEP ? WAY_STEP / d : 1;
    at.x += dx * k; at.y += dy * k;
    if (stop && Math.hypot(at.x - INN_SHIELD.x, at.y - INN_SHIELD.y) <= stop) break;
    points.push({ ...at });
  }
  return points;
}
