// The request table. Stream G (requests and rewards) owns it. The ten rows are the drafts in the design doc's
// Villagers tab ("The ten requests for the first week"): who asks, where it comes from and the ways to solve it
// follow that table. Every number, the days and the spots on the map are placeholders for Wes
// to edit. The words are not here: every line of a request is in the script (script/script.json, see ../script.ts). How a request is opened, solved and paid is in ../requests.ts, and how each kind of goal is counted in ../goals.ts.
import type { Feet } from '../actors';
import { TILE } from '../area';
import type { Tag, Target } from '../effects';
import type { Reward } from '../progress';
import { line } from '../script';
import { ASKS, type Because } from './asks';
import { actor, BOULDER, BOULDER_BREAKS, BRAMBLES, BURNED, DAMP, HAY, PLOTS, prop, SCORCHED, TARGET_BOLT, TARGET_SPRAY } from './requestProps';

/** A small condition. 'any' is what gives a request more than one solution. */
export type Goal =
  /**
   * An effect with this tag, landed by the mage, reaches this target `count` times (once when left out). With a
   * `stage`, the prop it reaches is put in that stage when the count is met (a plot turns wet, a lantern lit).
   */
  | { kind: 'tag'; tag: Tag; target: Target; count?: number; stage?: number }
  /** Items handed over by talking to the villager who asked. Only at the top of a goal or under 'any'. */
  | { kind: 'items'; item: string; count: number }
  /** Actors of one row (a monster id, or the row of something the request put on the map) defeated by the mage. */
  | { kind: 'defeat'; monster: string; count: number }
  /** An actor shoved this many pixels in all by the mage's spells. */
  | { kind: 'push'; actor: string; dist: number }
  /** Something another system reports with noteDeed (a ward set at a gate). */
  | { kind: 'deed'; deed: string }
  /**
   * A prop of the request's area is in this stage, however it got there (brambles burned away). `by` is the tag that
   * usually gets it there, for the quest log's picture of how to do it; the rule does not read it.
   */
  | { kind: 'stage'; prop: string; stage: number; by?: Tag }
  /**
   * Put out every fire on these props (states.ts: they catch fire). Counts each fire the mage douses or smothers, out
   * of those put out and those still Burning, so a fire fanned onto the next one adds to the job. Met once none burns.
   */
  | { kind: 'quench'; props: string[] }
  /**
   * Keep the tide off this prop of the request's area (tide.ts) until high water has passed. Met when the tide turns
   * with the prop still dry; the request fails (spoiled) the moment the sea covers it. Counted wherever the mage is.
   */
  | { kind: 'tide'; prop: string }
  | { kind: 'any'; of: Goal[] }
  | { kind: 'all'; of: Goal[] };

/** A prop of the request's area and the stage to put it in (see Prop.stages in ../area.ts). */
export interface PropStage { prop: string; stage: number }

export interface RequestRow {
  id: string;
  /** A few words for the board, the log and the HUD. */
  title: string;
  /** Villager id. */
  from: string;
  /** Where it is offered: the request board or by talking to the villager. */
  source: 'board' | 'talk';
  /** The day it appears, and how many days it stays open (1 = that day only). */
  day: number;
  openDays: number;
  /** The area its props and targets are in. Effects only count while the mage is there. */
  area: string;
  /** What is asked, as the note on the board and in the log. */
  text: string;
  /** What the villager says: asking (a talk request's offer), while it is open, and once it is done. */
  ask: string;
  remind: string;
  thanks: string;
  /** A spell whose grimoire hint is given when the request is taken. */
  hintSpell?: string;
  goal: Goal;
  reward: Reward;
  /** Hearts of friendship with `from` on finishing it. */
  hearts: number;
  /** Prop stages set when the request opens, and when it ends in any way. */
  opens?: PropStage[];
  after?: PropStage[];
  /**
   * An effect that ruins the request if the mage lands it: it fails, the villager says `line`, and `after` is set
   * instead. A request with a 'tide' goal is ruined by the sea instead, and its spoil has no tag or target.
   */
  spoil?: { tag?: Tag; target?: Target; line: string; after?: PropStage[] };
  /**
   * A small daily job: it has no day of its own. Each morning from DAILY.from the rules pick one for the board and
   * one a villager asks for by talking (../requests.ts), and it is gone the next morning, done or not.
   */
  daily?: boolean;
  /**
   * A daily job that reuses something a request of the week also changes (the lantern, the plots) waits until that
   * request is over: its id.
   */
  waitsFor?: string;
  /** Props of its area set Burning as it opens (the hay at Tobin's farm). Their states, and a 'quench' goal's, are cleared when it ends. */
  lights?: string[];
  /** It is about the nights the town is attacked: never asked once those are over. */
  raids?: true;
  /** Asked because of something that happened (asks.ts): it has no day of its own, and opens when the news reaches its villager. */
  because?: Because;
  /** What an ask says when somebody else told them, in place of `ask` ({teller}). */
  heard?: string;
  /** Something put on the map while the request is open: an actor on the wild side that spells can hurt and shove. */
  spawn?: { id: string; row: string; x: number; y: number; hp: number; feet: Feet };
}

