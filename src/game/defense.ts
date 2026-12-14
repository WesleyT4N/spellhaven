// The defense night. Stream I owns this file: the three defenses the mage places, the evening the villagers
// shelter in the inn, the night itself (waves of monsters walking in from the gates to break down the inn's door),
// and how it ends.
//
// Decided: the night is the seventh day of the week; it is lost when monsters break into the inn, which ends it
// early; the three defenses are a damage trap, a slowing ward and a barrier that blocks a path; the defenses
// unlock on day 5; villagers shelter in the inn and can die. Everything else here is a placeholder: the hours, the
// inn's health, what a knockout does that night, the reward, what losing costs (see DEFENSE and data/wards.ts,
// data/waves.ts).
//
// How it fits the rest: a defense lands effects through landEffect like a spell. A raised barrier and the inn's
// door are actors on the town's side (kind 'obstacle'), so a monster hurts them with the same strike it uses on
// the mage and the effect pipeline, hit feel and health bars need nothing new. Monsters of the night are ordinary
// monsters whose Brain says `march`: with nobody to fight they ask marchOn() where to walk, which reads a flow
// field over the town (every walkable half-tile's distance to the inn's door, counting a barrier as a long detour).
import { alive, DIRS, newActor, setState, vecOf, type Actor, type Feet } from './actors';
import { areaH, areaW, canStand, exitAt, moveActor, roomNear, terrainAtPx, TILE as TILE_PX } from './area';
import { areaOf } from './areas';
import { DOORS } from './areas/town';
import { addItem, countItem, heldItem, removeItem } from './bag';
import { itemRow } from './data/items';
import { STEP_HZ } from './clock';
import type { MonsterRow } from './data/monsters';
import { RUNES } from './data/runes';
import { wardRow, type WardRow } from './data/wards';
import { GATES, WAVE_COUNT, WAVES } from './data/waves';
import { landEffect } from './effects';
import type { GameEvent, RefuseReason } from './events';
import { isDown } from './hitFeel';
import type { Intent } from './intent';
import { spawnMonster } from './monsters';
import { grant, unlocked, type Reward } from './progress';
import { noteDeed } from './requests';
import { endDay, isDefenseDay } from './time';
import { addFriendship, VILLAGER_SPEED } from './villagers';
import type { World } from './world';

/** The night happens in the town, whatever else the game grows. */
export const TOWN = 'town';
/** The unlock flag the defenses wait for. */
export const DEFENSES_UNLOCK = 'defenses';

/** Placeholders, in game minutes, steps, pixels and HP. */
export const DEFENSE = {
  /** Decided: the defenses (and the fourth rune) unlock on day 5. */
  unlockDay: 5,
  /**
   * The inn's bell rings and the villagers walk to the inn (as evening starts); the night begins (as the clock's night does); the monsters
   * give up (20 minutes before 1 AM). Written out because time.ts and this file import each other; tests/defense.ts checks them against time.ts.
   */
  bell: 18 * 60, start: 21 * 60, end: 25 * 60 - 20,
  /** Steps between the night being decided and the morning after. */
  after: 4 * STEP_HZ,
  /** The health of the inn's door. Tuned with `npm run week`: a player who prepared keeps most of it, one who did not may lose it. */
  innHp: 1000,
  /** Steps between two monsters walking in at the same gate. */
  spawnGap: 45,
  /** The most defenses standing at once, and how far one must be from the inn's door. */
  maxPlaced: 10, doorClear: 44,
  /** The mage can take back a defense whose ground is this close to him. */
  liftReach: 28,
  /** A defense this close to a gate counts as warding it (Old Fen's request). */
  gateNear: 240,
  /** On the night, a knocked-out mage lies there this long, then wakes at the inn's door with this share of his health. */
  knockout: 6 * STEP_HZ, wakeHp: 0.5,
  /** Monsters of the night only turn aside for someone this share of their usual notice distance away. */
  notice: 0.5,
  /** How long a detour a monster takes before it breaks a barrier instead, in half-tiles. */
  barrierCost: 40,
  /** Holding the inn pays this, and this much friendship with every villager. */
  reward: { gold: 150, xp: 60 } as Reward, rewardFriendship: 100,
  /** If the inn falls: HP each villager inside loses, and the share of the mage's gold the monsters carry off. */
  lossHurt: 20, lossGold: 0.25,
} as const;

