// Seeded random numbers. The generator's whole state is one number kept in the World, so a saved game plays out
// the same way after loading and a test can replay a day. Rules must never call Math.random.
import { must } from '../must';

export interface Rng { s: number }

export const newRng = (seed: number): Rng => ({ s: seed >>> 0 });

/** The next number in [0, 1). (mulberry32) */
export function rand(r: Rng): number {
  r.s = (r.s + 0x6D2B79F5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** A whole number in [0, n). */
export const randInt = (r: Rng, n: number): number => Math.floor(rand(r) * n);

/** One item of a list (the list must not be empty). */
export const pick = <T>(r: Rng, list: readonly T[]): T => must(list[randInt(r, list.length)], 'an item of an empty list');
