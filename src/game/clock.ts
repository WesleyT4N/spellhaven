import type { World } from './world';

/** Steps per second. The game advances in fixed steps so it plays the same at any frame rate. */
export const STEP_HZ = 60;

/** Game minutes since the first midnight. It only ever goes up, through nights and late wakes, so times can be compared. */
export const gameMinutes = (world: World): number => (world.time.day - 1) * 24 * 60 + world.time.minutes;
