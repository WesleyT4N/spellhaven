// Making, setting down and taking back the three defenses, and a barrier rising out of the ground. A defense is an
// item in the pack until it is placed; placed, it is a row in world.defense.placed.
import { alive, newActor, vecOf } from '../actors';
import { canStand, exitAt, roomNear, terrainAtPx, TILE as TILE_PX } from '../area';
import { DOORS } from '../areas/town';
import { addItem, countItem, heldItem, removeItem } from '../bag';
import { wardRow, type WardRow } from '../data/wards';
import { GATES } from '../data/waves';
import type { GameEvent, RefuseReason } from '../events';
import type { Intent } from '../intent';
import { unlocked } from '../progress';
import { noteDeed } from '../requests';
import type { World } from '../world';
import { DEFENSE, DEFENSES_UNLOCK, feetOf, fighting, TOWN, town, townActors, type Placed } from './state';
import { must } from '../../must';

/** Where a defense would go if the mage placed it now, and whether it can go there. */
export function placeSpot(world: World, row: WardRow): { x: number; y: number; ok: boolean } {
  const m = world.mage, v = vecOf(m.dir), area = town(), feet = feetOf(row, world.defense.turn);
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
  // (the whole square is checked for water and exits, however a barrier is turned, since it rises out of all of it)
  for (let dy = -half + 2; dy <= half - 2; dy += (half - 2) / row.size) for (let dx = -half + 2; dx <= half - 2; dx += (half - 2) / row.size) spots.push({ x: x + dx, y: y + dy });
  let ok = m.area === TOWN && canStand(area, x, y, feet, row.kind === 'barrier' && fighting(world) ? [m, ...townActors(world)] : [])
    && spots.every(p => terrainAtPx(area, p.x, p.y) !== 'water' && !exitAt(area, p.x, p.y))
    && Math.hypot(x - DOORS.inn.x, y - DOORS.inn.y) >= DEFENSE.doorClear + feet.halfW;
  for (const p of world.defense.placed) {
    // no two defenses share a square, however a barrier in either is turned
    const other = must(wardRow(p.ward), `the ward ${p.ward}`).size * TILE_PX / 2;
    if (Math.abs(x - p.x) < half + other && Math.abs(y - p.y) < half + other) ok = false;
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
export function make(world: World, events: GameEvent[], ward: string): void {
  const no = makeRefusal(world, ward);
  if (no) { events.push({ type: 'act-refused', act: 'make', reason: no }); return; }
  const row = must(wardRow(ward), `the ward ${ward}`);
  for (const c of row.cost) removeItem(world.bag, c.item, c.count);
  addItem(world.bag, row.id, 1);
  events.push({ type: 'defense-made', ward: row.id });
}

export function place(world: World, events: GameEvent[], ward: string): void {
  const no = placeRefusal(world, ward);
  if (no) { events.push({ type: 'act-refused', act: 'place', reason: no }); return; }
  const row = must(wardRow(ward), `the ward ${ward}`), d = world.defense, at = placeSpot(world, row);
  removeItem(world.bag, row.id, 1);
  const p: Placed = { id: `ward:${++d.made}`, ward: row.id, x: at.x, y: at.y, charges: row.charges, cd: 0 };
  if (row.kind === 'barrier' && d.turn) p.turn = d.turn;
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
    const feet = feetOf(must(wardRow(p.ward), `the ward ${p.ward}`), p.turn);
    const d = Math.hypot(Math.max(0, Math.abs(p.x - m.x) - feet.halfW), Math.max(0, Math.abs(p.y - m.y) - feet.halfD));
    if (d <= bestD) { best = p; bestD = d; }
  }
  return best;
}

/**
 * The aim lock key with a barrier in hand turns it: the next one set down runs the other way. stepWorld calls this
 * before the mage's own step, and takes the press away from the aim lock.
 */
export function turnHeld(world: World, intent: Intent, events: GameEvent[]): boolean {
  if (!intent.lock || !holdsBarrier(world)) return false;
  const d = world.defense;
  if (d.turn) delete d.turn; else d.turn = 1;
  events.push({ type: 'defense-turned', turn: d.turn ?? 0 });
  return true;
}
/** Is the thing in his hand a barrier he could set down here? */
export const holdsBarrier = (world: World): boolean =>
  world.mage.area === TOWN && unlocked(world, DEFENSES_UNLOCK) && wardRow(heldItem(world) ?? '')?.kind === 'barrier';

/**
 * The interact key reached nothing else: if a defense is beside him, he picks it up. stepWorld calls this after
 * stepInteract. Silent when there is none in reach.
 */
export function pickUpDefense(world: World, intent: Intent, events: GameEvent[]): void {
  if (!intent.interact || world.mage.state === 'cast' || events.some(e => e.type === 'interact') || !liftable(world)) return;
  lift(world, events);
}

/** Take a defense back. One that has not fired goes back in the pack; a barrier cannot be taken back while it stands raised. */
export function lift(world: World, events: GameEvent[]): void {
  const p = liftable(world), d = world.defense;
  if (!p) { events.push({ type: 'act-refused', act: 'lift', reason: 'far' }); return; }
  const row = must(wardRow(p.ward), `the ward ${p.ward}`);
  if (row.kind === 'barrier' && townActors(world).some(a => a.id === p.id)) { events.push({ type: 'act-refused', act: 'lift', reason: 'busy' }); return; }
  d.placed.splice(d.placed.indexOf(p), 1);
  const whole = p.charges === row.charges;
  if (whole) addItem(world.bag, row.id, 1);
  events.push({ type: 'defense-lifted', id: p.id, ward: row.id, x: p.x, y: p.y, refund: whole });
}

/** A barrier rises: it becomes an actor on the town's side, and anyone standing where it comes up is moved aside. */
export function raise(world: World, events: GameEvent[], p: Placed): void {
  const row = must(wardRow(p.ward), `the ward ${p.ward}`), list = townActors(world);
  if (list.some(a => a.id === p.id)) return;
  const wall = newActor({ id: p.id, kind: 'obstacle', team: 'town', row: 'barrier', x: p.x, y: p.y, maxHp: row.hp ?? 1, feet: feetOf(row, p.turn) });
  list.push(wall);
  for (const a of [world.mage, ...list]) {
    if (a === wall || !alive(a) || a.kind === 'obstacle') continue;
    if (Math.abs(a.x - wall.x) >= a.feet.halfW + wall.feet.halfW || Math.abs(a.y - wall.y) >= a.feet.halfD + wall.feet.halfD) continue;
    const at = roomNear(town(), a.x, a.y, a.feet, [world.mage, ...list], a);
    a.x = at.x; a.y = at.y;
  }
  events.push({ type: 'barrier-raised', id: p.id, x: p.x, y: p.y });
}
