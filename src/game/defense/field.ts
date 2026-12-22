// How the monsters of the night find the inn: a flow field over the town (every walkable half-tile's distance to
// the inn's door, counting a raised barrier or a wall spell's pillar as a long detour), and marchOn, which monsters.ts asks where to go.
// Fields are worked out from the World and never saved. wayTo is the same for a villager walking to anybody in town.
import { alive, isPillar, type Actor } from '../actors';
import { areaH, areaW, canStand, type Area } from '../area';
import { DOORS } from '../areas/town';
import type { MonsterRow } from '../data/monsters';
import { sightShare } from '../sky';
import type { World } from '../world';
import { DEFENSE, feetDist, INN_DOOR, innShield, isBarrier, MONSTER_FEET, town, townActors } from './state';
import { must } from '../../must';

/** The field's cells are half-tiles. */
const CELL = 16;
interface Field {
  cols: number; rows: number;
  /** Walking distance to the inn's door from each cell, in cells; Infinity where nobody can stand. */
  dist: Float64Array;
  /** 0 open ground, 1 never walkable, 2 covered by a raised barrier. */
  kind: Uint8Array;
}
/** Fields by the barriers standing. They are worked out from the World and never saved. */
const fields = new Map<string, Field>();
/** Which cells of each state of the town (features/growing/) nobody can stand on, and a number for it in a field's key. */
const grounds = new WeakMap<Area, { id: number; blocked: Uint8Array }>();
let towns = 0;

/**
 * What stands in the march's way: the raised barriers, and the pillars of a wall spell the mage has raised in the
 * town (the design's "walls block marching paths"). A monster goes round them if that is short, or breaks through.
 */
export const raisedBarriers = (world: World): Actor[] =>
  townActors(world).filter(a => alive(a) && (isBarrier(a) || (isPillar(a) && a.team === 'town')));

/** `over`: the field for a flier, which takes the road as if no barrier stood on it. */
function fieldFor(world: World, over = false): Field {
  const walls = over ? [] : raisedBarriers(world);
  const key = `${groundOf(town(world)).id} ` + walls.map(a => `${a.x},${a.y},${a.feet.halfW}`).sort().join(' ');
  let f = fields.get(key);
  if (!f) {
    if (fields.size > 32) fields.clear();
    f = buildField(town(world), walls);
    fields.set(key, f);
  }
  return f;
}

function groundOf(area: Area): { id: number; blocked: Uint8Array } {
  let g = grounds.get(area);
  if (!g) {
    const cols = Math.ceil(areaW(area) / CELL), rows = Math.ceil(areaH(area) / CELL), blocked = new Uint8Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      if (!canStand(area, (cx + 0.5) * CELL, (cy + 0.5) * CELL, MONSTER_FEET)) blocked[cy * cols + cx] = 1;
    }
    g = { id: towns++, blocked };
    grounds.set(area, g);
  }
  return g;
}

function buildField(area: Area, walls: readonly Actor[], to: { x: number; y: number } = DOORS.inn): Field {
  const cols = Math.ceil(areaW(area) / CELL), rows = Math.ceil(areaH(area) / CELL);
  const kind = groundOf(area).blocked.slice();
  for (const w of walls) for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, i = cy * cols + cx;
    if (!kind[i] && Math.abs(x - w.x) < w.feet.halfW + MONSTER_FEET.halfW && Math.abs(y - w.y) < w.feet.halfD + MONSTER_FEET.halfD) kind[i] = 2;
  }
  const dist = new Float64Array(cols * rows).fill(Infinity);
  // Dijkstra outward from the goal (the inn's doorstep), over eight neighbours, never cutting a corner
  const start = Math.floor(to.y / CELL) * cols + Math.floor(to.x / CELL);
  const heap: Array<[number, number]> = [[0, start]];
  dist[start] = 0;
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
  while (heap.length) {
    const [d, i] = pop();
    if (d > (dist[i] ?? Infinity)) continue;
    const cx = i % cols, cy = Math.floor(i / cols);
    for (const [dx, dy] of NEAR) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (kind[n] === 1 || (dx && dy && (kind[cy * cols + nx] === 1 || kind[ny * cols + cx] === 1))) continue;
      // walking out of a barrier's cell toward the door is what costs: the price of breaking it
      const nd = d + (dx && dy ? Math.SQRT2 : 1) + (kind[i] === 2 ? DEFENSE.barrierCost : 0);
      if (nd < (dist[n] ?? Infinity)) { dist[n] = nd; push(nd, n); }
    }
  }
  return { cols, rows, dist, kind };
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
 * goal's own half-tile (walk straight there), or where there is no way. Barriers are not looked at: by day none is up.
 */
export function wayTo(world: World, to: { x: number; y: number }, x: number, y: number): { x: number; y: number } | null { return nextOn(fieldTo(world, to), x, y); }

/** Walking distance from a point in town to another, in pixels; Infinity where there is no way. */
export function walkLength(world: World, to: { x: number; y: number }, x: number, y: number): number {
  const f = fieldTo(world, to), near = cellNear(f, x, y);
  return near < 0 ? Infinity : (f.dist[near] ?? Infinity) * CELL;
}

function fieldTo(world: World, to: { x: number; y: number }): Field {
  const area = town(world), key = `${groundOf(area).id} to ${Math.floor(to.x / CELL)},${Math.floor(to.y / CELL)}`;
  let f = fields.get(key);
  if (!f) {
    if (fields.size > 32) fields.clear();
    f = buildField(area, [], to);
    fields.set(key, f);
  }
  return f;
}

function nextOn(f: Field, x: number, y: number): { x: number; y: number; barrier: boolean } | null {
  const cx = Math.max(0, Math.min(f.cols - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(f.rows - 1, Math.floor(y / CELL)));
  let best = -1, bestD = f.dist[cy * f.cols + cx] ?? Infinity;
  if (bestD === Infinity) {
    // standing where the field has no cell (tight against a wall, between two cells): make for the nearest cell that has a way
    const near = cellNear(f, x, y);
    return near < 0 ? null : { x: (near % f.cols + 0.5) * CELL, y: (Math.floor(near / f.cols) + 0.5) * CELL, barrier: f.kind[near] === 2 };
  }
  for (const [dx, dy] of NEAR) {
    const nx = cx + dx, ny = cy + dy;
    if (nx < 0 || ny < 0 || nx >= f.cols || ny >= f.rows) continue;
    const n = ny * f.cols + nx;
    if (f.kind[n] === 1 || (dx && dy && (f.kind[cy * f.cols + nx] === 1 || f.kind[ny * f.cols + cx] === 1))) continue;
    const nd = f.dist[n] ?? Infinity;
    if (nd < bestD) { bestD = nd; best = n; }
  }
  if (best < 0) return null;
  return { x: (best % f.cols + 0.5) * CELL, y: (Math.floor(best / f.cols) + 0.5) * CELL, barrier: f.kind[best] === 2 };
}

/** Walking distance from a point to the inn's door, in pixels (Infinity if there is no way). For tests and the dev tools. */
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
  const next = wayToInn(world, a.x, a.y, over);
  if (!next) return null;
  if (next.barrier && !over) {
    const wall = raisedBarriers(world).find(w => Math.abs(next.x - w.x) < w.feet.halfW + MONSTER_FEET.halfW && Math.abs(next.y - w.y) < w.feet.halfD + MONSTER_FEET.halfD);
    if (wall) return { foe: wall, reach: siegeReach(row) };
  }
  return { to: next };
}
