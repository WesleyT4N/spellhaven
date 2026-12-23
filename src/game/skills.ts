// The skill tree: learning a skill with skill points, and what the learned skills change. The table and the level
// sizes are data/skills.ts; levels and points are counted in progress.ts. A skill is learned through the `learn`
// act, which the skills page of the grimoire asks for. Each system reads its own number through a helper below,
// so no other file needs to know which skill gives it.
import { SKILLS, type SkillEffect, type SkillRow } from './data/skills';
import type { GameEvent, RefuseReason } from './events';
import { skillPoints } from './progress';
import type { World } from './world';

/** Steps nothing can hurt him for once Second breath has him up again (a second and a half; placeholder). */
export const BREATH_SAFE = 90;

export const skillRow = (id: string): SkillRow | undefined => SKILLS.find(s => s.id === id);
export const hasSkill = (world: World, id: string): boolean => world.progress.skills.includes(id);

/** Why this skill cannot be learned now, or null if it can. */
export function learnBlock(world: World, id: string): Extract<RefuseReason, 'unknown' | 'done' | 'locked' | 'points'> | null {
  const row = skillRow(id);
  if (!row) return 'unknown';
  if (hasSkill(world, id)) return 'done';
  if (row.needs.length && !row.needs.some(n => hasSkill(world, n))) return 'locked';
  if (skillPoints(world.progress) < row.cost) return 'points';
  return null;
}

/** Spend a skill's points on it. Returns false, and says why, if it cannot be learned. */
export function learn(world: World, events: GameEvent[], id: string): boolean {
  const block = learnBlock(world, id), row = skillRow(id);
  if (block || !row) { events.push({ type: 'act-refused', act: 'learn', reason: block ?? 'unknown' }); return false; }
  world.progress.spent += row.cost;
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

type Times = 'castTime' | 'manaCost' | 'damage' | 'hurtTaken' | 'weakDamage' | 'dodgeRest' | 'manaRest' | 'castWalk' | 'requestGold' | 'sellGold' | 'friendship';
type More = 'harvest' | 'logs' | 'rocks';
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

/** Does the next spell cost no mana? Every fifth does not, with Free magic (counted from when he learned it). */
export const nextFree = (world: World): boolean => learned(world).some(e => e.freeEvery !== undefined && ((world.progress.casts ?? 0) + 1) % e.freeEvery === 0);
/** A spell is paid for: count it toward the next free one, once Free magic is learned. */
export function countCast(world: World): void {
  if (learned(world).some(e => e.freeEvery !== undefined)) world.progress.casts = (world.progress.casts ?? 0) + 1;
}

/** What the store pays for something worth `gold`. */
export const sellPrice = (world: World, gold: number): number => Math.round(gold * skillTimes(world, 'sellGold'));

/**
 * The mage was just hurt. If it knocked him out and he has Second breath, not yet used today, he stands again at once
 * with part of his health, safe for a moment. Called wherever something takes health, before anyone reads that he fell.
 */
export function catchBreath(world: World, events: GameEvent[]): void {
  const m = world.mage, share = learned(world).reduce((n, e) => Math.max(n, e.secondBreath ?? 0), 0);
  if (m.hp > 0 || share <= 0 || world.progress.breathDay === world.time.day) return;
  world.progress.breathDay = world.time.day;
  m.hp = Math.max(1, Math.round(m.maxHp * share));
  m.invuln = Math.max(m.invuln, BREATH_SAFE);
  events.push({ type: 'second-breath', actor: m.id, hp: m.hp, x: m.x, y: m.y });
}