/** Isolde's nets on the beach's net flat (areas/beach.ts): set out, and tangled by the sea. */
const NETS_SET = 1, NETS_TANGLED = 2;

/** XP for a finished request. Placeholder. */
const XP = 10;

/** A request as this table writes it: everything but its words, which are the script's. */
export type Bare = Omit<RequestRow, 'title' | 'text' | 'ask' | 'heard' | 'remind' | 'thanks' | 'hint' | 'spoil'> & { spoil?: Omit<NonNullable<RequestRow['spoil']>, 'line'> };

const ROWS: Bare[] = [
  {
    id: 'wick-lantern', from: 'wick', source: 'talk', day: 1, openDays: 7, area: 'town',
    hintSpell: 'fireball',
    goal: { kind: 'tag', tag: 'fire', target: prop('lantern'), stage: 1 },
    reward: { gold: 10, xp: XP }, hearts: 1,
  },
  // the other three elements' first jobs (story.ts, LESSONS): each shows what one element is good for
  {
    id: 'tobin-plots', from: 'tobin', source: 'talk', day: 1, openDays: 4, area: 'town',
    hintSpell: 'sprinkle',
    goal: { kind: 'all', of: PLOTS.map((id): Goal => ({ kind: 'tag', tag: 'water', target: prop(id), stage: 1 })) },
    reward: { gold: 20, xp: XP, items: [{ item: 'turnip', count: 3 }] }, hearts: 1,
  },
  {
    id: 'isolde-boulder', from: 'isolde', source: 'talk', day: 1, openDays: 3, area: 'town',
    hintSpell: 'sprout',
    goal: { kind: 'tag', tag: 'earth', target: prop(BOULDER), count: BOULDER_BREAKS },
    reward: { gold: 10, xp: XP }, hearts: 1,
  },
  {
    // (fire does not spoil this one, as it does the daily job on the same line: he may be casting it for the second time in his life)
    id: 'maren-washing', from: 'maren', source: 'talk', day: 1, openDays: 3, area: 'town',
    hintSpell: 'gust',
    goal: { kind: 'tag', tag: 'wind', target: prop('washing'), stage: 0 },
    reward: { gold: 10, xp: XP }, hearts: 1,
    opens: [{ prop: 'washing', stage: DAMP }], after: [{ prop: 'washing', stage: 0 }],
  },
  {
    // Old Fen's target practice (features/primer): a far target for a bolt, and three close together for a spray
    id: 'fen-targets', from: 'fen', source: 'talk', day: 2, openDays: 2, area: 'town',
    goal: { kind: 'all', of: [{ kind: 'deed', deed: TARGET_BOLT }, { kind: 'deed', deed: TARGET_SPRAY }] },
    reward: { gold: 15, xp: XP }, hearts: 1,
  },
  {
    id: 'maren-hearth', from: 'maren', source: 'board', day: 2, openDays: 2, area: 'town',
    goal: { kind: 'any', of: [{ kind: 'tag', tag: 'fire', target: prop('hearth') }, { kind: 'items', item: 'firewood', count: 3 }] },
    reward: { gold: 15, xp: XP, items: [{ item: 'stew', count: 1 }] }, hearts: 1,
    opens: [{ prop: 'hearth', stage: 1 }], after: [{ prop: 'hearth', stage: 0 }],
  },
  {
    id: 'tobin-beetles', from: 'tobin', source: 'talk', day: 3, openDays: 3, area: 'town',
    goal: { kind: 'any', of: [{ kind: 'tag', tag: 'wind', target: prop('cabbages') }, { kind: 'tag', tag: 'water', target: prop('cabbages') }] },
    reward: { gold: 20, xp: XP }, hearts: 1,
    opens: [{ prop: 'cabbages', stage: 1 }], after: [{ prop: 'cabbages', stage: 0 }],
    spoil: { tag: 'fire', target: prop('cabbages'), after: [{ prop: 'cabbages', stage: 2 }] },
  },
  {
    id: 'isolde-thorns', from: 'isolde', source: 'board', day: 3, openDays: 4, area: 'town',
    goal: { kind: 'items', item: 'thorn', count: 3 },
    reward: { gold: 30, xp: XP }, hearts: 1,
  },
  {
    id: 'isolde-forge', from: 'isolde', source: 'board', day: 4, openDays: 3, area: 'town',
    hintSpell: 'flame-gust',
    goal: { kind: 'any', of: [
      { kind: 'all', of: [{ kind: 'tag', tag: 'fire', target: prop('forge') }, { kind: 'tag', tag: 'wind', target: prop('forge') }] },
      { kind: 'tag', tag: 'fire', target: prop('forge'), count: 3 },
    ] },
    reward: { gold: 25, xp: XP }, hearts: 1,
    after: [{ prop: 'forge', stage: 1 }],
  },
  {
    id: 'maren-tree', from: 'maren', source: 'board', day: 4, openDays: 3, area: 'town',
    goal: { kind: 'any', of: [
      { kind: 'defeat', monster: 'fallen-tree', count: 1 },
      { kind: 'tag', tag: 'earth', target: actor('fallen-tree'), count: 2 },
      { kind: 'push', actor: 'fallen-tree', dist: 56 },
    ] },
    reward: { gold: 30, xp: XP }, hearts: 1,
    spawn: { id: 'fallen-tree', row: 'fallen-tree', x: 36 * TILE, y: 13.5 * TILE, hp: 20, feet: { halfW: 28, halfD: 6 } },
  },
  {
    id: 'wick-cat', from: 'wick', source: 'talk', day: 5, openDays: 3, area: 'town',
    goal: { kind: 'any', of: [
      { kind: 'tag', tag: 'earth', target: prop('cat-roof') }, { kind: 'tag', tag: 'wind', target: prop('cat-roof') },
      { kind: 'items', item: 'fish', count: 1 },
    ] },
    reward: { gold: 5, xp: XP }, hearts: 2,
    opens: [{ prop: 'cat-roof', stage: 1 }, { prop: 'cat-ground', stage: 1 }], after: [{ prop: 'cat-roof', stage: 0 }, { prop: 'cat-ground', stage: 0 }],
  },
  {
    id: 'fen-wound', from: 'fen', source: 'talk', day: 5, openDays: 3, area: 'town',
    hintSpell: 'heal',
    goal: { kind: 'any', of: [{ kind: 'tag', tag: 'heal', target: actor('fen') }, { kind: 'items', item: 'potion-red', count: 1 }] },
    reward: { gold: 20, xp: XP }, hearts: 1,
  },
  {
    // Waits on the defense night stream: nothing reports these two deeds yet, so today it can only run out.
    id: 'fen-wards', from: 'fen', source: 'board', day: 6, openDays: 1, area: 'town', raids: true,
    goal: { kind: 'all', of: [{ kind: 'deed', deed: 'ward-east-gate' }, { kind: 'deed', deed: 'ward-south-gate' }] },
    reward: { gold: 40, xp: XP }, hearts: 1,
  },
];