/** The ground a defense takes up: a square `size` tiles a side (2 by 2 for all three), a little short of the tile lines. */
export const feetOf = (row: WardRow): Feet => ({ halfW: row.size * 16 - 2, halfD: row.size * 16 - 2 });
const MONSTER_FEET: Feet = { halfW: 9, halfD: 4 };
/** Where the inn's door is hit: just inside the wall above the doorstep, so nobody can stand on it. */
export const INN_DOOR = { id: 'inn-door', x: DOORS.inn.x, y: DOORS.inn.y - 12 };

/** A defense standing in the town. */
export interface Placed {
  id: string;
  /** A row id in data/wards.ts. */
  ward: string;
  x: number; y: number;
  /** Firings left (a trap's bursts, a ward's pulses). */
  charges: number;
  /** Steps until it can fire again. */
  cd: number;
}

export interface Night {
  day: number;
  phase: 'fight' | 'won' | 'lost';
  /** How many rows of WAVES have arrived, the wave now on, and the monsters still to walk in. */
  arrived: number; wave: number;
  queue: Array<{ monster: string; gate: string }>;
  /** Steps until the next monster in the queue walks in. */
  gap: number;
  /** Monsters sent so far, the ids of the ones still alive, and how many have been beaten. */
  sent: number; out: string[]; killed: number;
  /** The inn's health, kept here too so the HUD can show it after the door is gone. */
  innHp: number;
  /** Steps since the night was decided. */
  after: number;
  /** Villagers hurt and killed when the inn fell. */
  hurt: string[]; died: string[];
}

export interface DefenseState {
  placed: Placed[];
  /** How many defenses have ever been placed (makes their ids). */
  made: number;
  /** The night in progress, from dusk until the morning after. Null on every other step. */
  night: Night | null;
  /** The villagers inside the inn, taken off the map until morning. */
  sheltered: Actor[];
  /** The last day whose night is over, and how it went. */
  doneDay: number;
  last: 'won' | 'lost' | null;
  /** The day the inn's bell last rang. */
  bellDay: number;
  /** The mage was knocked out on the last step (to notice him falling and waking). */
  wasDown: boolean;
}
export const newDefense = (): DefenseState => ({ placed: [], made: 0, night: null, sheltered: [], doneDay: 0, last: null, bellDay: 0, wasDown: false });

// --- reading -------------------------------------------------------------------------------------------------

/** Today ends in a defense night that has not happened yet. The bed says no until it has. */
export const nightAhead = (world: World): boolean => isDefenseDay(world.time.day) && world.defense.doneDay !== world.time.day;
/** The night is on (or just decided): nobody leaves the town. */
export const nightOn = (world: World): boolean => world.defense.night !== null;
export const fighting = (world: World): boolean => world.defense.night?.phase === 'fight';
/** A villager the defense night has taken over: walking to the inn since the bell, or inside it. */
export const sheltering = (world: World, id: string): boolean =>
  world.defense.sheltered.some(a => a.id === id) || (nightAhead(world) && world.time.minutes >= DEFENSE.bell);
/** Game minutes until the night begins, on its day; null on other days and once it has begun. */
export const minutesToNight = (world: World): number | null =>
  nightAhead(world) && !world.defense.night && world.time.minutes < DEFENSE.start ? DEFENSE.start - world.time.minutes : null;
/** The inn's health now and at its best, while a night is on. */
export function innHealth(world: World): { hp: number; max: number } | null {
  const n = world.defense.night;
  return n ? { hp: n.innHp, max: DEFENSE.innHp } : null;
}
/** A raised barrier or the inn's door: the things the night puts on the map as actors. */
export const isDefenseActor = (a: Actor): boolean => a.kind === 'obstacle' && a.team === 'town';
const isNightMonster = (a: Actor): boolean => a.kind === 'monster' && a.id.startsWith('night:');

const town = () => areaOf(TOWN);
const townActors = (world: World): Actor[] => world.areas[TOWN].actors;
/** How far a point is from the ground an actor's feet cover (0 inside it). */
export const feetDist = (p: { x: number; y: number }, a: Actor): number =>
  Math.hypot(Math.max(0, Math.abs(p.x - a.x) - a.feet.halfW), Math.max(0, Math.abs(p.y - a.y) - a.feet.halfD));

// --- placing -------------------------------------------------------------------------------------------------

