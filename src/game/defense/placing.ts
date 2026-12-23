// Making, setting down and taking back the three defenses, and a barrier rising out of the ground. A defense is an
// item in the pack until it is placed; placed, it is a row in world.defense.placed. They stand in the town, which keeps them from day to
// day, and in the mine, where a barrier is up at once and whatever was not used comes back into the pack as he leaves the floor (`packUp`).
import { alive, newActor, vecOf, type Actor } from '../actors';
import { canStand, exitAt, roomNear, terrainAtPx, TILE as TILE_PX } from '../area';
import { DOORS } from '../areas/town';
import { addItem, countItem, removeItem } from '../bag';
import { wardRow, type WardRow } from '../data/wards';
import { GATES } from '../data/waves';
import type { GameEvent, RefuseReason } from '../events';
import type { Intent } from '../intent';
import { areaIn, stateIn } from '../here';
import { unlocked } from '../progress';
import { noteDeed } from '../requests';
import type { World } from '../world';
import { areaOfPlaced, DEFENSE, DEFENSES_UNLOCK, feetOf, placedHere, risesNow, TOWN, wardsHere, type Placed } from './state';
import { must } from '../../must';

/** Everybody and everything standing where this defense does. */
const actorsBy = (world: World, p: Placed): Actor[] => stateIn(world, areaOfPlaced(p)).actors;

/** Where a defense would go if the mage placed it now, and whether it can go there. */
export function placeSpot(world: World, row: WardRow): { x: number; y: number; ok: boolean } {
  const m = world.mage, v = vecOf(m.dir), area = areaIn(world, m.area), feet = feetOf(row);
  // it snaps to the tile grid: a block of whole tiles that starts at the tile next to the one he stands on, the way
  // he faces, and lines up with the nearest tile edge across that
  const half = row.size * TILE_PX / 2;
  const snap = (at: number, step: number): number => {
    const tile = Math.floor(at / TILE_PX);
    return step > 0 ? (tile + 1) * TILE_PX + half : step < 0 ? tile * TILE_PX - half : Math.round(at / TILE_PX) * TILE_PX + (row.size % 2 ? TILE_PX / 2 : 0);
  };
  const x = snap(m.x, Math.sign(Math.round(v.x * 2))), y = snap(m.y, Math.sign(Math.round(v.y * 2)));
  // the whole square must be clear ground: no prop, no water, no exit, not on the inn's doorstep, not on another defense.
  // A barrier asked for in the middle of the fight, or in the mine, rises at once, so nobody may be standing there either
  const spots: Array<{ x: number; y: number }> = [];
  for (let dy = -feet.halfD; dy <= feet.halfD; dy += feet.halfD / row.size) for (let dx = -feet.halfW; dx <= feet.halfW; dx += feet.halfW / row.size) spots.push({ x: x + dx, y: y + dy });
  let ok = wardsHere(world) && canStand(area, x, y, feet, row.kind === 'barrier' && risesNow(world) ? [m, ...stateIn(world, m.area).actors] : [])
    && spots.every(p => terrainAtPx(area, p.x, p.y) !== 'water' && !exitAt(area, p.x, p.y))
    && (m.area !== TOWN || Math.hypot(x - DOORS.inn.x, y - DOORS.inn.y) >= DEFENSE.doorClear + feet.halfW);
  for (const p of placedHere(world)) {
    const other = feetOf(must(wardRow(p.ward), `the ward ${p.ward}`));
    if (Math.abs(x - p.x) < feet.halfW + other.halfW + 4 && Math.abs(y - p.y) < feet.halfD + other.halfD + 4) ok = false;
  }
  return { x, y, ok };
}

/** Why the mage cannot place this defense now, or null if he can. */
export function placeRefusal(world: World, ward: string): RefuseReason | null {
  const row = wardRow(ward), m = world.mage;
  if (!row) return 'unknown';
  if (!unlocked(world, DEFENSES_UNLOCK)) return 'locked';
  if (!wardsHere(world)) return m.area === TOWN ? 'safe' : 'far';
  if (m.state === 'cast' || m.state === 'use' || m.hp <= 0) return 'busy';
  if (placedHere(world).length >= DEFENSE.maxPlaced) return 'full';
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
  const p: Placed = { id: `ward:${++d.made}`, ...(world.mage.area === TOWN ? {} : { area: world.mage.area }), ward: row.id, x: at.x, y: at.y, charges: row.charges, cd: 0 };
  d.placed.push(p);
  events.push({ type: 'defense-placed', id: p.id, ward: row.id, x: p.x, y: p.y });
  if (!p.area) for (const [id, g] of Object.entries(GATES)) if (Math.hypot(p.x - g.x, p.y - g.y) <= DEFENSE.gateNear) noteDeed(world, `ward-${id}-gate`);
  if (row.kind === 'barrier' && risesNow(world)) raise(world, events, p);
}

