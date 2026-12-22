// The things villagers can remember: every kind of deed, what the town makes of it, and who finds it out when nobody
// saw it. What each villager says about it is the script's (entries `news.<deed>.<villager>` and `gossip.<deed>`).
// How deeds are noticed, passed on and kept is in ../memory.ts and ../gossip.ts. The rows and numbers are placeholders.
import { featureName } from '../../features/content';
import { MONSTERS } from './monsters';
import { villagerRow } from './villagers';

/** What people make of it, which picks how a villager takes the news. */
export type Tone = 'good' | 'bad' | 'wonder';

interface DeedShape {
  tone: Tone;
  /** What its `about` names. Left out, it names nothing. */
  about?: 'villager' | 'monster';
  /** Whose thing it was done to. They tell it as their own, and nobody needs to tell them. */
  whose?: string;
  /** The one who finds out by themselves: as the mage comes back into town if it happened outside, else the next morning. */
  finder?: string;
  /** The whole town learns of it at once (everyone was in the inn). */
  all?: boolean;
  /** What is counted, one and many ("tree", "trees"), for a deed whose number is worth telling. A monster has its own name. */
  noun?: readonly [string, string];
}

const DEED_TABLE = {
  // magic on the town's own things
  'lit-lantern': { tone: 'good' },
  'lantern-out': { tone: 'bad', finder: 'wick' },
  'hearth-out': { tone: 'bad', whose: 'maren', finder: 'maren' },
  'forge-out': { tone: 'bad', whose: 'isolde', finder: 'isolde' },
  'burnt-washing': { tone: 'bad', finder: 'maren' },
  'burnt-crop': { tone: 'bad', whose: 'tobin', finder: 'tobin' },
  'lit-hay': { tone: 'bad', whose: 'tobin', finder: 'tobin' },
  'watered-field': { tone: 'good', finder: 'tobin' },
  // magic on the villagers
  soaked: { tone: 'wonder', about: 'villager' },
  muddied: { tone: 'wonder', about: 'villager' },
  healed: { tone: 'good', about: 'villager' },
  helped: { tone: 'good', about: 'villager' },
  // out of town
  beat: { tone: 'good', about: 'monster', finder: 'fen' },
  felled: { tone: 'wonder', finder: 'wick', noun: ['tree', 'trees'] },
  'dug-deep': { tone: 'wonder', finder: 'isolde', noun: ['floor', 'floors'] },
  fainted: { tone: 'bad', finder: 'maren' },
  // the defense nights
  'beat-boss': { tone: 'good', about: 'monster', all: true },
  'held-night': { tone: 'good', all: true },
  'lost-night': { tone: 'bad', all: true },
  'hurt-night': { tone: 'bad', about: 'villager', all: true },
  // the town growing (features/growing/); the one it is about may be a newcomer
  'raised-building': { tone: 'good', about: 'villager', finder: 'wick' },
  'newcomer-settled': { tone: 'good', about: 'villager', finder: 'maren' },
} as const satisfies Record<string, DeedShape>;

export type DeedId = keyof typeof DEED_TABLE;
export interface DeedRow extends DeedShape { id: DeedId }

export const isDeedId = (id: string): id is DeedId => Object.hasOwn(DEED_TABLE, id);
export const DEEDS: readonly DeedRow[] = Object.entries(DEED_TABLE).flatMap(([id, row]) => (isDeedId(id) ? [{ id, ...row }] : []));
/** A deed's row. */
export const deedRow = (id: DeedId): DeedRow => ({ id, ...DEED_TABLE[id] });

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'a dozen'];
/** A number as somebody would say it: exact up to a dozen, then rounder and rounder. */
export function sayNumber(n: number): string {
  const whole = Math.max(0, Math.round(n));
  return NUMBERS[whole] ?? (whole < 20 ? 'fifteen' : whole < 35 ? 'twenty' : whole < 80 ? 'fifty' : 'a hundred');
}

/** Who a deed was about, by name: a villager's, or a monster's. */
export function aboutName(row: DeedRow, about: string): string {
  if (row.about === 'monster') return MONSTERS.find(m => m.id === about)?.name ?? about;
  return villagerRow(about)?.name ?? featureName(about) ?? about;
}

/** "three Bramble Imps", "one tree": a deed's number with what was counted. Empty for a deed that is not counted. */
export function countWords(row: DeedRow, about: string, n: number): string {
  const name = aboutName(row, about);
  const [one, many] = row.noun ?? (row.about === 'monster' ? [name, `${name}s`] : ['', '']);
  return one ? `${sayNumber(n)} ${n === 1 ? one : many}` : '';
}
