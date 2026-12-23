// The spell grammar. A spell is one or two runes (its elements) and a shape (how it reaches its targets). Stream A
// owns this file. Decided: a spell holds up to two runes, their order does not matter, and the same rune twice makes
// an empowered version of that rune's spell. Decided (Wes, 2026-12-18): elements and a shape, chosen at each cast.
//
// The 14 named spells below are each combination of runes with the shape it has always had (its own shape): Fireball
// is fire as a bolt, Steam is fire and water as a ring. `spellFor(runes, shape)` builds the spell for any shape from
// that row: the same row when the shape is its own, otherwise a spell scaled from it by the shapes table (`SHAPES`).
// Every name and number here is a placeholder; each named spell's hint is in the script (script/script.json, see
// ../script.ts). A combination with no row fizzles (see runes.ts); today every combination has one.
import type { Effect } from '../effects';
import { GREAT_BITE, WEAK_BITE } from './monsters';
import { must } from '../../must';
import { line } from '../script';

/** The most runes one spell holds. */
export const MAX_RUNES = 2;

/** The shapes a spell can take. */
export const SHAPE_IDS = ['bolt', 'spray', 'ring', 'wall'] as const;
/** The shapes a new game starts with. Old Fen teaches Ring and a rune stone in the forest teaches Wall (lessons.ts). */
export const START_SHAPES: readonly ShapeId[] = ['bolt', 'spray'];
export type ShapeId = typeof SHAPE_IDS[number];
export const isShapeId = (s: string): s is ShapeId => SHAPE_IDS.some(id => id === s);

/** How a spell reaches its targets, in pixels and pixels per second. */
export type Shape =
  /** Flies the way the caster faces and lands on the first actor or solid prop it meets. */
  | { kind: 'bolt'; speed: number; range: number }
  /** Lands on everything inside a circle `dist` in front of the caster, and on the tile at its centre. */
  | { kind: 'spray'; dist: number; radius: number }
  /** Lands on the caster and every actor and prop within `radius` of them. */
  | { kind: 'ring'; radius: number }
  /**
   * Rises as a line `len` long across the caster's aim, `dist` in front of them: it lands on everything along that
   * line, then stands for WALL_STEPS as a row of pillars that block walkers (spells.ts, `raiseWall`).
   */
  | { kind: 'wall'; dist: number; len: number };

/** How many runes a spell has, for its reach: one, the same one twice, or two different ones. */
export type Size = 'one' | 'twice' | 'two';
export const sizeOf = (runes: readonly string[]): Size => runes.length < 2 ? 'one' : runes[0] === runes[1] ? 'twice' : 'two';

/**
 * How far each shape reaches for one rune, the same rune twice and two different runes. A named spell takes these
 * too, unless its row below gives it a reach of its own. The numbers are Claude's picks, meant to be tried and changed
 * in the asset lab's Spell reach panel (src/dev/lab/reach.ts), which edits these very objects while the page is open.
 */
const BOLT: Record<Size, Shape> = { one: { kind: 'bolt', speed: 240, range: 176 }, twice: { kind: 'bolt', speed: 260, range: 224 }, two: { kind: 'bolt', speed: 200, range: 160 } };
const SPRAY: Record<Size, Shape> = { one: { kind: 'spray', dist: 56, radius: 56 }, twice: { kind: 'spray', dist: 76, radius: 80 }, two: { kind: 'spray', dist: 64, radius: 68 } };
const RING: Record<Size, Shape> = { one: { kind: 'ring', radius: 64 }, twice: { kind: 'ring', radius: 88 }, two: { kind: 'ring', radius: 76 } };
// (a wall's length is a whole number of PILLAR_GAP, 10, so its pillars stand edge to edge with no crack to see through)
const WALL: Record<Size, Shape> = { one: { kind: 'wall', dist: 36, len: 80 }, twice: { kind: 'wall', dist: 40, len: 120 }, two: { kind: 'wall', dist: 36, len: 100 } };

export interface ShapeRow {
  id: ShapeId;
  name: string;
  /** The grimoire's line for a spell of this shape that has no name of its own. */
  about: string;
  /** Mana, cast time and the power each target takes, as multiples of a bolt's. A wider shape hits each target softer. */
  mana: number;
  cast: number;
  power: number;
  /** Its reach for one rune, the same rune twice and two different runes. */
  reach: Record<Size, Shape>;
}

/** The shapes. Placeholder numbers (see the design doc, Spellhaven: Spell crafting). */
export const SHAPES: readonly ShapeRow[] = [
  {
    id: 'bolt', name: 'Bolt', mana: 1, cast: 1, power: 1,
    about: 'Flies the way you face and lands on the first thing it meets.',
    reach: BOLT,
  },
  {
    id: 'spray', name: 'Spray', mana: 1, cast: 1, power: 0.8,
    about: 'Covers a patch just in front of you.',
    reach: SPRAY,
  },
  {
    id: 'ring', name: 'Ring', mana: 1.5, cast: 7 / 6, power: 0.6,
    about: 'Spreads out all around you.',
    reach: RING,
  },
  {
    id: 'wall', name: 'Wall', mana: 1.8, cast: 4 / 3, power: 0.6,
    about: 'Rises in a line in front of you and stands a few seconds, blocking whatever walks.',
    reach: WALL,
  },
];

