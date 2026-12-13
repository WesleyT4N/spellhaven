// The runes. Decided: fire, water, earth and wind. The names Ember, Tide, Root and Gale are working names.
// The mage starts with three and unlocks the fourth (placeholder: wind). Stream A owns this table.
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
}

export const RUNES: RuneRow[] = [
  { id: 'fire', name: 'Ember', tag: 'fire', icon: 'rune_ember' },
  { id: 'water', name: 'Tide', tag: 'water', icon: 'rune_tide' },
  { id: 'earth', name: 'Root', tag: 'earth', icon: 'rune_root' },
  { id: 'wind', name: 'Gale', tag: 'wind', icon: 'rune_gale', unlock: 'rune-wind' },
];
