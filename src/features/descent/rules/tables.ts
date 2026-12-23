// The way down to the mage queen as tables: what each trial of the four stones' room wants, and the gallery's waves. Decided by
// Wes (2026-12-22): a few rooms made by hand, each a puzzle or a fight of its own, the same every time. What is in them is
// from the design doc, and every number here is a placeholder of Claude's.
import type { ShapeId } from '../../../game/data/spells';
import { STEP_HZ } from '../../../game/clock';

/** The last mage's seal in the mine, and her half-finished spell in the camp, as the story's list of things done has them (features/trail/). */
export const SEAL_MENDED = 'echo:old-seal', CAMP_SPELL = 'echo:old-camp';
/** Where her seal lies: the floor of the mine, and how far from where the mage comes in (tiles), as the trail has it. */
export const SEAL = { floor: 5, tx: 2, ty: -2 } as const;

/** The four trials, in the order he meets them. */
export const TRIALS = ['gap', 'crowd', 'roots', 'stream'] as const;
export type Trial = typeof TRIALS[number];
/** The one shape each gives way to, whatever it is made of: far, all round, wide, and across. */
export const WANTS: Readonly<Record<Trial, ShapeId>> = { gap: 'bolt', crowd: 'ring', roots: 'spray', stream: 'wall' };

export type Element = 'fire' | 'water' | 'earth' | 'wind';
export interface Wave {
  /** What every monster of it is weak to, which the rune stones beside the door show. */
  element: Element;
  /** Rows of the monster table, each on the spot of the same number (rooms.ts). */
  monsters: readonly string[];
}
/** The gallery's three waves: the mine's and the raids' monsters. */
export const WAVES: readonly Wave[] = [
  { element: 'wind', monsters: ['rubble-mite', 'rubble-mite', 'capling', 'capling'] },
  { element: 'fire', monsters: ['drip-slime', 'drip-slime', 'bramble-imp', 'bramble-imp', 'bramble-imp'] },
  { element: 'water', monsters: ['lantern-shade', 'lantern-shade', 'dusk-moth', 'dusk-moth', 'dusk-moth'] },
];
/** Steps before the first wave comes and between two: long enough to read the stones. */
export const REST = Math.round(1.5 * STEP_HZ);

/** What a trial and the gallery are worth. */
export const TRIAL_XP = 20, GALLERY_XP = 60;

/** What the interact key does at the seal once the light reaches it, and at the slate in the camp; and the words for them on the touch screen's button. */
export const SEAL_USE = 'open-way', SLATE_USE = 'slate';
export const DESCENT_USES = { [SEAL_USE]: 'Open', [SLATE_USE]: 'Read' } as const;
