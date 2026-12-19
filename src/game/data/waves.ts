// The defense night as a table: where monsters come in (the gates) and who comes when (the waves). Stream I owns
// it. Decided: a night comes every third day (time.ts) and it is lost when the inn falls. The gates, the groups and every time are
// placeholders. ../defense.ts runs it.
import { TILE } from '../area';
import { nightNumber } from '../calendar';

/** Where monsters walk into the town, in map pixels: the east road from the forest, and the road south. */
export const GATES: Record<string, { name: string; x: number; y: number }> = {
  east: { name: 'east gate', x: 46.4 * TILE, y: 12 * TILE },
  south: { name: 'south gate', x: 24 * TILE, y: 27.2 * TILE },
};

export interface WaveRow {
  /** Which wave of the night this group belongs to, from 1. Groups of one wave arrive together. */
  wave: number;
  /** Game minutes after the night begins. */
  at: number;
  gate: keyof typeof GATES;
  /** A row id in monsters.ts. */
  monster: string;
  count: number;
}

/**
 * The first night (day 4): a small one, three days after he arrived, so that the town's mage learns what a night
 * is before the big one. One of each monster comes, so nothing on the later nights is new.
 */
export const FIRST_NIGHT: WaveRow[] = [
  { wave: 1, at: 6, gate: 'east', monster: 'bramble-imp', count: 2 },
  { wave: 2, at: 45, gate: 'south', monster: 'bramble-imp', count: 2 },
  { wave: 2, at: 48, gate: 'east', monster: 'capling', count: 1 },
  { wave: 3, at: 90, gate: 'east', monster: 'lantern-shade', count: 1 },
  { wave: 3, at: 94, gate: 'south', monster: 'bramble-imp', count: 2 },
];

/** Every night after the first. */
export const WAVES: WaveRow[] = [
  { wave: 1, at: 6, gate: 'east', monster: 'bramble-imp', count: 2 },
  { wave: 2, at: 40, gate: 'south', monster: 'bramble-imp', count: 2 },
  { wave: 2, at: 43, gate: 'east', monster: 'capling', count: 1 },
  { wave: 2, at: 43, gate: 'east', monster: 'bramble-imp', count: 1 },
  { wave: 3, at: 80, gate: 'east', monster: 'lantern-shade', count: 1 },
  { wave: 3, at: 80, gate: 'east', monster: 'bramble-imp', count: 1 },
  { wave: 3, at: 84, gate: 'south', monster: 'bramble-imp', count: 2 },
  { wave: 4, at: 120, gate: 'south', monster: 'bramble-imp', count: 2 },
  { wave: 4, at: 120, gate: 'south', monster: 'capling', count: 1 },
  { wave: 4, at: 124, gate: 'east', monster: 'bramble-imp', count: 2 },
  { wave: 4, at: 124, gate: 'east', monster: 'capling', count: 1 },
  { wave: 5, at: 165, gate: 'east', monster: 'lantern-shade', count: 1 },
  { wave: 5, at: 165, gate: 'east', monster: 'bramble-imp', count: 2 },
  { wave: 5, at: 169, gate: 'south', monster: 'bramble-imp', count: 3 },
];

/** The groups of a defense day's night. */
export const wavesOf = (day: number): WaveRow[] => nightNumber(day) <= 1 ? FIRST_NIGHT : WAVES;
/** How many waves that night has. */
export const waveCount = (day: number): number => Math.max(...wavesOf(day).map(w => w.wave));
