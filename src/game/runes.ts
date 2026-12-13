// Runes: the keys the mage presses to build a spell. Stream A (runes and spells) owns this file. A press adds a
// rune to the combination held in world.spells; cast looks the combination up in the spell table (data/spells.ts)
// and either starts the cast or fizzles. This file also keeps what the mage has learned: the spells he has cast
// (the grimoire), the hints he has been given, and the runes he has unlocked.
import { RUNES, type RuneRow } from './data/runes';
import { MAX_RUNES, spellFor, spellRow, type SpellRow } from './data/spells';
import type { GameEvent } from './events';
import type { Intent } from './intent';
import { grant, unlocked } from './progress';
import type { World } from './world';

/** Mana lost when a combination means nothing (decided: a failed spell wastes a small bit of mana). Placeholder amount. */
export const FIZZLE_MANA = 3;
/** XP for the first cast of a spell. Placeholder. */
export const DISCOVERY_XP = 5;
/**
 * One mana comes back every this many steps. Placeholder: decided is that food and potions restore mana, and
 * neither is in the game yet, so this trickle keeps the bar usable until they are.
 */
export const MANA_TRICKLE_STEPS = 120;

/** Can the mage press this rune yet? */
export const runeKnown = (world: World, rune: RuneRow): boolean => !rune.unlock || unlocked(world, rune.unlock);
/** Has the mage cast this spell before? */
export const spellKnown = (world: World, spell: string): boolean => world.spells.known.includes(spell);

/** A rune key was pressed: add it to the combination. Also unlocks any rune whose XP has been reached. */
export function readRunes(world: World, intent: Intent, events: GameEvent[]): void {
  const s = world.spells;
  for (const rune of RUNES) {
    if (rune.unlock && rune.unlockXp !== undefined && world.progress.xp >= rune.unlockXp && !unlocked(world, rune.unlock)) {
      grant(world, events, { unlock: rune.unlock });
      events.push({ type: 'rune-unlocked', rune: rune.id });
    }
  }
  if (intent.rune === null) return;
  const rune = RUNES[intent.rune];
  if (!rune) return;
  if (!runeKnown(world, rune)) { events.push({ type: 'rune-locked', rune: rune.id }); return; }
  // a combination that is full, or has already been cast, starts over with this rune
  if (s.spent || s.combo.length >= MAX_RUNES) { s.combo = []; s.spent = false; }
  s.combo.push(rune.id);
  events.push({ type: 'rune-pressed', rune: rune.id, combo: [...s.combo] });
}

/**
 * The saved combination, the one-press way to cast a spell the player uses often. `intent.save` keeps the
 * combination that is loaded (cast already or not) as the saved one, replacing the last. `intent.saved` loads
 * the saved runes as a fresh combination, exactly as if they had just been pressed one by one. Returns true when
 * it did, and the World then casts in the same step (world.ts), so one press does the work of two or three.
 * Nothing is kept from an empty combination, and nothing is loaded when none is kept: both say so with
 * 'combo-missing'.
 */
export function readSaved(world: World, intent: Intent, events: GameEvent[]): boolean {
  const s = world.spells;
  if (intent.save) {
    if (s.combo.length && spellFor(s.combo)) {
      s.saved = [...s.combo];
      events.push({ type: 'combo-saved', combo: [...s.saved] });
    } else events.push({ type: 'combo-missing', reason: 'nothing-loaded' });
  }
  if (!intent.saved) return false;
  if (!s.saved.length) { events.push({ type: 'combo-missing', reason: 'nothing-saved' }); return false; }
  s.combo = [...s.saved];
  s.spent = false;
  events.push({ type: 'combo-recalled', combo: [...s.combo] });
  return true;
}

/**
 * Cast was pressed. Returns the spell to start casting, with its mana already spent, or null if it fizzled.
 * The combination stays loaded after a cast, so cast can be pressed again to repeat the spell.
 */
export function beginCast(world: World, events: GameEvent[]): SpellRow | null {
  const m = world.mage, s = world.spells;
  const fizzle = (reason: 'empty' | 'unknown' | 'mana'): null => {
    events.push({ type: 'spell-fizzled', actor: m.id, reason, combo: [...s.combo], x: m.x, y: m.y });
    return null;
  };
  if (!s.combo.length) return fizzle('empty');
  const row = spellFor(s.combo);
  if (!row) {
    fizzle('unknown');
    m.mana = Math.max(0, m.mana - FIZZLE_MANA);
    s.combo = []; s.spent = false;
    return null;
  }
  if (m.mana < row.mana) return fizzle('mana');
  m.mana -= row.mana;
  s.spent = true;
  return row;
}

/** The mage's spell went off: the first time, it goes in the grimoire and pays XP. */
export function noteCast(world: World, events: GameEvent[], spell: string): void {
  if (spellKnown(world, spell)) return;
  world.spells.known.push(spell);
  events.push({ type: 'spell-discovered', spell });
  grant(world, events, { xp: DISCOVERY_XP });
}

/**
 * Give the mage a hint at a spell (a villager's line, a request's note). The grimoire shows the spell's hint
 * from then on. Does nothing if he already knows the spell or has the hint. Returns true if it was new.
 */
export function giveHint(world: World, events: GameEvent[], spell: string): boolean {
  const s = world.spells;
  spellRow(spell); // throws on a spell that does not exist
  if (s.known.includes(spell) || s.hinted.includes(spell)) return false;
  s.hinted.push(spell);
  events.push({ type: 'spell-hinted', spell });
  return true;
}

/** The slow trickle of mana (see MANA_TRICKLE_STEPS). */
export function stepMana(world: World): void {
  const m = world.mage;
  if (world.step % MANA_TRICKLE_STEPS === 0 && m.mana < m.maxMana) m.mana = Math.min(m.maxMana, m.mana + 1);
}
