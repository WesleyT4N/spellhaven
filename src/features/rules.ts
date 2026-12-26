// The rules every feature brings (see kinds.ts), for world.ts: its slot in the World, its steps, its arrivals and how a new game
// starts it. A new feature adds its slot to FeatureSlots and `newSlots`, and itself to RULES. The order of RULES is the
// order they step in.
import type { Exit } from '../game/area';
import type { GameEvent } from '../game/events';
import type { Intent } from '../game/intent';
import type { World } from '../game/world';
import { descentRules } from './descent/rules/descent';
import { newDescent, type DescentState } from './descent/rules/reading';
import { growingRules, newTown, type TownState } from './growing/rules/town';
import type { FeatureRules } from './kinds';
import { mineRules, newMine, type MineState } from './mine/rules/mine';
import { primerRules } from './primer/rules/primer';
import { newPrimer, type PrimerState } from './primer/rules/reading';
import { newDuel, queenRules, type DuelState } from './queen/rules/duel';
import { newFloors, raisingRules } from './raising/rules/raise';
import type { FloorsState } from './raising/rules/reading';
import { newSiege, type SiegeState } from './siege/rules/reading';
import { siegeRules } from './siege/rules/siege';
import { newSupper, type SupperState } from './supper/rules/reading';
import { supperRules } from './supper/rules/supper';
import { timberRules } from './timber/rules/timber';
import { trailRules } from './trail/rules/trail';

/** The features' own slots in the World. Each type lives in its feature's rules. */
export interface FeatureSlots {
  /** The mine: the floor he is on and its seed, the deepest floor and lift stop reached. */
  mine: MineState;
  /** The growing town: the homes from hut to stone, the newcomers' buildings, what is awake today, the hill's cleared patches. */
  town: TownState;
  /** Raising the tower: the floors that stand, the layers done of the next, and the rune stones burning. */
  floors: FloorsState;
  /** The duel with the mage queen: how far it is, what she is doing, and her spells on their way. */
  duel: DuelState;
  /** The way down to her: whether he has been told of the light on the seal, and whether it is open. */
  descent: DescentState;
  /** The night she attacks: whether her monsters are at the inn, and the morning after. */
  siege: SiegeState;
  /** Supper in the square: the day of the first, what stands on the square tonight, and how many he has sat down to. */
  supper: SupperState;
  /** The casting lessons: which of Old Fen's targets are down, and a shape he has just learned. */
  primer: PrimerState;
}

/** Each slot as a new World starts with it. */
export const newSlots = (): FeatureSlots => ({ mine: newMine(), town: newTown(), floors: newFloors(), duel: newDuel(), descent: newDescent(), siege: newSiege(), supper: newSupper(), primer: newPrimer() });

const RULES: readonly FeatureRules[] = [timberRules, mineRules, trailRules, growingRules, raisingRules, queenRules, descentRules, siegeRules, supperRules, primerRules];

/** A new game starts (not a bare World). */
export function beginFeatures(world: World): void {
  for (const f of RULES) f.begin?.(world);
}

/** One step of the foes the features step themselves (world.ts, before the other monsters). */
export function stepFoes(world: World, events: GameEvent[]): void {
  for (const f of RULES) f.foes?.(world, events);
}
/** One step of every feature. */
export function stepFeatures(world: World, events: GameEvent[]): void {
  for (const f of RULES) f.step?.(world, events);
}
/** Their second step, once the requests have had theirs. */
export function featuresAfter(world: World, intent: Intent, events: GameEvent[]): void {
  for (const f of RULES) f.after?.(world, intent, events);
}

/** The mage came through `exit`: where he comes out, if a feature's area has a say in it, else the exit's own spot. */
export function arriveBy(world: World, exit: Exit, events: GameEvent[]): { x: number; y: number } {
  for (const f of RULES) {
    const at = f.arrive?.(world, exit, events);
    if (at) return at;
  }
  return exit.at;
}
