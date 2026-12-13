// The spell table: one row per spell. Stream A owns this table. The three rows here are today's stand-ins,
// picked with the 1, 2 and 3 keys until rune combinations replace that; every number is a placeholder.
import type { Effect } from '../effects';
import type { EffectName } from '../fx';

/** How a spell reaches its targets, in pixels and pixels per second. */
export type Shape =
  /** Flies the way the caster faces and lands on the first actor or solid prop it meets. */
  | { kind: 'shot'; speed: number; range: number }
  /** Lands on everything inside a circle `dist` in front of the caster, and on the tile at its centre. */
  | { kind: 'spray'; dist: number; radius: number }
  /** Lands on the caster and everything within `radius` of them. */
  | { kind: 'aura'; radius: number };

export interface SpellRow {
  id: string;
  name: string;
  /** The rune ids that make it, in any order, up to two. Not read until the rune system lands. */
  runes: string[];
  mana: number;
  /** How long the cast takes, in steps. */
  castSteps: number;
  shape: Shape;
  effects: Effect[];
  /** Which effect sheets play (assets/fx/effects.json). */
  fx: {
    /** When it goes off, at the caster's feet or staff tip. A staff effect is mirrored when facing west. */
    cast?: { sheets: EffectName[]; at: 'feet' | 'staff' };
    /** Looping, on a shot in flight. */
    shot?: EffectName;
    /** Where a shot lands. */
    burst?: EffectName;
  };
}

export const SPELLS: SpellRow[] = [
  {
    id: 'fireball', name: 'Fireball', runes: ['fire'], mana: 10, castSteps: 36,
    shape: { kind: 'shot', speed: 240, range: 176 },
    effects: [{ tag: 'fire', damage: 10 }],
    fx: { shot: 'fireball-shot', burst: 'fireball-impact' },
  },
  {
    id: 'sprinkle', name: 'Sprinkle', runes: ['water'], mana: 5, castSteps: 36,
    shape: { kind: 'spray', dist: 30, radius: 26 },
    effects: [{ tag: 'water' }],
    fx: { cast: { sheets: ['water-sprinkle'], at: 'staff' } },
  },
  {
    id: 'heal', name: 'Heal', runes: ['water', 'earth'], mana: 15, castSteps: 36,
    shape: { kind: 'aura', radius: 40 },
    effects: [{ tag: 'heal', heal: 15 }],
    fx: { cast: { sheets: ['heal-ring', 'heal-plus'], at: 'feet' } },
  },
];

export function spellRow(id: string): SpellRow {
  const row = SPELLS.find(s => s.id === id);
  if (!row) throw new Error(`no spell "${id}"`);
  return row;
}