/** Where a defense would go if the mage placed it now, and whether it can go there. */
export function placeSpot(world: World, row: WardRow): { x: number; y: number; ok: boolean } {
  const m = world.mage, v = vecOf(m.dir), area = town(), feet = feetOf(row);
  // it snaps to the tile grid: a block of whole tiles that starts at the tile next to the one he stands on, the way
  // he faces, and lines up with the nearest tile edge across that
  const half = row.size * TILE_PX / 2;
  const snap = (at: number, step: number): number => {
    const tile = Math.floor(at / TILE_PX);
    return step > 0 ? (tile + 1) * TILE_PX + half : step < 0 ? tile * TILE_PX - half : Math.round(at / TILE_PX) * TILE_PX + (row.size % 2 ? TILE_PX / 2 : 0);
  };
  const x = snap(m.x, Math.sign(Math.round(v.x * 2))), y = snap(m.y, Math.sign(Math.round(v.y * 2)));
  // the whole square must be clear ground: no prop, no water, no exit, not on the inn's doorstep, not on another defense.
  // A barrier asked for in the middle of the fight rises at once, so nobody may be standing there either
  const spots: Array<{ x: number; y: number }> = [];
  for (let dy = -feet.halfD; dy <= feet.halfD; dy += feet.halfD / row.size) for (let dx = -feet.halfW; dx <= feet.halfW; dx += feet.halfW / row.size) spots.push({ x: x + dx, y: y + dy });
  let ok = m.area === TOWN && canStand(area, x, y, feet, row.kind === 'barrier' && fighting(world) ? [m, ...townActors(world)] : [])
    && spots.every(p => terrainAtPx(area, p.x, p.y) !== 'water' && !exitAt(area, p.x, p.y))
    && Math.hypot(x - DOORS.inn.x, y - DOORS.inn.y) >= DEFENSE.doorClear + feet.halfW;
  for (const p of world.defense.placed) {
    const other = feetOf(wardRow(p.ward)!);
    if (Math.abs(x - p.x) < feet.halfW + other.halfW + 4 && Math.abs(y - p.y) < feet.halfD + other.halfD + 4) ok = false;
  }
  return { x, y, ok };
}

/** Why the mage cannot place this defense now, or null if he can. */
export function placeRefusal(world: World, ward: string): RefuseReason | null {
  const row = wardRow(ward), m = world.mage;
  if (!row) return 'unknown';
  if (!unlocked(world, DEFENSES_UNLOCK)) return 'locked';
  if (m.area !== TOWN) return 'far';
  if (m.state === 'cast' || m.state === 'use' || m.hp <= 0) return 'busy';
  if (world.defense.placed.length >= DEFENSE.maxPlaced) return 'full';
  if (countItem(world.bag, row.id) < 1) return 'items';
  if (!placeSpot(world, row).ok) return 'spot';
  return null;
}

/** Why the mage cannot make this defense now, or null if he can. Making needs only the materials: it can be done anywhere. */
export function makeRefusal(world: World, ward: string): RefuseReason | null {
  const row = wardRow(ward);
  if (!row) return 'unknown';
  if (!unlocked(world, DEFENSES_UNLOCK)) return 'locked';
  if (row.cost.some(c => countItem(world.bag, c.item) < c.count)) return 'items';
  return null;
}

/** Make a defense from its materials. It goes in the pack as an item (and onto the hotbar, hotbar.ts), to be set down later. */
function make(world: World, events: GameEvent[], ward: string): void {
  const no = makeRefusal(world, ward);
  if (no) { events.push({ type: 'act-refused', act: 'make', reason: no }); return; }
  const row = wardRow(ward)!;
  for (const c of row.cost) removeItem(world.bag, c.item, c.count);
  addItem(world.bag, row.id, 1);
  events.push({ type: 'defense-made', ward: row.id });
}

function place(world: World, events: GameEvent[], ward: string): void {
  const no = placeRefusal(world, ward);
  if (no) { events.push({ type: 'act-refused', act: 'place', reason: no }); return; }
  const row = wardRow(ward)!, d = world.defense, at = placeSpot(world, row);
  removeItem(world.bag, row.id, 1);
  const p: Placed = { id: `ward:${++d.made}`, ward: row.id, x: at.x, y: at.y, charges: row.charges, cd: 0 };
  d.placed.push(p);
  events.push({ type: 'defense-placed', id: p.id, ward: row.id, x: p.x, y: p.y });
  for (const [id, g] of Object.entries(GATES)) if (Math.hypot(p.x - g.x, p.y - g.y) <= DEFENSE.gateNear) noteDeed(world, `ward-${id}-gate`);
  if (row.kind === 'barrier' && fighting(world)) raise(world, events, p);
}

