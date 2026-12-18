// The lab's test ground: the real game set up for trying spells. The town with the villagers and monsters
// swapped for three target dummies and a hurt villager around the mage, every rune unlocked, and (when asked)
// mana that never runs out and targets that come back. The rules are untouched: everything here edits a World
// between steps, the way the dev script's edits do. Pure (rules only), so it is tested in Node.
import { newActor, type Actor } from '../../game/actors';
import { canStand } from '../../game/area';
import { MONSTERS } from '../../game/data/monsters';
import { RUNES } from '../../game/data/runes';
import { TWIN_RUNES } from '../../game/data/skills';
import type { SpellRow } from '../../game/data/spells';
import { VILLAGERS } from '../../game/data/villagers';
import { IDLE, type Intent } from '../../game/intent';
import { newWorld, type World } from '../../game/world';
import { areaHere, stateHere } from '../../game/here';
import { keysOf } from '../../guards';

/** Steps before a dummy that died stands up again, and before a healed villager is hurt again. */
export const RESPAWN_STEPS = 90;

/** What the test ground keeps beside its World: who should be standing where, and who is missing since when. */
export interface Range {
  /** The targets as they are when fresh. */
  plan: Actor[];
  /** The step at which each missing or fully healed target was first seen that way, by id. */
  since: Record<string, number>;
}
export interface RangeOptions { mana: boolean; respawn: boolean }

/** The nearest spot to (x, y) an actor with these feet can stand on, searching outward. */
function spotNear(world: World, x: number, y: number, feet: Actor['feet'], taken: Actor[]): { x: number; y: number } {
  const area = areaHere(world);
  for (let r = 0; r <= 160; r += 8) for (let a = 0; a < (r ? 16 : 1); a++) {
    const px = Math.round(x + Math.cos(a * Math.PI / 8) * r), py = Math.round(y + Math.sin(a * Math.PI / 8) * r);
    if (canStand(area, px, py, feet, [world.mage, ...taken])) return { x: px, y: py };
  }
  return { x, y };
}

/** A fresh World laid out for testing: every rune known and both rune slots open, and the targets standing round the mage. */
export function newRange(seed = 1): { world: World; range: Range } {
  const world = newWorld(seed);
  for (const flag of RUNES.map(r => r.unlock)) if (flag && !world.progress.unlocks.includes(flag)) world.progress.unlocks.push(flag);
  if (!world.progress.skills.includes(TWIN_RUNES)) world.progress.skills.push(TWIN_RUNES);
  // monsters that think (once they do) stand still here, so a spell can be watched landing
  world.monsters.calm = true;
  const m = world.mage, plan: Actor[] = [];
  m.dir = 'east'; // towards the first dummy, so the first cast lands on something
  const dummy = (i: number, dx: number, dy: number): void => {
    const row = MONSTERS[i % MONSTERS.length];
    if (!row) return;
    const feet = { halfW: 9, halfD: 4 };
    plan.push(newActor({ id: `lab:dummy-${i}`, kind: 'monster', team: 'wild', row: row.id, maxHp: row.hp, feet, ...spotNear(world, m.x + dx, m.y + dy, feet, plan) }));
  };
  dummy(0, 80, 0); dummy(1, -80, 0); dummy(2, 0, -72);
  const v = VILLAGERS[0];
  if (v) {
    const patient = newActor({ id: 'lab:patient', kind: 'villager', team: 'town', row: v.id, maxHp: v.hp, feet: { halfW: 9, halfD: 4 }, x: m.x, y: m.y });
    Object.assign(patient, spotNear(world, m.x - 40, m.y + 44, patient.feet, plan));
    patient.hp = Math.ceil(patient.maxHp / 2);
    plan.push(patient);
  }
  stateHere(world).actors = structuredClone(plan);
  return { world, range: { plan, since: {} } };
}

/** Between steps: top the mana up, and bring back targets that died or were healed, after a pause. */
export function tendRange(world: World, range: Range, o: RangeOptions): void {
  const m = world.mage;
  if (o.mana) m.mana = m.maxMana;
  if (!o.respawn) return;
  const actors = stateHere(world).actors;
  for (const fresh of range.plan) {
    const now = actors.find(a => a.id === fresh.id);
    const waiting = !now || (fresh.hp < fresh.maxHp && now.hp >= now.maxHp);
    if (!waiting) { delete range.since[fresh.id]; continue; }
    const since = (range.since[fresh.id] ??= world.step);
    if (world.step - since < RESPAWN_STEPS) continue;
    delete range.since[fresh.id];
    if (now) now.hp = fresh.hp;
    else if (canStand(areaHere(world), fresh.x, fresh.y, fresh.feet, [m, ...actors])) actors.push(structuredClone(fresh));
    else range.since[fresh.id] = world.step; // the mage is standing on its spot: try again later
  }
}

/** The presses that cast a spell: its shape, its runes, one a step, then cast. */
export function spellPresses(row: SpellRow): Intent[] {
  const runes = row.runes.map(id => RUNES.findIndex(r => r.id === id));
  if (runes.some(i => i < 0)) throw new Error(`spell "${row.id}" names a rune that is not in the rune table`);
  return [{ ...IDLE, shape: row.shape.kind }, ...runes.map(rune => ({ ...IDLE, rune })), { ...IDLE, cast: true }];
}

/**
 * Two steps' worth of controls as one, for slow motion: the game takes fewer steps than the keyboard is read,
 * and a press must not fall between them. A press in either counts, held directions are the latest, and a
 * picked slot or a tap is the first one seen.
 */
export function mergeControls<T extends object>(held: T, now: T): T {
  const out = { ...held };
  for (const k of new Set([...keysOf(held), ...keysOf(now)])) out[k] = k === 'x' || k === 'y' ? now[k] : mergeValue(held[k], now[k]);
  return out;
}

/** One field of mergeControls: a press in either, the first number, tap or point seen, and objects field by field. */
function mergeValue<V>(held: V, now: V): V {
  if (held === undefined) return now;
  if (now === undefined) return held;
  if (typeof now === 'boolean') return held || now;
  if (now === null || typeof now !== 'object') return held ?? now;
  if (held === null || typeof held !== 'object') return held === null ? now : held;
  return mergeControls(held, now);
}
