// The placeable defenses. Stream I (defense night) owns this table. Decided: a damage trap, a slowing ward and a
// barrier that blocks a path; each takes up more than one tile (2 by 2 tiles: a bigger square does not fit between the things that line the town's roads). Each is also an item of the same id (items.ts): made from `cost`, held on the hotbar, set down. Every name, number and cost is a placeholder. How each one works is in ../defense.ts.
import type { Effect } from '../effects';

export interface WardRow {
  id: string;
  name: string;
  kind: 'trap' | 'ward' | 'barrier';
  /** UI kit sprite name, for the Craft tab. */
  icon: string;
  /** A line or two for the Craft tab. */
  about: string;
  /** What it lands on each monster it reaches when it fires. A barrier lands nothing. */
  effects: Effect[];
  /** How many times it fires before it is spent: bursts for a trap, pulses for a ward. A barrier has none. */
  charges: number;
  /** How much ground it takes up: a square this many tiles a side. */
  size: number;
  /** A trap goes off when a monster's feet come this close; a ward reaches every monster this close. Pixels. */
  radius: number;
  /** How far a trap's burst reaches, in pixels. */
  burst?: number;
  /** Steps between two firings. */
  every: number;
  /** A barrier's health once it is raised. */
  hp?: number;
  cost: Array<{ item: string; count: number }>;
}

export const WARDS: WardRow[] = [
  { id: 'trap', name: 'Ember trap', kind: 'trap', icon: 'icon_ward_trap',
    about: 'A rune that bursts into flame under the first monster to step on it. Three bursts.',
    effects: [{ tag: 'fire', damage: 18 }], size: 2, charges: 3, radius: 30, burst: 52, every: 50,
    cost: [{ item: 'thorn', count: 2 }, { item: 'firewood', count: 1 }] },
  { id: 'ward', name: 'Frost ward', kind: 'ward', icon: 'icon_ward_frost',
    about: 'Crystals that slow nearby monsters until their light runs out. Earth on their ground makes a mud moat.',
    effects: [{ tag: 'water', slow: 80 }], size: 2, charges: 30, radius: 88, every: 60,
    cost: [{ item: 'ore', count: 1 }, { item: 'salt', count: 1 }] },
  { id: 'barrier', name: 'Barrier dome', kind: 'barrier', icon: 'icon_ward_barrier',
    about: 'A rune ring that rises into a dome of magic on the defense night. Two side by side close a road.',
    effects: [], size: 2, charges: 0, radius: 0, every: 0, hp: 90,
    cost: [{ item: 'herb', count: 3 }, { item: 'wood', count: 2 }] },
];

export const wardRow = (id: string): WardRow | undefined => WARDS.find(w => w.id === id);
