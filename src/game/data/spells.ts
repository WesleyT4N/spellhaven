// The spell table: one row per spell, found by the runes that make it. Stream A owns this table. Decided: a
// spell holds up to two runes, their order does not matter, and the same rune twice makes an empowered version
// of that rune's spell. Every name, number and line of text here is a placeholder. A combination with no row
// fizzles (see runes.ts); today every combination has one.
import type { Effect } from '../effects';
import type { EffectName } from '../fx';

/** The most runes one spell holds. */
export const MAX_RUNES = 2;

/** How a spell reaches its targets, in pixels and pixels per second. */
export type Shape =
  /** Flies the way the caster faces and lands on the first actor or solid prop it meets. */
  | { kind: 'shot'; speed: number; range: number }
  /** Lands on everything inside a circle `dist` in front of the caster, and on the tile at its centre. */
  | { kind: 'spray'; dist: number; radius: number }
  /** Lands on the caster and every actor and prop within `radius` of them. */
  | { kind: 'aura'; radius: number };

export interface SpellRow {
  id: string;
  name: string;
  /** The rune ids that make it, in any order, up to two. */
  runes: string[];
  /** One line for the grimoire once the spell is known. */
  about: string;
  /** What a villager or a request says to point at it. The grimoire shows it once the hint has been given. */
  hint: string;
  /** Mana spent as the cast starts. */
  mana: number;
  /** How long the cast takes, in steps. */
  castSteps: number;
  shape: Shape;
  effects: Effect[];
  /** Which effect sheets play (assets/fx/effects.json). */
  fx: {
    /**
     * When it goes off: at the caster's feet, at the staff tip (mirrored when facing west, or turned to the way
     * the caster faces with `aim`), or on the ground at the middle of a spray (`target`).
     */
    cast?: { sheets: EffectName[]; at: 'feet' | 'staff' | 'target'; aim?: boolean };
    /** Looping, on a shot in flight. */
    shot?: EffectName;
    /** Where a shot lands. */
    burst?: EffectName;
  };
}