/**
 * Give a request its words from the script: entries `request.<id>.title`, `.note` (the note on the board and in the
 * log), `.ask`, `.remind`, `.thanks` and, where fire or the like can ruin it, `.spoiled`.
 */
function worded(row: Bare): RequestRow {
  const say = (part: string): string => line(`request.${row.id}.${part}`);
  const { spoil, ...rest } = row;
  const full: RequestRow = { ...rest, title: say('title'), text: say('note'), ask: say('ask'), remind: say('remind'), thanks: say('thanks') };
  if (spoil) full.spoil = { ...spoil, line: say('spoiled') };
  return full;
}

/** The requests of the first week. */
export const REQUESTS: RequestRow[] = ROWS.map(worded);

/** Placeholders: the first day with daily jobs (day 1 is the arrival), and what one pays beside its gold. */
export const DAILY = { from: 2, xp: 3, hearts: 0.25 };

const daily = (id: string, from: string, source: 'board' | 'talk', area: string, gold: number, goal: Goal, more: Partial<Bare> = {}): Bare =>
  ({ id: `daily-${id}`, from, source, day: 0, openDays: 1, area, goal, reward: { gold, xp: DAILY.xp }, hearts: DAILY.hearts, daily: true, ...more });
const fetch = (item: string, count: number): Goal => ({ kind: 'items', item, count });
const hunt = (monster: string, count: number): Goal => ({ kind: 'defeat', monster, count });

/**
 * The small daily jobs (decided: villagers post them fresh each morning, on the board and by asking, and they are
 * of three kinds: fetching, hunting and chores done with spells). Which jobs, who asks and every number are
 * placeholders. The words are the script's, as for the week's requests.
 */
