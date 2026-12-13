// The starting five. Stream C owns this table. Decided: each has two spots a day, one for work by day and home
// in the evening. The spots and HP are placeholders (the daytime spots are where they have stood so far).
import { TILE } from '../area';

export interface VillagerRow {
  id: string;
  name: string;
  /** Path under assets/. */
  sprite: string;
  hp: number;
  /** The area both spots are in. */
  area: string;
  /** Where they stand by day and in the evening, in map pixels. */
  day: { x: number; y: number };
  evening: { x: number; y: number };
}

const at = (tx: number, ty: number): { x: number; y: number } => ({ x: tx * TILE, y: ty * TILE });
const row = (id: string, name: string, day: { x: number; y: number }, evening: { x: number; y: number }): VillagerRow =>
  ({ id, name, sprite: `villagers/${id}.png`, hp: 30, area: 'town', day, evening });

export const VILLAGERS: VillagerRow[] = [
  row('maren', 'Maren', at(16.5, 10.8), at(16, 9.6)),
  row('fen', 'Old Fen', at(25.6, 10.4), at(24, 9.6)),
  row('isolde', 'Isolde', at(27.5, 13.2), at(22.6, 9.6)),
  row('wick', 'Wick', at(21.5, 15.5), at(9.8, 17.9)),
  row('tobin', 'Tobin', at(7, 20.5), at(8.5, 17.9)),
];
