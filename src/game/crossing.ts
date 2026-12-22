// The mage's way through an exit, counted in `world.crossing`: up or down the exit's stairs first, if it has any, and
// then a moment in which the screen closes on him. The world stands still all the while and he keeps his place in it
// (world.ts, `stepExits` and `stepCrossing`): where he is on the stairs is worked out here from the count alone.
import type { Dir } from './actors';
import { exitAt, type Exit, type Stairs } from './area';
import { areaHere } from './here';
import type { World } from './world';

/** How many steps the screen takes to close on him, once any stairs are behind him, before he is in the other area. */
export const CROSS_STEPS = 34;
/** Steps to walk from where he stepped onto the exit to the first stair, and from each stair to the next. */
const WALK_ON = 12, PER_STAIR = 5;

const climbSteps = (s: Stairs): number => WALK_ON + PER_STAIR * (s.steps - 1);
/** How many steps the whole way through an exit takes. */
export const crossSteps = (exit: Exit): number => CROSS_STEPS + (exit.stairs ? climbSteps(exit.stairs) : 0);

/** The mage on an exit's stairs. */
export interface OnStairs {
  /** The point of the map he is over, and how far above the floor his feet are (below 0 on the way down). */
  x: number; y: number; h: number;
  dir: Dir;
  /** Steps since he began, and whether he is still walking (he stands on the last stair while the screen closes). */
  t: number; walking: boolean;
  /** He puts a foot down on a stair on this step. */
  footfall: boolean;
}

const part = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };

/** Where the mage is on the stairs of the exit he is leaving by, or null when he is on none. */
export function onStairs(world: World): OnStairs | null {
  if (world.crossing <= 0) return null;
  const m = world.mage, exit = exitAt(areaHere(world), m.x, m.y), s = exit?.stairs;
  if (!exit || !s) return null;
  const last = climbSteps(s), t = Math.max(0, Math.min(last, crossSteps(exit) - world.crossing));
  const dir = s.run < 0 ? 'north' : 'south', walking = world.crossing > CROSS_STEPS;
  // the edge between two stairs is halfway from one to the next: a foot is up before it on the way up, and comes down after it on the way down
  const over = (k: number): number => s.rise * part(s.rise > 0 ? k * 2 : k * 2 - 1);
  if (t < WALK_ON) {
    const k = t / WALK_ON;
    return { x: m.x + (s.x - m.x) * k, y: m.y + (s.y - m.y) * k, h: s.rise * part(k * 2 - 1), dir, t, walking, footfall: false };
  }
  const p = (t - WALK_ON) / PER_STAIR, i = Math.floor(p);
  return { x: s.x, y: s.y + p * s.run, h: s.rise * (i + 1) + over(p - i), dir, t, walking, footfall: walking && i % 2 === 0 && p === i };
}