export function shapeRow(id: ShapeId): ShapeRow {
  const row = SHAPES.find(s => s.id === id);
  if (!row) throw new Error(`no shape "${id}"`);
  return row;
}

export interface SpellRow {
  /** A named spell's own id ('steam'), or its row's id and a shape for any other shape ('steam:bolt'). */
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
}

/** A named spell: a combination of runes with its own shape. `word` names the combination in a spell of any other shape ('Steam' Bolt). */
type NamedRow = Omit<SpellRow, 'hint'> & { word: string };

/** The spells as this table writes them: everything but the hint, which is the script's (`spell.<id>.hint`). */
const ROWS: NamedRow[] = [
  // one rune
  {
    id: 'fireball', name: 'Fireball', word: 'Fire', runes: ['fire'], mana: 8, castSteps: 36,
    about: 'A ball of fire that flies the way you face.',
    shape: BOLT.one,
    effects: [{ tag: 'fire', damage: 10 }],
  },
  {
    id: 'sprinkle', name: 'Sprinkle', word: 'Water', runes: ['water'], mana: 4, castSteps: 36,
    about: 'A spray of water just in front of you.',
    shape: SPRAY.one,
    effects: [{ tag: 'water', bite: WEAK_BITE }],
  },
  {
    id: 'sprout', name: 'Sprout', word: 'Earth', runes: ['earth'], mana: 4, castSteps: 36,
    about: 'Wakes the ground just in front of you, and chips at rock.',
    shape: SPRAY.one,
    effects: [{ tag: 'earth', chip: 1, bite: WEAK_BITE }],
  },
  {
    id: 'gust', name: 'Gust', word: 'Wind', runes: ['wind'], mana: 6, castSteps: 24,
    about: 'A quick puff of wind that shoves things back and bites into a tree.',
    shape: { kind: 'spray', dist: 60, radius: 60 },
    effects: [{ tag: 'wind', damage: 2, push: 28, cut: 1, bite: WEAK_BITE }],
  },
  // the same rune twice: an empowered version of that rune's spell (decided), bigger and dearer
  {
    id: 'great-fireball', name: 'Great Fireball', word: 'Great Fire', runes: ['fire', 'fire'], mana: 18, castSteps: 48,
    about: 'A bigger ball of fire that flies further and hits far harder.',
    shape: BOLT.twice,
    effects: [{ tag: 'fire', damage: 24 }],
  },
  {
    id: 'downpour', name: 'Downpour', word: 'Great Water', runes: ['water', 'water'], mana: 9, castSteps: 42,
    about: 'A heavy shower over a wide patch in front of you.',
    shape: SPRAY.twice,
    effects: [{ tag: 'water', bite: GREAT_BITE }],
  },
  {
    id: 'overgrowth', name: 'Overgrowth', word: 'Great Earth', runes: ['earth', 'earth'], mana: 9, castSteps: 42,
    about: 'Wakes a wide patch of ground in front of you and breaks rock.',
    shape: SPRAY.twice,
    effects: [{ tag: 'earth', chip: 3, bite: GREAT_BITE }],
  },
  {
    id: 'gale', name: 'Gale', word: 'Great Wind', runes: ['wind', 'wind'], mana: 13, castSteps: 30,
    about: 'A blast of wind that throws things a long way back and fells a tree at a stroke.',
    shape: { kind: 'spray', dist: 76, radius: 76 },
    effects: [{ tag: 'wind', damage: 5, push: 60, cut: 3, bite: GREAT_BITE }],
  },
  // two different runes
  {
    id: 'steam', name: 'Steam', word: 'Steam', runes: ['fire', 'water'], mana: 12, castSteps: 42,
    about: 'A scalding cloud all around you.',
    shape: { kind: 'ring', radius: 72 },
    effects: [{ tag: 'fire', damage: 8, react: false }, { tag: 'water', react: false, bite: WEAK_BITE }],
  },
  {
    id: 'magma', name: 'Magma', word: 'Magma', runes: ['fire', 'earth'], mana: 14, castSteps: 48,
    about: 'A slow, heavy lump of molten rock.',
    shape: { kind: 'bolt', speed: 150, range: 128 },
    effects: [{ tag: 'fire', damage: 18 }, { tag: 'earth', push: 8, chip: 1, react: false, bite: WEAK_BITE }],
  },
  {
    id: 'flame-gust', name: 'Flame Gust', word: 'Flame', runes: ['fire', 'wind'], mana: 12, castSteps: 36,
    about: 'A wide breath of fire that drives things back.',
    shape: SPRAY.two,
    effects: [{ tag: 'fire', damage: 9 }, { tag: 'wind', push: 16, cut: 1, bite: WEAK_BITE }],
  },
  {
    id: 'heal', name: 'Heal', word: 'Healing', runes: ['water', 'earth'], mana: 15, castSteps: 36,
    about: 'Mends you and everyone standing close.',
    shape: { kind: 'ring', radius: 64 },
    effects: [{ tag: 'heal', heal: 15 }],
  },
  {
    id: 'mist', name: 'Mist', word: 'Mist', runes: ['water', 'wind'], mana: 8, castSteps: 36,
    about: 'A fine rain over everything around you.',
    shape: { kind: 'ring', radius: 88 },
    effects: [{ tag: 'water', bite: WEAK_BITE }, { tag: 'wind', cut: 1, react: false, bite: WEAK_BITE }],
  },
  {
    id: 'sandstorm', name: 'Sandstorm', word: 'Sand', runes: ['earth', 'wind'], mana: 12, castSteps: 42,
    about: 'Grit whirls out from you and throws things clear.',
    shape: RING.two,
    effects: [{ tag: 'earth', damage: 5, chip: 1, bite: WEAK_BITE }, { tag: 'wind', push: 32, cut: 1, react: false, bite: WEAK_BITE }],
  },
];

