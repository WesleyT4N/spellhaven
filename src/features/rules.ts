// The rules every feature brings (see kinds.ts), for world.ts: its slot in the World, its step and its arrivals. A new
// feature adds its slot to FeatureSlots and `newSlots`, and itself to RULES. The order of RULES is the order they step in.
import type { Exit } from '../game/area';
import type { GameEvent } from '../game/events';
import type { World } from '../game/world';
import type { FeatureRules } from './kinds';
import { mineRules, newMine, type MineState } from './mine/rules/mine';
import { trailRules } from './trail/rules/trail';

/** The features' own slots in the World. Each type lives in its feature's rules. */
export interface FeatureSlots {
  /** The mine: the floor he is on and its seed, the deepest floor and lift stop reached. */
  mine: MineState;
}

/** Each slot as a new World starts with it. */
export const newSlots = (): FeatureSlots => ({ mine: newMine() });

const RULES: readonly FeatureRules[] = [mineRules, trailRules];

/** One step of every feature. */
export function stepFeatures(world: World, events: GameEvent[]): void {
  for (const f of RULES) f.step(world, events);
}

/** The mage came through `exit`: where he comes out, if a feature's area has a say in it, else the exit's own spot. */
export function arriveBy(world: World, exit: Exit, events: GameEvent[]): { x: number; y: number } {
  for (const f of RULES) {
    const at = f.arrive?.(world, exit, events);
    if (at) return at;
  }
  return exit.at;
}
