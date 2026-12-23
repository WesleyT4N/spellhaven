// Gold, XP and unlocks. grant() is the only way anything is earned, so requests, monster drops, discoveries and
// brewing all pay out the same way and one table can balance them. XP also makes the mage's level (levelOf): each
// level after the first is a skill point, spent on the skill tree (skills.ts).
import { addItem } from './bag';
import { levelCost, MAX_LEVEL } from './data/skills';
import type { GameEvent } from './events';
import type { World } from './world';

export interface Progress {
  gold: number;
  xp: number;
  /** Flags other systems check ('brewing'). */
  unlocks: string[];
  /** Ids of the skills learned (data/skills.ts), in the order they were learned. */
  skills: string[];
  /** Skill points spent so far. A skill given away (the plain world's Twin runes) costs none. */
  spent: number;
  /** Spells cast since he learned Free magic, and the day Second breath last caught him. Missing until then. */
  casts?: number;
  breathDay?: number;
}
export const newProgress = (): Progress => ({ gold: 0, xp: 0, unlocks: [], skills: [], spent: 0 });

/** The level an XP total makes: 1 at none, up to MAX_LEVEL. */
export function levelOf(xp: number): number {
  let level = 1, need = 0;
  while (level < MAX_LEVEL && xp >= need + levelCost(level)) { need += levelCost(level); level++; }
  return level;
}
/** The XP total at which a level begins. */
export function levelStart(level: number): number {
  let need = 0;
  for (let l = 1; l < level; l++) need += levelCost(l);
  return need;
}
/** How far through the current level the mage is, 0 to 1; 1 at the top level. */
export function levelFill(xp: number): number {
  const level = levelOf(xp);
  if (level >= MAX_LEVEL) return 1;
  return (xp - levelStart(level)) / levelCost(level);
}
/** Skill points to spend: one per level after the first, less those spent. */
export const skillPoints = (p: Progress): number => Math.max(0, levelOf(p.xp) - 1 - p.spent);

export interface Reward {
  gold?: number;
  xp?: number;
  /** Item ids from data/items.ts. */
  items?: Array<{ item: string; count: number }>;
  unlock?: string;
}

/** Pay out a reward and report it. */
export function grant(world: World, events: GameEvent[], reward: Reward): void {
  const was = levelOf(world.progress.xp);
  world.progress.gold += reward.gold ?? 0;
  world.progress.xp += reward.xp ?? 0;
  for (const { item, count } of reward.items ?? []) addItem(world.bag, item, count);
  if (reward.unlock && !world.progress.unlocks.includes(reward.unlock)) world.progress.unlocks.push(reward.unlock);
  events.push({ type: 'granted', reward });
  const level = levelOf(world.progress.xp);
  if (level > was) events.push({ type: 'level-up', level, points: skillPoints(world.progress) });
}

export const unlocked = (world: World, flag: string): boolean => world.progress.unlocks.includes(flag);
