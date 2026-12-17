// The skill tree: learning a skill with a skill point, and what the learned skills change. The table and the level
// sizes are data/skills.ts; levels and points are counted in progress.ts. A skill is learned through the `learn`
// act, which the skills page of the grimoire asks for. Each system reads its own number through a helper below,
// so no other file needs to know which skill gives it.
import { SKILLS, type SkillEffect, type SkillRow } from './data/skills';
import type { GameEvent, RefuseReason } from './events';
import { skillPoints } from './progress';
import type { World } from './world';

export const skillRow = (id: string): SkillRow | undefined => SKILLS.find(s => s.id === id);
export const hasSkill = (world: World, id: string): boolean => world.progress.skills.includes(id);

/** Why this skill cannot be learned now, or null if it can. */
export function learnBlock(world: World, id: string): Extract<RefuseReason, 'unknown' | 'done' | 'locked' | 'points'> | null {
  const row = skillRow(id);
  if (!row) return 'unknown';
  if (hasSkill(world, id)) return 'done';
  if (row.needs && !hasSkill(world, row.needs)) return 'locked';
  if (skillPoints(world.progress) < 1) return 'points';
  return null;
}

/** Spend a point on a skill. Returns false, and says why, if it cannot be learned. */
export function learn(world: World, events: GameEvent[], id: string): boolean {
  const block = learnBlock(world, id), row = skillRow(id);
  if (block || !row) { events.push({ type: 'act-refused', act: 'learn', reason: block ?? 'unknown' }); return false; }
  world.progress.spent++;
  giveSkill(world, row);
  events.push({ type: 'skill-learned', skill: id, points: skillPoints(world.progress) });
  return true;
}

/** Add a skill without spending a point (a plain world's Twin runes, the dev tools), and what it gives at once. */
export function giveSkill(world: World, row: SkillRow): void {
  if (hasSkill(world, row.id)) return;
  world.progress.skills.push(row.id);
  const m = world.mage, e = row.effect;
  if (e.maxHp) { m.maxHp += e.maxHp; if (m.hp > 0) m.hp = Math.min(m.maxHp, m.hp + e.maxHp); }
  if (e.maxMana) { m.maxMana += e.maxMana; m.mana = Math.min(m.maxMana, m.mana + e.maxMana); }
}

type Times = 'castTime' | 'manaCost' | 'damage' | 'dodgeRest' | 'requestGold';
type More = 'harvest' | 'logs';
const learned = (world: World): SkillEffect[] => world.progress.skills.flatMap(id => { const row = skillRow(id); return row ? [row.effect] : []; });
/** Every learned multiplier of one kind, multiplied together (1 with none). */
export const skillTimes = (world: World, key: Times): number => learned(world).reduce((n, e) => n * (e[key] ?? 1), 1);
/** Every learned bonus of one kind, added up (0 with none). */
export const skillMore = (world: World, key: More): number => learned(world).reduce((n, e) => n + (e[key] ?? 0), 0);
/** Rune slots the learned skills give, or null if none gives any. */
export const skillSlots = (world: World): number | null => learned(world).reduce<number | null>((n, e) => (e.slots === undefined ? n : Math.max(n ?? 0, e.slots)), null);

/** What a spell costs him in mana now, and how many steps it takes to cast: at least 1 of each where it had any. */
export const manaCost = (world: World, base: number): number => (base > 0 ? Math.max(1, Math.round(base * skillTimes(world, 'manaCost'))) : 0);
export const castTime = (world: World, base: number): number => Math.max(1, Math.round(base * skillTimes(world, 'castTime')));
