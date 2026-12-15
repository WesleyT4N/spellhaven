// Gold, XP and unlocks. grant() is the only way anything is earned, so requests, monster drops, discoveries and
// brewing all pay out the same way and one table can balance them.
import { addItem } from './bag';
import type { GameEvent } from './events';
import type { World } from './world';

export interface Progress {
  gold: number;
  xp: number;
  /** Flags other systems check ('rune-slot-2', 'brewing'). */
  unlocks: string[];
}
export const newProgress = (): Progress => ({ gold: 0, xp: 0, unlocks: [] });

export interface Reward {
  gold?: number;
  xp?: number;
  /** Item ids from data/items.ts. */
  items?: Array<{ item: string; count: number }>;
  unlock?: string;
}

/** Pay out a reward and report it. */
export function grant(world: World, events: GameEvent[], reward: Reward): void {
  world.progress.gold += reward.gold ?? 0;
  world.progress.xp += reward.xp ?? 0;
  for (const { item, count } of reward.items ?? []) addItem(world.bag, item, count);
  if (reward.unlock && !world.progress.unlocks.includes(reward.unlock)) world.progress.unlocks.push(reward.unlock);
  events.push({ type: 'granted', reward });
}

export const unlocked = (world: World, flag: string): boolean => world.progress.unlocks.includes(flag);