/** The named spells, one for each combination of runes: the grimoire's pages. */
export const SPELLS: SpellRow[] = ROWS.map(({ word: _word, ...row }) => ({ ...row, hint: line(`spell.${row.id}.hint`) }));

/** A combination's name whatever order its runes were pressed in: 'earth+water'. */
export const comboKey = (runes: readonly string[]): string => [...runes].sort().join('+');

/** The named spell a combination makes, if it makes one. Reads the table each time, so a test can take a row out. */
const namedFor = (runes: readonly string[]): SpellRow | undefined => {
  const key = comboKey(runes);
  return SPELLS.find(s => comboKey(s.runes) === key);
};

/** What a named spell's combination is called in a spell of another shape ('Steam' in Steam Bolt). */
export const wordOf = (id: string): string => ROWS.find(r => r.id === id)?.word ?? id;

/** Spells of other shapes, built once each so the same parts always give the same row. */
const built = new Map<string, SpellRow>();

/** The spell a named one becomes in another shape: mana, cast time and power scaled by the two shapes' rows, reach from the new one. */
function reshape(named: SpellRow, to: ShapeId): SpellRow {
  const id = `${named.id}:${to}`, have = built.get(id);
  if (have) return have;
  const from = shapeRow(named.shape.kind), into = shapeRow(to), power = into.power / from.power;
  const word = wordOf(named.id);
  const scale = (n: number): number => Math.max(1, Math.round(n * power));
  const row: SpellRow = {
    id, name: `${word} ${into.name}`, runes: [...named.runes], about: into.about, hint: named.hint,
    mana: Math.round(named.mana * into.mana / from.mana),
    castSteps: Math.round(named.castSteps * into.cast / from.cast),
    shape: into.reach[sizeOf(named.runes)],
    effects: named.effects.map(e => ({
      ...e,
      ...(e.damage !== undefined ? { damage: scale(e.damage) } : {}),
      ...(e.bite !== undefined ? { bite: scale(e.bite) } : {}),
      ...(e.heal !== undefined ? { heal: scale(e.heal) } : {}),
    })),
  };
  built.set(id, row);
  return row;
}

/**
 * The spell a combination makes in a shape, if it makes one. With no shape, or its own, it is the named spell
 * (Fire alone is Fireball); any other shape builds one from it (fire as a ring is Fire Ring).
 */
export function spellFor(runes: readonly string[], shape?: ShapeId): SpellRow | undefined {
  const named = namedFor(runes);
  if (!named || shape === undefined || shape === named.shape.kind) return named;
  return reshape(named, shape);
}

/** The spell with this id, named ('steam') or built ('steam:bolt'), if there is one. */
export function findSpell(id: string): SpellRow | undefined {
  const [base = '', shape, more] = id.split(':');
  const named = SPELLS.find(s => s.id === base);
  if (!named || more !== undefined) return undefined;
  if (shape === undefined) return named;
  return isShapeId(shape) && shape !== named.shape.kind ? reshape(named, shape) : undefined;
}

export function spellRow(id: string): SpellRow {
  const row = findSpell(id);
  if (!row) throw new Error(`no spell "${id}"`);
  return row;
}

/** Every spell there is: each named spell in each shape. */
export const everySpell = (): SpellRow[] => SPELLS.flatMap(named => SHAPE_IDS.map(shape => must(spellFor(named.runes, shape), `${named.id} as a ${shape}`)));
