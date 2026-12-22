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
  /** How much of the way he has behind him, 0 to 1, and how high above the floor its end is (below 0 on the way down). */
  way: number; end: number;
  dir: Dir;
  /** Steps since he began, and whether he is still walking (he stands on the last stair while the screen closes). */
  t: number; walking: boolean;
  /** He puts a foot down on a stair on this step. */
  footfall: boolean;
}

/** Where the mage is on the stairs of the exit he is leaving by, or null when he is on none. */
export function onStairs(world: World): OnStairs | null {
  if (world.crossing <= 0) return null;
  const m = world.mage, exit = exitAt(areaHere(world), m.x, m.y), s = exit?.stairs;
  if (!exit || !s) return null;
  const last = climbSteps(s), t = Math.max(0, Math.min(last, crossSteps(exit) - world.crossing));
  const dir = s.run < 0 ? 'north' : 'south', walking = world.crossing > CROSS_STEPS;
  // he goes up and down on one even slope, not in a hop for each stair, which at this pace would only look like shaking. The slope
  // is the line along the stairs' front edges, halfway from one stair to the next, so no edge ever covers his feet
  const end = s.rise * s.steps, slope = (p: number): number => (s.rise > 0 ? Math.min(end, s.rise * (p + 1.5)) : s.rise * (p + 0.5));
  if (t < WALK_ON) {
    const k = t / WALK_ON;
    return { x: m.x + (s.x - m.x) * k, y: m.y + (s.y - m.y) * k, h: slope(0) * Math.max(0, k * 2 - 1), way: t / last, end, dir, t, walking, footfall: false };
  }
  const p = (t - WALK_ON) / PER_STAIR;
  return { x: s.x, y: s.y + p * s.run, h: slope(p), way: t / last, end, dir, t, walking, footfall: walking && p % 2 === 0 };
}