/** The placed defense the mage could take back: the nearest whose ground is within reach. */
export function liftable(world: World): Placed | null {
  const m = world.mage;
  let best: Placed | null = null, bestD: number = DEFENSE.liftReach;
  if (m.area !== TOWN) return null;
  for (const p of world.defense.placed) {
    const feet = feetOf(wardRow(p.ward)!);
    const d = Math.hypot(Math.max(0, Math.abs(p.x - m.x) - feet.halfW), Math.max(0, Math.abs(p.y - m.y) - feet.halfD));
    if (d <= bestD) { best = p; bestD = d; }
  }
  return best;
}

/**
 * The interact key reached nothing else: if a defense is beside him, he picks it up. stepWorld calls this after
 * stepInteract. Silent when there is none in reach.
 */
export function pickUpDefense(world: World, intent: Intent, events: GameEvent[]): void {
  if (!intent.interact || world.mage.state === 'cast' || events.some(e => e.type === 'interact') || !liftable(world)) return;
  lift(world, events);
}

/** Take a defense back. One that has not fired goes back in the pack; a barrier cannot be taken back while it stands raised. */
function lift(world: World, events: GameEvent[]): void {
  const p = liftable(world), d = world.defense;
  if (!p) { events.push({ type: 'act-refused', act: 'lift', reason: 'far' }); return; }
  const row = wardRow(p.ward)!;
  if (row.kind === 'barrier' && townActors(world).some(a => a.id === p.id)) { events.push({ type: 'act-refused', act: 'lift', reason: 'busy' }); return; }
  d.placed.splice(d.placed.indexOf(p), 1);
  const whole = p.charges === row.charges;
  if (whole) addItem(world.bag, row.id, 1);
  events.push({ type: 'defense-lifted', id: p.id, ward: row.id, x: p.x, y: p.y, refund: whole });
}

// --- the flow field ------------------------------------------------------------------------------------------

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
let ground: Uint8Array | null = null;

const raisedBarriers = (world: World): Actor[] => townActors(world).filter(a => isDefenseActor(a) && a.id !== INN_DOOR.id && alive(a));

function fieldFor(world: World): Field {
  const walls = raisedBarriers(world);
  const key = walls.map(a => `${a.x},${a.y},${a.feet.halfW}`).sort().join(' ');
  let f = fields.get(key);
  if (!f) {
    if (fields.size > 32) fields.clear();
    f = buildField(walls);
    fields.set(key, f);
  }
  return f;
}

