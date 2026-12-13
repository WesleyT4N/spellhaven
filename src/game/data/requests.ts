// The request table. Stream G (requests and rewards) owns it. The ten rows are the drafts in the design doc's
// Villagers tab ("The ten requests for the first week"): who asks, where it comes from and the ways to solve it
// follow that table. Every line of text, every number, the days and the spots on the map are placeholders for Wes
// to edit. How a request is opened, solved and paid is in ../requests.ts.
import type { Feet } from '../actors';
import { TILE } from '../area';
import type { Tag, Target } from '../effects';
import type { Reward } from '../progress';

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
  /** A line that points at a way to solve it, shown in the log. */
  hint?: string;
  /** A spell whose grimoire hint is given when the request is taken. */
  hintSpell?: string;
  goal: Goal;
  reward: Reward;
  /** Hearts of friendship with `from` on finishing it. */
  hearts: number;
  /** Prop stages set when the request opens, and when it ends in any way. */
  opens?: PropStage[];
  after?: PropStage[];
  /** An effect that ruins the request if the mage lands it: it fails, the villager says `line`, and `after` is set instead. */
  spoil?: { tag: Tag; target: Target; line: string; after?: PropStage[] };
  /** Something put on the map while the request is open: an actor on the wild side that spells can hurt and shove. */
  spawn?: { id: string; row: string; x: number; y: number; hp: number; feet: Feet };
}

const prop = (id: string): Target => ({ kind: 'prop', id });
const actor = (id: string): Target => ({ kind: 'actor', id });
const PLOTS = [1, 2, 3, 4, 5, 6].map(n => `plot-${n}`);

/** XP for a finished request. Placeholder: three requests reach the fourth rune by themselves. */
const XP = 10;

