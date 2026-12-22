// Drops: things taken from the world land on the ground before they reach the bag. A monster's drop, a felled
// tree's wood, what a gathering spot or a garden plot gives: each is spilled as a few pieces that pop out, arc
// through the air and bounce to rest on the ground. Once a piece has landed and settled, walking within PULL of it
// makes it fly to the mage, and when it reaches him it is paid out through grant() like any other reward.
//
// Everything here is rules: where a piece is, how high and how fast is World data, moved only by stepDrops with
// the world's own rng, so a test and the game always agree. The play scene only draws what it finds here.
//
// Pieces stay where they fell when the mage leaves the area (only the area he is in is stepped), and every piece
// left on the ground is swept away when a new day starts (a boss's heart goes into the bag instead).
import { canStand, type Area } from './area';
import { areaIn } from './here';
import type { Feet } from './actors';
import { HOME } from './bag';
import type { GameEvent } from './events';
import { grant } from './progress';
import { itemRow } from './data/items';
import { rand } from './rng';
import type { World } from './world';

export interface Drop {
  /** Unique within the World (DropsState.next). */
  id: number;
  area: string;
  /** An item id of data/items.ts, and how many of it this piece is worth. */
  item: string;
  count: number;
  /** Where it is over the ground, in map pixels, and how high above it. */
  x: number; y: number; h: number;
  /** Its speed: along the ground (vx, vy) and up (vh), in pixels a step. */
  vx: number; vy: number; vh: number;
  /** Steps since it popped out. Below 0 it is still to come (a felled tree's wood waits for the crown to land): it is not seen and does not move. */
  t: number;
  /** Times it has touched the ground. It can be pulled once it has landed and SETTLE steps have passed. */
  bounces: number;
  /** Steps it has been flying to the mage, 0 while it is not. It never stops once it has started. */
  flying: number;
}

export interface DropsState {
  list: Drop[];
  next: number;
}
export const newDrops = (): DropsState => ({ list: [], next: 1 });

/** Pull per step, in pixels a step squared. */
export const GRAVITY = 0.32;
/** Placeholder: how close (map pixels, about a tile and a half) the mage must come before a piece flies to him. */
export const PULL = 48;
/** A piece flies to the mage only once it has been out this many steps (and has landed), so its landing is seen. */
export const SETTLE = 30;
/** How close (map pixels) a flying piece must come to the mage to go into the bag. */
export const CATCH = 6;
/** How high on the mage (pixels above his feet) a flying piece aims for: about his satchel. */
export const AIM_H = 14;
/** How fast a flying piece starts, how much faster it gets each step, and the fastest it goes. */
export const FLY_START = 1.2, FLY_GAIN = 0.4, FLY_MAX = 7;
/** Most pieces one spill makes. A bigger count is shared out between them. */
export const MAX_PIECES = 4;
/** How far from where it was spilled a piece comes down (map pixels), nearest and farthest. */
export const LAND_NEAR = 8, LAND_FAR = 22;
/** A bounce keeps this much of the speed it landed with, up and along. Below REST it stops bouncing. */
export const BOUNCE_UP = 0.38, BOUNCE_ALONG = 0.5, REST = 0.9;
/** What a piece takes up on the ground when it lands: it cannot come to rest inside a wall, a trunk or water. */
export const PIECE_FEET: Feet = { halfW: 3, halfD: 2 };

/**
 * Spill `count` of an item at (x, y) in the mage's area: up to MAX_PIECES pieces that pop out and land around it.
 * With `from` (where the one taking it stands, right beside it) they fan out on the far side, so they land where they
 * can be seen rather than under his feet, and then fly back to him. With `delay` they pop out that many steps later.
 */
export function spill(world: World, events: GameEvent[], item: string, count: number, x: number, y: number, from?: { x: number; y: number }, delay = 0): void {
  if (count <= 0) return;
  const area = world.mage.area, pieces = Math.min(count, MAX_PIECES);
  const lean = from && Math.hypot(from.x - x, from.y - y) > 1 ? Math.atan2(y - from.y, x - from.x) : null;
  const airSteps = (vh: number): number => 2 * vh / GRAVITY;
  for (let i = 0; i < pieces; i++) {
    // the count shared as evenly as it goes, the first pieces taking what is left over
    const n = Math.floor(count / pieces) + (i < count % pieces ? 1 : 0);
    // the pieces spread round evenly, each nudged a little, so two never fall on the same spot
    const turn = lean === null ? (i / pieces + rand(world.rng) * 0.5 / pieces) * Math.PI * 2 : lean + (i - (pieces - 1) / 2) * 0.9 + (rand(world.rng) - 0.5) * 0.5;
    const dist = LAND_NEAR + rand(world.rng) * (LAND_FAR - LAND_NEAR);
    const vh = 3 + rand(world.rng) * 1.2, air = airSteps(vh);
    world.drops.list.push({
      id: world.drops.next++, area, item, count: n, x, y, h: 6,
      vx: Math.cos(turn) * dist / air, vy: Math.sin(turn) * dist / air, vh, t: -Math.max(0, Math.round(delay)), bounces: 0, flying: 0,
    });
  }
  events.push({ type: 'dropped', item, count, x, y });
}