function buildField(walls: readonly Actor[]): Field {
  const area = town(), cols = Math.ceil(areaW(area) / CELL), rows = Math.ceil(areaH(area) / CELL);
  if (!ground) {
    ground = new Uint8Array(cols * rows);
    for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
      if (!canStand(area, (cx + 0.5) * CELL, (cy + 0.5) * CELL, MONSTER_FEET)) ground[cy * cols + cx] = 1;
    }
  }
  const kind = ground.slice();
  for (const w of walls) for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
    const x = (cx + 0.5) * CELL, y = (cy + 0.5) * CELL, i = cy * cols + cx;
    if (!kind[i] && Math.abs(x - w.x) < w.feet.halfW + MONSTER_FEET.halfW && Math.abs(y - w.y) < w.feet.halfD + MONSTER_FEET.halfD) kind[i] = 2;
  }
  const dist = new Float64Array(cols * rows).fill(Infinity);
  // Dijkstra outward from the doorstep, over eight neighbours, never cutting a corner
  const start = Math.floor(DOORS.inn.y / CELL) * cols + Math.floor(DOORS.inn.x / CELL);
  const heap: Array<[number, number]> = [[0, start]];
  dist[start] = 0;
  const push = (d: number, i: number): void => {
    let k = heap.push([d, i]) - 1;
    while (k > 0) { const up = (k - 1) >> 1; if (heap[up][0] <= d) break; [heap[k], heap[up]] = [heap[up], heap[k]]; k = up; }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = k * 2 + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[k], heap[m]] = [heap[m], heap[k]]; k = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, i] = pop();
    if (d > dist[i]) continue;
    const cx = i % cols, cy = Math.floor(i / cols);
    for (const [dx, dy] of NEAR) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      const n = ny * cols + nx;
      if (kind[n] === 1 || (dx && dy && (kind[cy * cols + nx] === 1 || kind[ny * cols + cx] === 1))) continue;
      // walking out of a barrier's cell toward the door is what costs: the price of breaking it
      const nd = d + (dx && dy ? Math.SQRT2 : 1) + (kind[i] === 2 ? DEFENSE.barrierCost : 0);
      if (nd < dist[n]) { dist[n] = nd; push(nd, n); }
    }
  }
  return { cols, rows, dist, kind };
}
const NEAR: ReadonlyArray<readonly [number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** The next half-tile on the way to the inn's door from a point, and whether a barrier stands on it. Null at the door, or where there is no way. */
export function wayToInn(world: World, x: number, y: number): { x: number; y: number; barrier: boolean } | null {
  const f = fieldFor(world), cx = Math.max(0, Math.min(f.cols - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(f.rows - 1, Math.floor(y / CELL)));
  let best = -1, bestD = f.dist[cy * f.cols + cx];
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
    if (f.dist[n] < bestD) { bestD = f.dist[n]; best = n; }
  }
  if (best < 0) return null;
  return { x: (best % f.cols + 0.5) * CELL, y: (Math.floor(best / f.cols) + 0.5) * CELL, barrier: f.kind[best] === 2 };
}

/** Walking distance from a point to the inn's door, in pixels (Infinity if there is no way). For tests and the dev tools. */
export function distToInn(world: World, x: number, y: number): number {
  const f = fieldFor(world), cx = Math.max(0, Math.min(f.cols - 1, Math.floor(x / CELL))), cy = Math.max(0, Math.min(f.rows - 1, Math.floor(y / CELL)));
  const here = f.dist[cy * f.cols + cx];
  if (here < Infinity) return here * CELL;
  const near = cellNear(f, x, y);
  return near < 0 ? Infinity : f.dist[near] * CELL + Math.hypot((near % f.cols + 0.5) * CELL - x, (Math.floor(near / f.cols) + 0.5) * CELL - y);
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
 * then the way there, and a barrier standing on that way gets broken. monsters.ts calls this for a Brain with `march`.
 */
export function marchOn(world: World, a: Actor, row: MonsterRow, blind: boolean): { foe: Actor; reach?: number } | { to: { x: number; y: number } } | null {
  const others = [world.mage, ...townActors(world)];
  if (!blind) {
    const walls = raisedBarriers(world);
    let best: Actor | null = null, bestD = row.notice * DEFENSE.notice;
    for (const o of others) {
      const d = Math.hypot(o.x - a.x, o.y - a.y);
      // somebody on the far side of a barrier is out of reach: it keeps to its road, and breaks the barrier if that is the road
      if (o.team !== a.team && o.kind !== 'obstacle' && alive(o) && d <= bestD && !walls.some(w => crosses(a, o, w))) { best = o; bestD = d; }
    }
    if (best) return { foe: best };
  }
  const door = others.find(o => o.id === INN_DOOR.id && alive(o));
  if (door && feetDist(a, door) <= siegeReach(row)) return { foe: door, reach: siegeReach(row) };
  const next = wayToInn(world, a.x, a.y);
  if (!next) return null;
  if (next.barrier) {
    const wall = raisedBarriers(world).find(w => Math.abs(next.x - w.x) < w.feet.halfW + MONSTER_FEET.halfW && Math.abs(next.y - w.y) < w.feet.halfD + MONSTER_FEET.halfD);
    if (wall) return { foe: wall, reach: siegeReach(row) };
  }
  return { to: next };
}

// --- the step ------------------------------------------------------------------------------------------------

/** Called once per step by stepWorld, before the villagers and the monsters move. */
export function stepDefense(world: World, intent: Intent, events: GameEvent[]): void {
  const d = world.defense, t = world.time;
  if (t.day >= DEFENSE.unlockDay && !unlocked(world, DEFENSES_UNLOCK)) unlock(world, events);
  const act = intent.act;
  if (act?.kind === 'make') make(world, events, act.ward);
  else if (act?.kind === 'place') place(world, events, act.ward);
  else if (act?.kind === 'lift') lift(world, events);
  // the action key with a defense in hand sets it down
  const held = heldItem(world);
  if (intent.cast && !act && held && itemRow(held)?.hold === 'place') place(world, events, held);

  if (nightAhead(world) && !d.night) {
    if (t.minutes >= DEFENSE.start) beginNight(world, events);
    else if (t.minutes >= DEFENSE.bell) stepShelter(world, events);
  }
  if (world.mage.area === TOWN) stepPlaced(world, events);
  if (d.night) stepNight(world, events, d.night);
  d.wasDown = isDown(world);
}

/** Day 5: the defenses can be placed, and the fourth rune wakes if XP has not woken it already (decided: both come on day 5). */
function unlock(world: World, events: GameEvent[]): void {
  grant(world, events, { unlock: DEFENSES_UNLOCK });
  events.push({ type: 'defenses-unlocked' });
  for (const rune of RUNES) {
    if (!rune.unlock || unlocked(world, rune.unlock)) continue;
    grant(world, events, { unlock: rune.unlock });
    events.push({ type: 'rune-unlocked', rune: rune.id });
  }
}

/**
 * Traps and wards do their work on any monster in the town, on any day. A ward only spends its light on monsters
 * that are up to something: one dozing where it lives (the three by the forest road, by day) does not wake it.
 */
function stepPlaced(world: World, events: GameEvent[]): void {
  const d = world.defense, brains = world.monsters.brains;
  const all = townActors(world).filter(a => a.kind === 'monster' && a.team === 'wild' && alive(a));
  const awake = all.filter(a => a.state !== 'idle' || brains[a.id]?.march);
  for (let i = d.placed.length - 1; i >= 0; i--) {
    const p = d.placed[i], row = wardRow(p.ward);
    if (!row || row.kind === 'barrier') continue;
    if (p.cd > 0) { p.cd--; continue; }
    const monsters = row.kind === 'ward' ? awake : all;
    if (!monsters.some(a => alive(a) && Math.hypot(a.x - p.x, a.y - p.y) <= row.radius)) continue;
    const reach = row.burst ?? row.radius;
    for (const a of monsters) {
      if (!alive(a) || Math.hypot(a.x - p.x, a.y - p.y) > reach) continue;
      for (const fx of row.effects) landEffect(world, events, fx, { id: p.id, team: 'town' }, { kind: 'actor', id: a.id }, a.x, a.y);
    }
    p.charges--; p.cd = row.every;
    events.push({ type: 'defense-fired', id: p.id, ward: row.id, x: p.x, y: p.y, left: p.charges });
    if (p.charges <= 0) {
      d.placed.splice(i, 1);
      events.push({ type: 'defense-spent', id: p.id, ward: row.id, x: p.x, y: p.y });
    }
  }
}

/** Take a villager off the map and into the inn. */
function shelter(world: World, events: GameEvent[], a: Actor): void {
  const list = townActors(world), i = list.indexOf(a);
  if (i < 0) return;
  list.splice(i, 1);
  world.defense.sheltered.push(a);
  events.push({ type: 'villager-sheltered', villager: a.id, x: a.x, y: a.y });
}

/** Between the bell and the night: every villager walks to the inn's door and goes in. Nobody watching, they are simply inside. */
function stepShelter(world: World, events: GameEvent[]): void {
  const d = world.defense;
  const out = townActors(world).filter(a => a.kind === 'villager' && alive(a));
  if (d.bellDay !== world.time.day) { d.bellDay = world.time.day; events.push({ type: 'bell-rang', day: world.time.day }); }
  for (const a of out) {
    if (world.mage.area !== TOWN || Math.hypot(a.x - DOORS.inn.x, a.y - DOORS.inn.y) <= 14) { shelter(world, events, a); continue; }
    const next = wayToInn(world, a.x, a.y) ?? DOORS.inn;
    const dx = next.x - a.x, dy = next.y - a.y, len = Math.hypot(dx, dy) || 1, s = Math.min(len, VILLAGER_SPEED / STEP_HZ);
    // villagers pass each other, as on their own routes, and wait for anyone else
    const others = [world.mage, ...townActors(world).filter(o => o.kind !== 'villager')];
    a.t++;
    if (moveActor(town(), others, a, (dx / len) * s, (dy / len) * s)) {
      a.dir = DIRS[((Math.round(Math.atan2(dx, dy) / (Math.PI / 4)) % 8) + 8) % 8];
      setState(a, 'walk');
    } else setState(a, 'idle');
  }
}

/** Put the mage somewhere, stopping whatever he was doing. */
function bringMage(world: World, events: GameEvent[], x: number, y: number): void {
  const m = world.mage, from = m.area;
  m.area = TOWN;
  const at = roomNear(town(), x, y, m.feet, townActors(world), m);
  m.x = at.x; m.y = at.y;
  m.state = 'idle'; m.t = 0; m.casting = null; m.castSteps = 0; m.castQueued = false; m.using = null; m.vx = 0; m.vy = 0;
  world.spells.shots = [];
  world.monsters.spits = [];
  if (from !== TOWN) events.push({ type: 'area-changed', from, to: TOWN });
}

/** A barrier rises: it becomes an actor on the town's side, and anyone standing where it comes up is moved aside. */
function raise(world: World, events: GameEvent[], p: Placed): void {
  const row = wardRow(p.ward)!, list = townActors(world);
  if (list.some(a => a.id === p.id)) return;
  const wall = newActor({ id: p.id, kind: 'obstacle', team: 'town', row: 'barrier', x: p.x, y: p.y, maxHp: row.hp ?? 1, feet: feetOf(row) });
  list.push(wall);
  for (const a of [world.mage, ...list]) {
    if (a === wall || !alive(a) || a.kind === 'obstacle') continue;
    if (Math.abs(a.x - wall.x) >= a.feet.halfW + wall.feet.halfW || Math.abs(a.y - wall.y) >= a.feet.halfD + wall.feet.halfD) continue;
    const at = roomNear(town(), a.x, a.y, a.feet, [world.mage, ...list], a);
    a.x = at.x; a.y = at.y;
  }
  events.push({ type: 'barrier-raised', id: p.id, x: p.x, y: p.y });
}

function beginNight(world: World, events: GameEvent[]): void {
  const d = world.defense, list = townActors(world);
  // the mage is called to the square wherever he was, and everyone still outside is in
  if (world.mage.area !== TOWN) bringMage(world, events, town().start.x, town().start.y);
  for (const a of list.filter(a => a.kind === 'villager' && alive(a))) shelter(world, events, a);
  list.push(newActor({ id: INN_DOOR.id, kind: 'obstacle', team: 'town', row: 'inn-door', x: INN_DOOR.x, y: INN_DOOR.y, maxHp: DEFENSE.innHp, feet: { halfW: 12, halfD: 4 } }));
  d.night = { day: world.time.day, phase: 'fight', arrived: 0, wave: 0, queue: [], gap: 0, sent: 0, out: [], killed: 0, innHp: DEFENSE.innHp, after: 0, hurt: [], died: [] };
  events.push({ type: 'night-started', day: world.time.day });
  for (const p of d.placed) if (wardRow(p.ward)?.kind === 'barrier') raise(world, events, p);
}

function stepNight(world: World, events: GameEvent[], n: Night): void {
  const d = world.defense, list = townActors(world), m = world.mage;
  if (n.phase !== 'fight') {
    if (++n.after >= DEFENSE.after) endNight(world, events, n);
    return;
  }
  // a knockout on the night: he lies there longer, and wakes at the inn's door with part of his health
  const f = world.monsters.feel;
  if (isDown(world) && !d.wasDown) { f.down = DEFENSE.knockout; f.downFor = DEFENSE.knockout; }
  if (!isDown(world) && d.wasDown && m.hp > 0) {
    m.hp = Math.max(1, Math.round(m.maxHp * DEFENSE.wakeHp));
    const at = roomNear(town(), DOORS.inn.x, DOORS.inn.y + 14, m.feet, list, m);
    m.x = at.x; m.y = at.y;
  }

  // barriers that were broken since the last step
  for (let i = d.placed.length - 1; i >= 0; i--) {
    const p = d.placed[i];
    if (wardRow(p.ward)?.kind !== 'barrier' || list.some(a => a.id === p.id && alive(a))) continue;
    d.placed.splice(i, 1);
    events.push({ type: 'barrier-broken', id: p.id, x: p.x, y: p.y });
  }
  // who is left of the monsters sent
  const before = n.out.length;
  n.out = n.out.filter(id => list.some(a => a.id === id && alive(a)));
  n.killed += before - n.out.length;

  const door = list.find(a => a.id === INN_DOOR.id);
  n.innHp = door ? door.hp : 0;
  if (!door || !alive(door)) { lose(world, events, n); return; }

  // the groups whose time has come join the queue at their gates, and the queue walks in one at a time
  const since = world.time.minutes - DEFENSE.start;
  while (n.arrived < WAVES.length && WAVES[n.arrived].at <= since) {
    const w = WAVES[n.arrived++];
    if (w.wave > n.wave) { n.wave = w.wave; events.push({ type: 'wave-started', wave: w.wave, of: WAVE_COUNT }); }
    for (let i = 0; i < w.count; i++) n.queue.push({ monster: w.monster, gate: w.gate });
  }
  if (n.gap > 0) n.gap--;
  if (n.queue.length && n.gap === 0) {
    // one from each gate that has somebody waiting
    const gates = new Set<string>();
    n.queue = n.queue.filter(q => {
      if (gates.has(q.gate)) return true;
      gates.add(q.gate);
      const g = GATES[q.gate], id = `night:${++n.sent}`;
      const at = roomNear(town(), g.x, g.y, MONSTER_FEET, [m, ...list]);
      spawnMonster(world, TOWN, q.monster, id, at.x, at.y);
      const b = world.monsters.brains[id];
      b.march = true; b.home = { x: DOORS.inn.x, y: DOORS.inn.y };
      n.out.push(id);
      events.push({ type: 'monster-arrived', actor: id, row: q.monster, gate: q.gate, x: at.x, y: at.y });
      return false;
    });
    n.gap = DEFENSE.spawnGap;
  }

  const allIn = n.arrived >= WAVES.length && n.queue.length === 0;
  if ((allIn && n.out.length === 0) || world.time.minutes >= DEFENSE.end) win(world, events, n);
}

/** The inn held: the monsters still in town run, and the town pays its mage. */
function win(world: World, events: GameEvent[], n: Night): void {
  const list = townActors(world);
  n.phase = 'won';
  for (let i = list.length - 1; i >= 0; i--) {
    const a = list[i];
    if (!isNightMonster(a)) continue;
    list.splice(i, 1);
    delete world.monsters.brains[a.id];
    events.push({ type: 'monster-fled', actor: a.id, row: a.row, x: a.x, y: a.y });
  }
  world.monsters.spits = [];
  n.out = [];
  const door = list.find(a => a.id === INN_DOOR.id);
  if (door) n.innHp = door.hp;
  grant(world, events, DEFENSE.reward);
  for (const a of world.defense.sheltered) addFriendship(world, events, a.id, DEFENSE.rewardFriendship);
  events.push({ type: 'night-ended', day: n.day, result: 'won', killed: n.killed, innHp: n.innHp, reward: DEFENSE.reward, lostGold: 0, hurt: [], died: [] });
}

/** The door is down: everyone inside is hurt, the weakest may not live, and the monsters carry off part of the mage's gold. */
function lose(world: World, events: GameEvent[], n: Night): void {
  n.phase = 'lost';
  n.innHp = 0;
  for (const a of world.defense.sheltered) {
    if (!alive(a)) continue;
    a.hp = Math.max(0, a.hp - DEFENSE.lossHurt);
    if (alive(a)) n.hurt.push(a.id);
    else { n.died.push(a.id); events.push({ type: 'actor-died', actor: a.id, kind: 'villager', row: a.row, source: 'night', x: DOORS.inn.x, y: DOORS.inn.y }); }
  }
  const lostGold = Math.floor(world.progress.gold * DEFENSE.lossGold);
  world.progress.gold -= lostGold;
  events.push({ type: 'night-ended', day: n.day, result: 'lost', killed: n.killed, innHp: 0, reward: {}, lostGold, hurt: [...n.hurt], died: [...n.died] });
}

/** The morning after: everything the night put on the map comes off it, the villagers come out, and the day ends. */
function endNight(world: World, events: GameEvent[], n: Night): void {
  const d = world.defense, area = world.areas[TOWN];
  for (const a of area.actors) if (isNightMonster(a)) delete world.monsters.brains[a.id];
  area.actors = area.actors.filter(a => !isNightMonster(a) && !isDefenseActor(a));
  // barriers that were never broken sink back and wait for the next night; the living villagers come out
  for (const a of d.sheltered) if (alive(a)) { a.x = DOORS.inn.x; a.y = DOORS.inn.y; setState(a, 'idle'); area.actors.push(a); }
  d.sheltered = [];
  d.doneDay = n.day;
  d.last = n.phase === 'won' ? 'won' : 'lost';
  d.night = null;
  d.wasDown = false;
  const f = world.monsters.feel;
  f.down = 0; f.slow = 0; f.stop = 0;
  endDay(world, events, d.last === 'won' ? 'defended' : 'overrun');
}