export const REQUESTS: RequestRow[] = [
  {
    id: 'wick-lantern', title: 'Light the lantern', from: 'wick', source: 'talk', day: 1, openDays: 7, area: 'town',
    text: 'Wick wants to see real magic. Light the lantern in the square.',
    ask: 'Can you really do magic? Prove it! Light the old lantern in the square. Nobody has lit it in ages.',
    remind: 'The lantern is the one by the well. Go on, light it! I will watch from here.',
    thanks: 'You did it! It is so bright! I told Gran you were a real mage. Here, this is from my jar.',
    hint: 'Any fire that reaches the lantern will light it.', hintSpell: 'fireball',
    goal: { kind: 'tag', tag: 'fire', target: prop('lantern'), stage: 1 },
    reward: { gold: 10, xp: XP }, hearts: 1,
  },
  {
    id: 'tobin-plots', title: 'Water the field', from: 'tobin', source: 'board', day: 2, openDays: 3, area: 'town',
    text: 'The field is bone dry and my back is no better. Would the mage water all six plots? Tobin',
    ask: 'The field is bone dry. If you could water all six plots, I would be grateful.',
    remind: 'All six plots want water, mage. A spell that spreads wide would save you some walking.',
    thanks: 'Look at them drink. That is the best the field has looked all month. Take these, and my thanks.',
    hint: 'Water on each plot, or one wide spell that carries water over several at once.', hintSpell: 'mist',
    goal: { kind: 'all', of: PLOTS.map(id => ({ kind: 'tag', tag: 'water', target: prop(id), stage: 1 } as Goal)) },
    reward: { gold: 20, xp: XP, items: [{ item: 'turnip', count: 3 }] }, hearts: 1,
  },
  {
    id: 'maren-hearth', title: 'Relight the hearth', from: 'maren', source: 'board', day: 2, openDays: 2, area: 'town',
    text: 'The cooking hearth went out in the night and the wood is all damp. It must burn before supper. Maren',
    ask: 'The hearth went out in the night. I need it burning before supper.',
    remind: 'The hearth is still cold. A flame would do it, or three bundles of dry firewood from the forest.',
    thanks: 'There it goes. Supper is saved, and half the town with it. Sit down, this bowl is yours.',
    hint: 'A fire spell on the hearth, or bring Maren three bundles of firewood from the forest.',
    goal: { kind: 'any', of: [{ kind: 'tag', tag: 'fire', target: prop('hearth') }, { kind: 'items', item: 'firewood', count: 3 }] },
    reward: { gold: 15, xp: XP, items: [{ item: 'stew', count: 1 }] }, hearts: 1,
    opens: [{ prop: 'hearth', stage: 1 }], after: [{ prop: 'hearth', stage: 0 }],
  },
  {
    id: 'tobin-beetles', title: 'Clear the beetles', from: 'tobin', source: 'talk', day: 3, openDays: 3, area: 'town',
    text: 'Beetles are at Tobin\'s cabbages. Clear them off without wrecking the crop.',
    ask: 'Beetles are at my cabbages. Could you clear them off? Gently, mind. No fire near the crop.',
    remind: 'The beetles are still chewing. A puff of wind or a good wash should shift them. No fire!',
    thanks: 'Not a beetle left, and not a leaf harmed. That is a tidy bit of work, mage.',
    hint: 'Blow them off with wind or wash them off with water. Fire would ruin the cabbages.',
    goal: { kind: 'any', of: [{ kind: 'tag', tag: 'wind', target: prop('cabbages') }, { kind: 'tag', tag: 'water', target: prop('cabbages') }] },
    reward: { gold: 20, xp: XP }, hearts: 1,
    opens: [{ prop: 'cabbages', stage: 1 }], after: [{ prop: 'cabbages', stage: 0 }],
    spoil: { tag: 'fire', target: prop('cabbages'), line: 'My cabbages! I said no fire. Well. The beetles are gone, I will give you that.', after: [{ prop: 'cabbages', stage: 2 }] },
  },
  {
    id: 'isolde-thorns', title: 'Thorns for nails', from: 'isolde', source: 'board', day: 3, openDays: 4, area: 'town',
    text: 'Wanted: three Bramble Imp thorns. They make better gate nails than iron does. Isolde, at the forge',
    ask: 'I need three Bramble Imp thorns for the gate nails. The imps are out in the forest.',
    remind: 'Three thorns, mage. The imps in the forest shed them when they are beaten.',
    thanks: 'Three good thorns. These will hold a gate better than any nail of mine. Here is your pay.',
    hint: 'Beat Bramble Imps in the forest and bring Isolde three thorns.',
    goal: { kind: 'items', item: 'thorn', count: 3 },
    reward: { gold: 30, xp: XP }, hearts: 1,
  },
  {
    id: 'isolde-forge', title: 'Heat the forge', from: 'isolde', source: 'board', day: 4, openDays: 3, area: 'town',
    text: 'My forge will not get hot enough for the gate hinges. A fire wants air. Can the mage help? Isolde',
    ask: 'The forge will not get hot enough for the gate hinges. A fire wants air, my mother used to say.',
    remind: 'Still too cool for hinges. A fire wants air. Or a great deal more fire.',
    thanks: 'Now that is a forge! Stand back, I have hinges to make. Your pay is on the anvil.',
    hint: 'Fire and wind together on the forge, or three fire spells on it.', hintSpell: 'flame-gust',
    goal: { kind: 'any', of: [
      { kind: 'all', of: [{ kind: 'tag', tag: 'fire', target: prop('forge') }, { kind: 'tag', tag: 'wind', target: prop('forge') }] },
      { kind: 'tag', tag: 'fire', target: prop('forge'), count: 3 },
    ] },
    reward: { gold: 25, xp: XP }, hearts: 1,
    after: [{ prop: 'forge', stage: 1 }],
  },
  {
    id: 'maren-tree', title: 'Clear the east road', from: 'maren', source: 'board', day: 4, openDays: 3, area: 'town',
    text: 'A tree came down across the east road in the night. No cart can pass. Please clear it. Maren',
    ask: 'A tree came down across the east road. No cart can get past it.',
    remind: 'The tree is still across the east road. Burn it, shift it or shove it, I do not mind which.',
    thanks: 'The road is open again. The carter sends his thanks, and I send this.',
    hint: 'Burn it away, shift it with earth twice, or shove it off the road with wind.',
    goal: { kind: 'any', of: [
      { kind: 'defeat', monster: 'fallen-tree', count: 1 },
      { kind: 'tag', tag: 'earth', target: actor('fallen-tree'), count: 2 },
      { kind: 'push', actor: 'fallen-tree', dist: 56 },
    ] },
    reward: { gold: 30, xp: XP }, hearts: 1,
    spawn: { id: 'fallen-tree', row: 'fallen-tree', x: 31.5 * TILE, y: 11.5 * TILE, hp: 20, feet: { halfW: 28, halfD: 6 } },
  },
  {
    id: 'wick-cat', title: 'The cat on the roof', from: 'wick', source: 'talk', day: 5, openDays: 3, area: 'town',
    text: 'The inn cat is stuck on the roof. Get her down safely.',
    ask: 'Pepper is stuck on the inn roof and she will not come down! Can you get her? Please?',
    remind: 'Pepper is still up there. She likes fish. And climbing things. Not the wind, much.',
    thanks: 'Pepper! You got her down! She is purring, look. You are the best mage there ever was.',
    hint: 'Grow her a way down with earth, nudge her with wind, or bring Wick a fish to coax her.',
    goal: { kind: 'any', of: [
      { kind: 'tag', tag: 'earth', target: prop('cat-roof') }, { kind: 'tag', tag: 'wind', target: prop('cat-roof') },
      { kind: 'items', item: 'fish', count: 1 },
    ] },
    reward: { gold: 5, xp: XP }, hearts: 2,
    opens: [{ prop: 'cat-roof', stage: 1 }, { prop: 'cat-ground', stage: 1 }], after: [{ prop: 'cat-roof', stage: 0 }, { prop: 'cat-ground', stage: 0 }],
  },
  {
    id: 'fen-wound', title: 'Fen\'s old wound', from: 'fen', source: 'talk', day: 5, openDays: 3, area: 'town',
    text: 'Old Fen\'s wound is aching again. Ease it.',
    ask: 'This old wound aches when the weather turns. The last mage eased it with water and earth, somehow.',
    remind: 'Still aching. Water and earth, the last one used. Or a red potion, if you ever brew one.',
    thanks: 'Ah. That is better than it has felt in years. A word for the seventh night: they come for the inn. Guard its door.',
    hint: 'A healing spell cast beside him, or bring him a healing potion.', hintSpell: 'heal',
    goal: { kind: 'any', of: [{ kind: 'tag', tag: 'heal', target: actor('fen') }, { kind: 'items', item: 'potion-red', count: 1 }] },
    reward: { gold: 20, xp: XP }, hearts: 1,
  },
  {
    // Waits on the defense night stream: nothing reports these two deeds yet, so today it can only run out.
    id: 'fen-wards', title: 'Ward the gates', from: 'fen', source: 'board', day: 6, openDays: 1, area: 'town',
    text: 'The gates will not hold on their own. Set a ward or a trap at each of the two gates before nightfall. Fen',
    ask: 'The gates will not hold on their own. Set a ward or a trap at each before nightfall.',
    remind: 'Both gates, mage. A ward or a trap at each, before the dark comes.',
    thanks: 'Both gates warded. Good. Now we will see what the night brings.',
    hint: 'Any ward or trap at the east gate and at the south gate.',
    goal: { kind: 'all', of: [{ kind: 'deed', deed: 'ward-east-gate' }, { kind: 'deed', deed: 'ward-south-gate' }] },
    reward: { gold: 40, xp: XP }, hearts: 1,
  },
];

export const requestRow = (id: string): RequestRow | undefined => REQUESTS.find(r => r.id === id);