const DAILY_ROWS: Bare[] = [
  // fetching: handed over by talking to the villager
  daily('herbs', 'maren', 'board', 'town', 10, fetch('herb', 2)),
  daily('firewood', 'isolde', 'board', 'town', 8, fetch('firewood', 2)),
  daily('redcaps', 'fen', 'board', 'town', 12, fetch('shroom', 2)),
  daily('ore', 'isolde', 'board', 'town', 12, fetch('ore', 1)),
  daily('fish', 'wick', 'talk', 'town', 8, fetch('fish', 1)),
  // hunting: beaten in the forest
  daily('imps', 'fen', 'board', 'forest', 12, hunt('bramble-imp', 2)),
  daily('caplings', 'tobin', 'board', 'forest', 12, hunt('capling', 2)),
  daily('shade', 'fen', 'board', 'forest', 15, hunt('lantern-shade', 1)),
  // chores: a spell on something in the town
  daily('plots', 'tobin', 'talk', 'town', 10, { kind: 'all', of: PLOTS.map((id): Goal => ({ kind: 'tag', tag: 'water', target: prop(id), stage: 1 })) },
    { waitsFor: 'tobin-plots', opens: PLOTS.map(id => ({ prop: id, stage: 0 })) }),
  daily('hearth', 'maren', 'talk', 'town', 8, { kind: 'any', of: [{ kind: 'tag', tag: 'fire', target: prop('hearth') }, fetch('firewood', 2)] },
    { waitsFor: 'maren-hearth', opens: [{ prop: 'hearth', stage: 1 }], after: [{ prop: 'hearth', stage: 0 }] }),
  daily('forge', 'isolde', 'talk', 'town', 10, { kind: 'tag', tag: 'fire', target: prop('forge'), count: 2 },
    { waitsFor: 'isolde-forge', opens: [{ prop: 'forge', stage: 0 }], after: [{ prop: 'forge', stage: 1 }] }),
  daily('lantern', 'wick', 'talk', 'town', 8, { kind: 'tag', tag: 'fire', target: prop('lantern'), stage: 1 },
    { waitsFor: 'wick-lantern', opens: [{ prop: 'lantern', stage: 0 }] }),
  // the washing line waits for Maren's first job on it; the trough has nothing else to wait for
  daily('washing', 'maren', 'talk', 'town', 8, { kind: 'tag', tag: 'wind', target: prop('washing'), stage: 0 },
    { waitsFor: 'maren-washing', opens: [{ prop: 'washing', stage: DAMP }], spoil: { tag: 'fire', target: prop('washing'), after: [{ prop: 'washing', stage: SCORCHED }] } }),
  daily('trough', 'tobin', 'talk', 'town', 8, { kind: 'tag', tag: 'water', target: prop('trough'), stage: 0 }, { opens: [{ prop: 'trough', stage: 1 }] }),
  // chores made for lasting states (states.ts): two bales of Tobin's hay burning, to put out with water or earth (wind
  // fans the fire onto the third), and Fen's brambles on the forest path, to burn away (fire, then wind to spread it)
  daily('hay', 'tobin', 'talk', 'town', 12, { kind: 'quench', props: HAY }, { lights: HAY.slice(0, 2) }),
  daily('brambles', 'fen', 'board', 'forest', 12, { kind: 'all', of: BRAMBLES.map((p): Goal => ({ kind: 'stage', prop: p, stage: BURNED, by: 'fire' })) },
    { opens: BRAMBLES.map(p => ({ prop: p, stage: 0 })) }),
  // a chore made for the tide (tide.ts): Isolde's nets lie on the beach's net flat, which the evening tide floods up a
  // creek; an Earth wall across the creek keeps them dry until the tide turns. Asked only once the mage knows Wall.
  daily('nets', 'isolde', 'talk', 'beach', 15, { kind: 'tide', prop: 'nets' },
    { opens: [{ prop: 'nets', stage: NETS_SET }], after: [{ prop: 'nets', stage: 0 }], spoil: { after: [{ prop: 'nets', stage: NETS_TANGLED }] } }),
];

export const DAILIES: RequestRow[] = DAILY_ROWS.map(worded);

/** What villagers ask because of something that happened (asks.ts): worded like the rest, under `asked.<id>`. */
export const ASKED: RequestRow[] = ASKS.map(row => {
  const say = (part: string): string => line(`asked.${row.because.words ?? row.id}.${part}`);
  return { ...row, title: say('title'), text: say('note'), ask: say('ask'), heard: say('heard'), remind: say('remind'), thanks: say('thanks') };
});

/** Every request there is: the week's, the daily jobs and what is asked because of something that happened. */
export const ALL_REQUESTS: RequestRow[] = [...REQUESTS, ...DAILIES, ...ASKED];

export const requestRow = (id: string): RequestRow | undefined => ALL_REQUESTS.find(r => r.id === id);
