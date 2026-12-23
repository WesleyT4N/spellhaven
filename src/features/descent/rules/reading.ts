// How far the way down is, for the maps, the game's tables and the scenes: plain readers that import no system, so the
// tables they are read by can load first.
import type { World } from '../../../game/world';
import { CAMP_SPELL, SEAL_MENDED, WAVES, type Trial, type Wave } from './tables';

export interface DescentState {
  /** He has been told that the light reaches the seal. */
  told: boolean;
  /** The seal is open, for good. */
  open: boolean;
  /** The trials that have given way, for good, and whether the gallery's fight is won. */
  solved: Trial[]; won: boolean;
  /** He came down the old stair and has not been back up since. */
  below: boolean;
  /** The gallery's fight: 0 while there is none, else the wave that is on or about to come, from 1. */
  wave: number;
  /** Steps until that wave comes, 0 once it is here. */
  rest: number;
}

export const newDescent = (): DescentState => ({ told: false, open: false, solved: [], won: false, below: false, wave: 0, rest: 0 });

/** The light on the spire reaches her mended seal, which waits to be opened. */
export const wayShines = (world: World): boolean => world.floors.light && !world.descent.open && world.story.done.includes(SEAL_MENDED);
export const isSolved = (world: World, trial: Trial): boolean => world.descent.solved.includes(trial);
/** The slab in the camp is up: he has finished her spell. */
export const campOpen = (world: World): boolean => world.story.done.includes(CAMP_SPELL);
/** The wave the gallery's stones show: the one that is on, the first before the fight, and none once it is won. */
export const waveShown = (world: World): Wave | null => (world.descent.won ? null : WAVES[Math.max(1, world.descent.wave) - 1] ?? null);
