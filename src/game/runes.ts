// Runes: the keys the mage presses to build a spell. Stream A (runes and spells) owns this file. A press adds a
// rune to the combination held in world.spells, or sets its shape; cast builds the spell from those parts
// (data/spells.ts, `spellFor`) and either starts the cast or fizzles. This file also keeps what the mage has learned: the spells he has cast
// (the grimoire), the hints he has been given, the runes he has unlocked and how many rune slots he has.
import { holdingStaff } from './bag';
import { RUNES, START_SLOTS, type RuneRow } from './data/runes';
import { MAX_RUNES, spellFor, spellRow, type ShapeId, type SpellRow } from './data/spells';
import type { FizzleReason, GameEvent } from './events';
import type { Intent } from './intent';
import { grant, unlocked } from './progress';
import { countCast, manaCost, nextFree, skillSlots } from './skills';
import type { World } from './world';

/** Mana lost when a combination means nothing (decided: a failed spell wastes a small bit of mana). Placeholder amount. */
export const FIZZLE_MANA = 3;
/** XP for the first cast of a combination of runes, and for its first cast in each further shape. Placeholders. */
export const DISCOVERY_XP = 3, SHAPE_XP = 1;
/** Can the mage press this rune yet? */
export const runeKnown = (world: World, rune: RuneRow): boolean => !rune.unlock || unlocked(world, rune.unlock);
/** How many runes one of his spells holds now: START_SLOTS until a skill (Twin runes, the tree's first) gives more, at most MAX_RUNES. */
export const runeSlots = (world: World): number => Math.min(MAX_RUNES, skillSlots(world) ?? START_SLOTS);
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
  // clear drops the runes and the shape pressed so far, cast already or not. A cast under way is not touched
  if (intent.clear && (s.combo.length || s.shape)) { s.combo = []; s.shape = null; s.spent = s.reshaped = false; events.push({ type: 'combo-cleared' }); }
  if (intent.rune === null && intent.shape === undefined) return;
  // runes and shapes are pressed on the staff: with something else in hand the press does nothing
  if (!holdingStaff(world)) { events.push({ type: 'no-staff' }); return; }
  // the parts of a spell go in any order. A shape never drops the runes, cast already or not: the same runes go
  // again in the new shape. After a cast the next rune starts a new spell, in the shape pressed since if there is one
  if (intent.shape !== undefined) {
    // a shape he has not learned yet (lessons.ts) is not pressed
    if (!shapeKnown(world, intent.shape)) { events.push({ type: 'shape-refused', shape: intent.shape }); return; }
    s.shape = intent.shape; // a second shape replaces the first
    s.reshaped = s.spent;
    events.push({ type: 'shape-pressed', shape: intent.shape });
  }
  if (intent.rune === null) return;
  const rune = RUNES[intent.rune];
  if (!rune) return;
  if (!runeKnown(world, rune)) { events.push({ type: 'rune-locked', rune: rune.id }); return; }
  if (s.spent) { s.combo = []; if (!s.reshaped) s.shape = null; s.spent = s.reshaped = false; }
  // a combination that is full starts over with this rune, keeping its shape
  if (s.combo.length >= runeSlots(world)) s.combo = [];
  s.combo.push(rune.id);
  events.push({ type: 'rune-pressed', rune: rune.id, combo: [...s.combo] });
}

/** He has learned this shape (a new game starts with Bolt and Spray; lessons.ts teaches the rest). */
export const shapeKnown = (world: World, shape: ShapeId): boolean => world.spells.shapes.includes(shape);

/** Learn a shape, from Old Fen or the forest's rune stone. Says so; false if he knew it already. */
export function learnShape(world: World, events: GameEvent[], shape: ShapeId, from: 'fen' | 'stone'): boolean {
  if (shapeKnown(world, shape)) return false;
  world.spells.shapes.push(shape);
  events.push({ type: 'shape-learned', shape, from });
  return true;
}

/** The spell the parts pressed so far make, if they make one: the runes in the shape pressed, or in their own. */
export const spellPressed = (world: World): SpellRow | undefined => spellFor(world.spells.combo, world.spells.shape ?? undefined);

/** The shape cast would use now: the one pressed, or else the runes' own. Null with neither pressed. */
export const shapeSet = (world: World): ShapeId | null => world.spells.shape ?? spellPressed(world)?.shape.kind ?? null;

/**
 * Cast was pressed. Returns the spell to start casting, with its mana already spent, or null if it fizzled.
 * The combination stays loaded after a cast, so cast can be pressed again to repeat the spell.
 */
export function beginCast(world: World, events: GameEvent[]): SpellRow | null {
  const m = world.mage, s = world.spells;
  const fizzle = (reason: FizzleReason): null => {
    events.push({ type: 'spell-fizzled', actor: m.id, reason, combo: [...s.combo], x: m.x, y: m.y });
    return null;
  };
  if (!s.combo.length) return fizzle('empty');
  const row = spellPressed(world);
  if (!row) {
    fizzle('unknown');
    m.mana = Math.max(0, m.mana - FIZZLE_MANA);
    s.combo = []; s.shape = null; s.spent = s.reshaped = false;
    return null;
  }
  // runes whose own spell is in a shape he has not learned yet (a ring before Fen's lesson) wait for it
  if (!shapeKnown(world, row.shape.kind)) return fizzle('shape');
  const cost = nextFree(world) ? 0 : manaCost(world, row.mana);
  if (m.mana < cost) return fizzle('mana');
  m.mana -= cost;
  countCast(world);
  s.spent = true; s.reshaped = false;
  return row;
}

/** The mage's spell went off: the first time, it goes in the grimoire and pays XP. */
export function noteCast(world: World, events: GameEvent[], spell: string): void {
  if (spellKnown(world, spell)) return;
  world.spells.known.push(spell);
  events.push({ type: 'spell-discovered', spell });
  // the same runes in another shape are a smaller find
  const mix = spellRow(spell).runes.join(), before = world.spells.known.slice(0, -1).some(id => spellRow(id).runes.join() === mix);
  grant(world, events, { xp: before ? SHAPE_XP : DISCOVERY_XP });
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
