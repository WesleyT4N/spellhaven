// What villagers ask because of something that happened. Each row waits for a deed (deeds.ts) to reach its villager,
// by their own eyes or by gossip, and then becomes a request like any other (../requests.ts opens, counts and pays
// it; ../gossip.ts decides when). The words are the script's, `asked.<id>.*`, and say who the news came from.
// No row waits for a mistake: villagers only tease the mage about those (Wes, 2026-12-21). Who asks what, and every
// number, is a placeholder.
import type { DeedId } from './deeds';
import { VILLAGERS } from './villagers';
import { actor, BRAMBLES, DAMP, PLOTS, prop } from './requestProps';
import type { Bare, Goal } from './requests';

/** Why an ask is made: the deed that has to reach the villager, and what else must hold then. */
export interface Because {
  deed: DeedId;
  /** Only when it was done to this one (a villager's id or a monster's row), or to anybody but this one. */
  about?: string;
  not?: string;
  /** Only while a prop of the ask's area is still in this stage: nobody asks for what has been put right. */
  while?: { prop: string; stage: number };
  /** Asked again as soon as it happens again. Left out, the same ask waits ASK.again days. */
  often?: boolean;
  /** The entries its words are under in the script, when several rows share them. */
  words?: string;
}
export type AskRow = Omit<Bare, 'spoil' | 'because'> & { because: Because };

/** What an ask pays beside its gold (placeholders, between a daily job's and a week's request's), and how many days pass before the same one comes again. */
export const ASK = { xp: 6, hearts: 0.5, openDays: 2, again: 5 };

const ask = (id: string, from: string, because: Because, gold: number, goal: Goal, more: Partial<Omit<Bare, 'spoil' | 'because'>> = {}): AskRow =>
  ({ id: `asked-${id}`, from, source: 'talk', day: 0, openDays: ASK.openDays, area: 'town', goal, reward: { gold, xp: ASK.xp }, hearts: ASK.hearts, because: { words: id, ...because }, ...more });
const tag = (t: Extract<Goal, { kind: 'tag' }>['tag'], id: string, more: { count?: number; stage?: number } = {}): Goal => ({ kind: 'tag', tag: t, target: prop(id), ...more });

export const ASKS: AskRow[] = [
  // --- what one thing leads to
  ask('splash', 'wick', { deed: 'soaked', not: 'wick' }, 5, { kind: 'tag', tag: 'water', target: actor('wick') }),
  ask('rain', 'tobin', { deed: 'soaked' }, 14, { kind: 'all', of: PLOTS.map(id => tag('water', id, { stage: 1 })) }, { waitsFor: 'tobin-plots', opens: PLOTS.map(id => ({ prop: id, stage: 0 })) }),
  ask('brambles', 'fen', { deed: 'lit-lantern' }, 14, { kind: 'all', of: BRAMBLES.map((p): Goal => ({ kind: 'stage', prop: p, stage: 1, by: 'fire' })) }, { area: 'forest', opens: BRAMBLES.map(p => ({ prop: p, stage: 0 })) }),
  ask('sheets', 'maren', { deed: 'helped', not: 'maren', while: { prop: 'washing', stage: 0 } }, 10, tag('wind', 'washing', { stage: 0 }), { opens: [{ prop: 'washing', stage: DAMP }], after: [{ prop: 'washing', stage: 0 }] }),
  ask('handles', 'isolde', { deed: 'felled' }, 16, { kind: 'items', item: 'wood', count: 3 }),
  ask('stone', 'isolde', { deed: 'dug-deep' }, 16, { kind: 'items', item: 'stone', count: 4 }),
  ask('caplings', 'fen', { deed: 'beat', about: 'bramble-imp' }, 16, { kind: 'defeat', monster: 'capling', count: 2 }, { area: 'forest' }),
  ask('shade', 'fen', { deed: 'beat', about: 'capling' }, 20, { kind: 'defeat', monster: 'lantern-shade', count: 1 }, { area: 'forest' }),
  ask('knees', 'fen', { deed: 'healed', not: 'fen' }, 14, { kind: 'any', of: [{ kind: 'tag', tag: 'heal', target: actor('fen') }, { kind: 'items', item: 'potion-red', count: 1 }] }, { waitsFor: 'fen-wound' }),
  ask('trophy', 'wick', { deed: 'beat-boss' }, 5, { kind: 'items', item: 'thorn', count: 1 }),
  // --- after a night that was lost: whoever was hurt, asked for by somebody else
  ...VILLAGERS.map(v => ask(`mend-${v.id}`, v.id === 'maren' ? 'wick' : 'maren', { deed: 'hurt-night', about: v.id, words: 'mend', often: true }, 10, { kind: 'any', of: [{ kind: 'tag', tag: 'heal', target: actor(v.id) }, { kind: 'items', item: 'potion-red', count: 1 }] })),
];