/** The placed defense the mage could take back: the nearest whose ground is within reach. */
export function liftable(world: World): Placed | null {
  const m = world.mage;
  let best: Placed | null = null, bestD: number = DEFENSE.liftReach;
  for (const p of placedHere(world)) {
    const feet = feetOf(must(wardRow(p.ward), `the ward ${p.ward}`));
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

/** Has nothing been used of it: no charge gone, and for a barrier that stands, no blow taken? */
const whole = (world: World, p: Placed, row: WardRow): boolean => { const up = actorsBy(world, p).find(a => a.id === p.id); return p.charges === row.charges && (!up || up.hp >= up.maxHp); };
/** It is gone from where it stood, and what stood up of it. */
function clear(world: World, p: Placed): void {
  const d = world.defense, state = stateIn(world, areaOfPlaced(p));
  d.placed.splice(d.placed.indexOf(p), 1);
  state.actors = state.actors.filter(a => a.id !== p.id);
}

/** Take a defense back. One that has not been used goes back in the pack; a barrier cannot be taken back in the town while it stands raised. */
export function lift(world: World, events: GameEvent[]): void {
  const p = liftable(world);
  if (!p) { events.push({ type: 'act-refused', act: 'lift', reason: 'far' }); return; }
  const row = must(wardRow(p.ward), `the ward ${p.ward}`);
  if (!p.area && row.kind === 'barrier' && actorsBy(world, p).some(a => a.id === p.id)) { events.push({ type: 'act-refused', act: 'lift', reason: 'busy' }); return; }
  const refund = whole(world, p, row);
  clear(world, p);
  if (refund) addItem(world.bag, row.id, 1);
  events.push({ type: 'defense-lifted', id: p.id, ward: row.id, x: p.x, y: p.y, refund });
}

/** Every defense in an area comes down at once: what was not used is back in his pack, the rest is gone. */
export function packUp(world: World, area: string): void {
  for (const p of world.defense.placed.filter(o => areaOfPlaced(o) === area)) {
    const row = wardRow(p.ward), refund = row !== undefined && whole(world, p, row);
    clear(world, p);
    if (refund) addItem(world.bag, row.id, 1);
  }
}

/** The barriers in the mine that were broken through since the last step (the night sees to the town's, night.ts). */
export function stepBroken(world: World, events: GameEvent[]): void {
  for (const p of placedHere(world)) {
    if (!p.area || wardRow(p.ward)?.kind !== 'barrier' || actorsBy(world, p).some(a => a.id === p.id && alive(a))) continue;
    clear(world, p);
    events.push({ type: 'barrier-broken', id: p.id, x: p.x, y: p.y });
  }
}

/** A barrier rises: it becomes an actor on the mage's side, and anyone standing where it comes up is moved aside. */
export function raise(world: World, events: GameEvent[], p: Placed): void {
  const row = must(wardRow(p.ward), `the ward ${p.ward}`), list = actorsBy(world, p);
  if (list.some(a => a.id === p.id)) return;
  const wall = newActor({ id: p.id, kind: 'obstacle', team: 'town', row: 'barrier', x: p.x, y: p.y, maxHp: row.hp ?? 1, feet: feetOf(row) });
  list.push(wall);
  for (const a of [world.mage, ...list]) {
    if (a === wall || !alive(a) || a.kind === 'obstacle') continue;
    if (Math.abs(a.x - wall.x) >= a.feet.halfW + wall.feet.halfW || Math.abs(a.y - wall.y) >= a.feet.halfD + wall.feet.halfD) continue;
    const at = roomNear(areaIn(world, areaOfPlaced(p)), a.x, a.y, a.feet, [world.mage, ...list], a);
    a.x = at.x; a.y = at.y;
  }
  events.push({ type: 'barrier-raised', id: p.id, x: p.x, y: p.y });
}
