// The runes. Decided: fire, water, earth and wind, named plainly (Wes, 2026-12-15).
// Decided (Wes, 2026-12-15): the mage starts a new game with all four, and with one rune slot, so a spell holds
// one rune until the second slot opens. Decided: it is earned with XP (SLOT_XP below, a placeholder total;
// a world with no story starts with it open). Runes added later are to be discovered: a row with an `unlock` flag is
// locked until something grants it. No row has one today. Stream A owns this table.
import type { Tag } from '../effects';

export interface RuneRow {
  id: string;
  name: string;
  /** The tag its spells carry. */
  tag: Tag;
  /** UI kit sprite name without the size ('rune_ember' has _20 and _30 versions). */
  icon: string;
  /** The unlock flag needed before it can be pressed; none means known from the start. */
  unlock?: string;
  /** The XP total at which that flag is granted (runes.ts does it). Without one, something else must grant it. */
  unlockXp?: number;
}

/** The rune slots a new game starts with: how many runes one spell holds until SECOND_SLOT is granted. */
export const START_SLOTS = 1;
/** The unlock flag that opens the second rune slot, and with it every spell made of two runes. */
export const SECOND_SLOT = 'rune-slot-2';
/** The XP total at which the second slot opens (runes.ts does it). Placeholder: the four plain spells and one request. */
export const SLOT_XP = 30;

export const RUNES: RuneRow[] = [
  { id: 'fire', name: 'Fire', tag: 'fire', icon: 'rune_ember' },
  { id: 'water', name: 'Water', tag: 'water', icon: 'rune_tide' },
  { id: 'earth', name: 'Earth', tag: 'earth', icon: 'rune_root' },
  { id: 'wind', name: 'Wind', tag: 'wind', icon: 'rune_gale' },
];
