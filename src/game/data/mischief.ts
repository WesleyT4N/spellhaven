// What magic does to the town's own things when nobody asked for it: the mage's spell of one element lands on a prop
// in one of these stages, the prop changes, and the town may remember it (../mischief.ts). Placeholders.
import type { Tag } from '../effects';
import type { DeedId } from './deeds';
import { BURNT, PLOTS, SCORCHED } from './requestProps';

export interface MischiefRow {
  prop: string;
  tag: Tag;
  /** The stages it works on, and the one it leaves the prop in (see Prop.stages in ../area.ts). */
  from: readonly number[];
  to: number;
  /** What the town remembers of it. Left out: it only puts something right, or is not worth a word. */
  deed?: DeedId;
  /** By the next morning somebody has put it right: the prop is back in this stage. No mistake is ever a job (Wes, 2026-12-21). */
  mended?: number;
}

export const MISCHIEF: readonly MischiefRow[] = [
  { prop: 'lantern', tag: 'fire', from: [0], to: 1, deed: 'lit-lantern' },
  { prop: 'lantern', tag: 'water', from: [1], to: 0, deed: 'lantern-out' },
  { prop: 'hearth', tag: 'water', from: [0], to: 1, deed: 'hearth-out', mended: 0 },
  { prop: 'hearth', tag: 'fire', from: [1], to: 0 },
  { prop: 'forge', tag: 'water', from: [1], to: 0, deed: 'forge-out', mended: 1 },
  { prop: 'forge', tag: 'fire', from: [0], to: 1 },
  { prop: 'washing', tag: 'fire', from: [0, 1], to: SCORCHED, deed: 'burnt-washing', mended: 0 },
  { prop: 'washing', tag: 'water', from: [0], to: 1 },
  { prop: 'washing', tag: 'wind', from: [1], to: 0 },
  { prop: 'cabbages', tag: 'fire', from: [0, 1], to: BURNT, deed: 'burnt-crop', mended: 0 },
  ...PLOTS.map((prop): MischiefRow => ({ prop, tag: 'water', from: [0], to: 1, deed: 'watered-field' })),
];