export const SPELLS: SpellRow[] = [
  // one rune
  {
    id: 'fireball', name: 'Fireball', runes: ['fire'], mana: 8, castSteps: 36,
    about: 'A ball of fire that flies the way you face.', hint: 'Fire on its own flies straight and burns what it meets.',
    shape: { kind: 'shot', speed: 240, range: 176 },
    effects: [{ tag: 'fire', damage: 10 }],
    fx: { shot: 'fireball-shot', burst: 'fireball-impact' },
  },
  {
    id: 'sprinkle', name: 'Sprinkle', runes: ['water'], mana: 4, castSteps: 36,
    about: 'A spray of water just in front of you.', hint: 'Water on its own wets whatever is in front of you.',
    shape: { kind: 'spray', dist: 30, radius: 26 },
    effects: [{ tag: 'water' }],
    fx: { cast: { sheets: ['water-sprinkle'], at: 'staff' } },
  },
  {
    id: 'sprout', name: 'Sprout', runes: ['earth'], mana: 4, castSteps: 36,
    about: 'Wakes the ground just in front of you.', hint: 'Earth on its own stirs the soil at your feet.',
    shape: { kind: 'spray', dist: 30, radius: 26 },
    effects: [{ tag: 'earth' }],
    fx: { cast: { sheets: ['sprout'], at: 'target' } },
  },
  {
    id: 'gust', name: 'Gust', runes: ['wind'], mana: 6, castSteps: 24,
    about: 'A quick puff of wind that shoves things back.', hint: 'Wind on its own is quick, and pushes.',
    shape: { kind: 'spray', dist: 34, radius: 30 },
    effects: [{ tag: 'wind', damage: 2, push: 28 }],
    fx: { cast: { sheets: ['gust'], at: 'staff', aim: true } },
  },
  // the same rune twice: an empowered version of that rune's spell (decided), bigger and dearer
  {
    id: 'great-fireball', name: 'Great Fireball', runes: ['fire', 'fire'], mana: 18, castSteps: 48,
    about: 'A bigger ball of fire that flies further and hits far harder.', hint: 'Feed a fire with more fire and it grows.',
    shape: { kind: 'shot', speed: 260, range: 224 },
    effects: [{ tag: 'fire', damage: 24 }],
    fx: { shot: 'great-fireball-shot', burst: 'great-fireball-impact' },
  },
  {
    id: 'downpour', name: 'Downpour', runes: ['water', 'water'], mana: 9, castSteps: 42,
    about: 'A heavy shower over a wide patch in front of you.', hint: 'Water poured on water soaks a whole bed at once.',
    shape: { kind: 'spray', dist: 40, radius: 44 },
    effects: [{ tag: 'water' }],
    fx: { cast: { sheets: ['downpour'], at: 'target' } },
  },
  {
    id: 'overgrowth', name: 'Overgrowth', runes: ['earth', 'earth'], mana: 9, castSteps: 42,
    about: 'Wakes a wide patch of ground in front of you.', hint: 'Earth laid on earth stirs far more than your feet.',
    shape: { kind: 'spray', dist: 40, radius: 44 },
    effects: [{ tag: 'earth' }],
    fx: { cast: { sheets: ['overgrowth'], at: 'target' } },
  },
  {
    id: 'gale', name: 'Gale', runes: ['wind', 'wind'], mana: 13, castSteps: 30,
    about: 'A blast of wind that throws things a long way back.', hint: 'Wind behind wind will clear a path.',
    shape: { kind: 'spray', dist: 40, radius: 40 },
    effects: [{ tag: 'wind', damage: 5, push: 60 }],
    fx: { cast: { sheets: ['gale'], at: 'staff', aim: true } },
  },
  // two different runes
  {
    id: 'steam', name: 'Steam', runes: ['fire', 'water'], mana: 12, castSteps: 42,
    about: 'A scalding cloud all around you.', hint: 'Put a flame to water and stand well clear. Or do not.',
    shape: { kind: 'aura', radius: 44 },
    effects: [{ tag: 'fire', damage: 8 }, { tag: 'water' }],
    fx: { cast: { sheets: ['steam'], at: 'feet' } },
  },
  {
    id: 'magma', name: 'Magma', runes: ['fire', 'earth'], mana: 14, castSteps: 48,
    about: 'A slow, heavy lump of molten rock.', hint: 'Stone will hold a fire far longer than air does.',
    shape: { kind: 'shot', speed: 150, range: 128 },
    effects: [{ tag: 'fire', damage: 18 }, { tag: 'earth', push: 8 }],
    fx: { shot: 'magma-shot', burst: 'magma-impact' },
  },
  {
    id: 'flame-gust', name: 'Flame Gust', runes: ['fire', 'wind'], mana: 12, castSteps: 36,
    about: 'A wide breath of fire that drives things back.', hint: 'A fire fed with wind spreads wide.',
    shape: { kind: 'spray', dist: 38, radius: 34 },
    effects: [{ tag: 'fire', damage: 9 }, { tag: 'wind', push: 16 }],
    fx: { cast: { sheets: ['flame-gust'], at: 'staff', aim: true } },
  },
  {
    id: 'heal', name: 'Heal', runes: ['water', 'earth'], mana: 15, castSteps: 36,
    about: 'Mends you and everyone standing close.', hint: 'What makes a garden grow can mend a person too: water, and earth.',
    shape: { kind: 'aura', radius: 40 },
    effects: [{ tag: 'heal', heal: 15 }],
    fx: { cast: { sheets: ['heal-ring', 'heal-plus'], at: 'feet' } },
  },
  {
    id: 'mist', name: 'Mist', runes: ['water', 'wind'], mana: 8, castSteps: 36,
    about: 'A fine rain over everything around you.', hint: 'Let the wind carry water and it reaches a whole garden.',
    shape: { kind: 'aura', radius: 56 },
    effects: [{ tag: 'water' }, { tag: 'wind' }],
    fx: { cast: { sheets: ['mist'], at: 'feet' } },
  },
  {
    id: 'sandstorm', name: 'Sandstorm', runes: ['earth', 'wind'], mana: 12, castSteps: 42,
    about: 'Grit whirls out from you and throws things clear.', hint: 'Wind with earth in it scours everything near.',
    shape: { kind: 'aura', radius: 48 },
    effects: [{ tag: 'earth', damage: 5 }, { tag: 'wind', push: 32 }],
    fx: { cast: { sheets: ['sandstorm'], at: 'feet' } },
  },
];

export function spellRow(id: string): SpellRow {
  const row = SPELLS.find(s => s.id === id);
  if (!row) throw new Error(`no spell "${id}"`);
  return row;
}

/** A combination's name whatever order its runes were pressed in: 'earth+water'. */
export const comboKey = (runes: readonly string[]): string => [...runes].sort().join('+');
/** The spell a combination makes, if it makes one. Reads the table each time, so a test can take a row out. */
export const spellFor = (runes: readonly string[]): SpellRow | undefined => {
  const key = comboKey(runes);
  return SPELLS.find(s => comboKey(s.runes) === key);
};
