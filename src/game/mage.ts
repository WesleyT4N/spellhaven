// The player's mage: where he is, which way he faces and what he is doing. Pure rules, stepped at a fixed rate
// with one Intent per step; drawing lives in src/scenes/town.ts.
import { canStand, START } from './town';

/** Steps per second. The game advances in fixed steps so it plays the same at any frame rate. */
export const STEP_HZ = 60;

export const DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'] as const;
export type Dir = typeof DIRS[number];

/** What the player asks for this step: a walk direction (each axis -1, 0 or 1) and whether cast was pressed. */
export interface Intent { x: number; y: number; cast: boolean }

export interface Mage {
  x: number; y: number;
  dir: Dir;
  state: 'idle' | 'walk' | 'cast';
  /** Steps spent in the current state (picks the animation frame). */
  t: number;
}

/** Walking speed in map pixels per second. Placeholder until movement is tuned. */
export const WALK_SPEED = 96;
/** How long a cast roots the mage, in steps: the 6-frame cast clip at 10 fps. */
export const CAST_STEPS = 36;

export const newMage = (): Mage => ({ x: START.x, y: START.y, dir: 'south', state: 'idle', t: 0 });

/** The facing for a walk direction (screen axes: +x east, +y south). */
export function dirOf(x: number, y: number): Dir | null {
  if (!x && !y) return null;
  const ns = y > 0 ? 'south' : y < 0 ? 'north' : '', ew = x > 0 ? 'east' : x < 0 ? 'west' : '';
  return (ns && ew ? `${ns}-${ew}` : ns || ew) as Dir;
}

/** Advance the mage one step. */
export function stepMage(m: Mage, intent: Intent): void {
  m.t++;
  if (m.state === 'cast') {
    // casting roots the mage until the clip ends (the design's cast-time risk)
    if (m.t < CAST_STEPS) return;
    m.state = 'idle'; m.t = 0;
  }
  if (intent.cast) { m.state = 'cast'; m.t = 0; return; }
  const dir = dirOf(intent.x, intent.y);
  if (!dir) {
    if (m.state !== 'idle') { m.state = 'idle'; m.t = 0; }
    return;
  }
  if (m.state !== 'walk') { m.state = 'walk'; m.t = 0; }
  m.dir = dir;
  // diagonal steps cover the same ground per second as straight ones
  const len = Math.hypot(intent.x, intent.y);
  const dx = (intent.x / len) * WALK_SPEED / STEP_HZ, dy = (intent.y / len) * WALK_SPEED / STEP_HZ;
  // one axis at a time, so the mage slides along walls instead of sticking to them
  if (dx && canStand(m.x + dx, m.y)) m.x += dx;
  if (dy && canStand(m.x, m.y + dy)) m.y += dy;
}