/** The pieces lying in (or flying about) an area. */
export const dropsIn = (world: World, area: string): Drop[] => world.drops.list.filter(d => d.area === area);

/** Can this piece fly to the mage yet: it has landed, it has been out long enough, and he is up and close by. */
export function canPull(world: World, d: Drop): boolean {
  const m = world.mage;
  return d.flying === 0 && d.bounces > 0 && d.t >= SETTLE && m.hp > 0 && d.area === m.area && Math.hypot(d.x - m.x, d.y - m.y) <= PULL;
}

/** Move a piece along the ground by (dx, dy), one axis at a time, stopping that way at anything it could not rest on. */
function slide(a: Area, d: Drop, dx: number, dy: number): void {
  // spilled from inside something (a monster on the edge of a pond): let it get out
  const free = (x: number, y: number): boolean => canStand(a, x, y, PIECE_FEET) || !canStand(a, d.x, d.y, PIECE_FEET);
  if (dx) { if (free(d.x + dx, d.y)) d.x += dx; else d.vx = 0; }
  if (dy) { if (free(d.x, d.y + dy)) d.y += dy; else d.vy = 0; }
}

/** The nearest spot to (x, y) a piece can rest on, looking out ring by ring as far as PULL; (x, y) itself if nothing is free. */
export function restSpot(a: Area, x: number, y: number): { x: number; y: number } {
  if (canStand(a, x, y, PIECE_FEET)) return { x, y };
  for (let r = 4; r <= PULL; r += 4) {
    for (let k = 0; k < 16; k++) {
      const turn = k / 16 * Math.PI * 2, px = x + Math.cos(turn) * r, py = y + Math.sin(turn) * r;
      if (canStand(a, px, py, PIECE_FEET)) return { x: px, y: py };
    }
  }
  return { x, y };
}

/**
 * Called once per step by stepWorld, after everything that spills (monsters, gathering, the garden, wood cutting):
 * the pieces in the mage's area fall, bounce and settle; settled ones near him fly to him; the ones that reach him
 * go into the bag. A new day sweeps away what was left on the ground, but for what the store would not even take (`keep`): that goes into the bag.
 */
export function stepDrops(world: World, events: GameEvent[]): void {
  const s = world.drops;
  if (s.list.length && events.some(e => e.type === 'day-started')) {
    // (what cannot be had again, such as a boss's heart, is his all the same)
    const kept = s.list.filter(d => itemRow(d.item)?.keep);
    s.list = [];
    if (kept.length) grant(world, events, { items: kept.map(d => ({ item: d.item, count: d.count })) });
    return;
  }
  const m = world.mage, here = m.area, area = areaIn(world, here); // with the tide where it is, so nothing settles in the sea
  const caught: Drop[] = [];
  for (const d of s.list) {
    if (d.area !== here) continue;
    if (d.t++ < 0) continue; // not out yet
    if (canPull(world, d)) { d.flying = 1; events.push({ type: 'drop-pulled', id: d.id, item: d.item, x: d.x, y: d.y }); }
    if (d.flying > 0) {
      // straight at him, faster every step, rising to his satchel: walls do not stop it, it is already his
      const speed = Math.min(FLY_MAX, FLY_START + FLY_GAIN * (d.flying++ - 1));
      const dx = m.x - d.x, dy = m.y - d.y, far = Math.hypot(dx, dy);
      if (far <= Math.max(CATCH, speed)) { d.x = m.x; d.y = m.y; caught.push(d); continue; }
      d.x += dx / far * speed; d.y += dy / far * speed;
      d.h += (AIM_H - d.h) * 0.25;
      continue;
    }
    if (d.h <= 0 && d.vh === 0) continue; // at rest
    d.vh -= GRAVITY;
    slide(area, d, d.vx, d.vy);
    d.h += d.vh;
    if (d.h > 0) continue;
    // it touched the ground: bounce, or come to rest
    d.h = 0;
    d.bounces++;
    events.push({ type: 'drop-landed', id: d.id, item: d.item, x: d.x, y: d.y, bounce: d.bounces });
    const up = -d.vh * BOUNCE_UP;
    if (up < REST) {
      d.vh = 0; d.vx = 0; d.vy = 0;
      // spilled inside something it never got out of (a trunk, the map's edge): it rolls out to the nearest free ground
      const spot = restSpot(area, d.x, d.y);
      d.x = spot.x; d.y = spot.y;
    }
    else { d.vh = up; d.vx *= BOUNCE_ALONG; d.vy *= BOUNCE_ALONG; }
  }
  if (!caught.length) return;
  // the ones that reached him go into the bag, in the order they were spilled
  for (const d of caught) {
    grant(world, events, { items: [{ item: d.item, count: d.count }] });
    if (here !== HOME) world.bag.trip[d.item] = (world.bag.trip[d.item] ?? 0) + d.count;
    events.push({ type: 'drop-collected', id: d.id, item: d.item, count: d.count, x: m.x, y: m.y });
  }
  s.list = s.list.filter(d => !caught.includes(d));
}
