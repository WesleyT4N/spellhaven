// The placeable defenses. Stream I owns this table and fills the rows. Foundations only fixes the shape.
// Decided: a damage trap, a slowing ward and a barrier that blocks a path.
import type { Effect } from '../effects';

export interface WardRow {
  id: string;
  name: string;
  kind: 'trap' | 'ward' | 'barrier';
  /** What it lands on a monster that steps in. A barrier lands nothing. */
  effects: Effect[];
  /** How many times it fires before it is spent. */
  charges: number;
  cost: Array<{ item: string; count: number }>;
}

export const WARDS: WardRow[] = [];
