// The skill tree and the levels that pay for it. XP fills a bar; each full bar is a level, and each level after the
// first is one skill point. A skill costs one, two or three points. Wes decided on cards: levels with a point each;
// three branches (magic, fighting, town life); and, once filling the tree proved too quick, that it goes slower, that
// the stronger skills cost more and that there are many more of them. Decided (Wes, 2026-12-23): the staff's second
// rune slot is a later skill, for the middle of the game, where it had been the tree's first. It is the last one down
// Magic, eleven points deep, which is some time in the second week. The skills, their numbers and the level sizes are
// Claude's placeholders, to be tuned by playing. skills.ts carries the rules out.

/** The three branches, left to right on the tree. */
export type Branch = 'magic' | 'fight' | 'town';
export const BRANCHES: ReadonlyArray<{ id: Branch; name: string }> = [
  { id: 'magic', name: 'Magic' }, { id: 'fight', name: 'Fighting' }, { id: 'town', name: 'Town life' },
];

/** What a skill changes once learned. Each number is read by the system it names, through skills.ts. */
export interface SkillEffect {
  /** Rune slots on the staff, in all (the second slot is Twin runes, at the foot of Magic). */
  slots?: number;
  /** Added to the most health and mana, at once and for good. */
  maxHp?: number;
  maxMana?: number;
  /** Multiplies how long a spell takes to cast, and the mana it costs. */
  castTime?: number;
  manaCost?: number;
  /** Multiplies the damage the mage's spells do. */
  damage?: number;
  /** Multiplies the damage the mage takes, and what a spell does on top to a monster weak to it. */
  hurtTaken?: number;
  weakDamage?: number;
  /** Multiplies the rest after a dodge before the next one, the steps between points of mana coming back, and how fast he walks as he casts. */
  dodgeRest?: number;
  manaRest?: number;
  castWalk?: number;
  /** Every spell of this many costs no mana. */
  freeEvery?: number;
  /** Once a day, a knockout leaves him standing with this share of his health. */
  secondBreath?: number;
  /** One more of a crop at each harvest, of wood from each felled tree, of what a broken rock drops. */
  harvest?: number;
  logs?: number;
  rocks?: number;
  /** Multiplies the gold a request pays, what the store pays, and the friendship he earns. */
  requestGold?: number;
  sellGold?: number;
  friendship?: number;
}

export interface SkillRow {
  id: string;
  name: string;
  /** One short line for the tree's side panel. */
  about: string;
  branch: Branch;
  /** Its place down its branch, from 1. */
  tier: number;
  /** Where a tier has two skills side by side: the left one or the right one. */
  side?: 'left' | 'right';
  /** The skills that open it: any one of them is enough. None for the first of a branch. */
  needs: readonly string[];
  /** The skill points it costs. */
  cost: number;
  /** The kit sprite drawn in its node (assets/ui/kit/, 28 by 28). */
  icon: string;
  effect: SkillEffect;
}

/** The staff's second rune slot. */
export const TWIN_RUNES = 'twin-runes';

export const SKILLS: SkillRow[] = [
  { id: 'quick-casting', name: 'Quick casting', about: 'Spells take a quarter less time to cast.', branch: 'magic', tier: 1, needs: [], cost: 1, icon: 'skill_quick_casting', effect: { castTime: 0.75 } },
  { id: 'thrift', name: 'Thrift', about: 'Spells cost a quarter less mana.', branch: 'magic', tier: 2, side: 'left', needs: ['quick-casting'], cost: 2, icon: 'skill_thrift', effect: { manaCost: 0.75 } },
  { id: 'deep-well', name: 'Deep well', about: '20 more mana.', branch: 'magic', tier: 2, side: 'right', needs: ['quick-casting'], cost: 2, icon: 'skill_deep_well', effect: { maxMana: 20 } },
  { id: 'walking-words', name: 'Walking words', about: 'Walk faster while you cast.', branch: 'magic', tier: 3, side: 'left', needs: ['thrift'], cost: 2, icon: 'skill_walking_words', effect: { castWalk: 1.75 } },
  { id: 'fresh-spring', name: 'Fresh spring', about: 'Mana comes back a third faster.', branch: 'magic', tier: 3, side: 'right', needs: ['deep-well'], cost: 2, icon: 'skill_fresh_spring', effect: { manaRest: 0.75 } },
  { id: 'free-magic', name: 'Free magic', about: 'Every fifth spell costs no mana.', branch: 'magic', tier: 4, needs: ['walking-words', 'fresh-spring'], cost: 3, icon: 'skill_free_magic', effect: { freeEvery: 5 } },
  { id: TWIN_RUNES, name: 'Twin runes', about: 'Your staff holds two runes, for spells made of two.', branch: 'magic', tier: 5, needs: ['free-magic'], cost: 3, icon: 'skill_twin_runes', effect: { slots: 2 } },

  { id: 'sturdy', name: 'Sturdy', about: '20 more health.', branch: 'fight', tier: 1, needs: [], cost: 1, icon: 'skill_sturdy', effect: { maxHp: 20 } },
  { id: 'nimble', name: 'Nimble', about: 'Dodge again twice as soon.', branch: 'fight', tier: 2, side: 'left', needs: ['sturdy'], cost: 2, icon: 'skill_nimble', effect: { dodgeRest: 0.5 } },
  { id: 'thick-cloak', name: 'Thick cloak', about: 'Hits hurt you a fifth less.', branch: 'fight', tier: 2, side: 'right', needs: ['sturdy'], cost: 2, icon: 'skill_thick_cloak', effect: { hurtTaken: 0.8 } },
  { id: 'power', name: 'Power', about: 'Spells hit a quarter harder.', branch: 'fight', tier: 3, side: 'left', needs: ['nimble'], cost: 2, icon: 'skill_power', effect: { damage: 1.25 } },
  { id: 'keen-eye', name: 'Keen eye', about: 'The right element hurts monsters even more.', branch: 'fight', tier: 3, side: 'right', needs: ['thick-cloak'], cost: 2, icon: 'skill_keen_eye', effect: { weakDamage: 1.25 } },
  { id: 'second-breath', name: 'Second breath', about: 'Once a day, get straight up from a knockout.', branch: 'fight', tier: 4, needs: ['power', 'keen-eye'], cost: 3, icon: 'skill_second_breath', effect: { secondBreath: 0.4 } },

  { id: 'green-thumb', name: 'Green thumb', about: 'One more crop from every harvest.', branch: 'town', tier: 1, needs: [], cost: 1, icon: 'skill_green_thumb', effect: { harvest: 1 } },
  { id: 'woodcraft', name: 'Woodcraft', about: 'One more wood from every felled tree.', branch: 'town', tier: 2, side: 'left', needs: ['green-thumb'], cost: 2, icon: 'skill_woodcraft', effect: { logs: 1 } },
  { id: 'rock-reader', name: 'Rock reader', about: 'One more stone, ore or crystal from every rock.', branch: 'town', tier: 2, side: 'right', needs: ['green-thumb'], cost: 2, icon: 'skill_rock_reader', effect: { rocks: 1 } },
  { id: 'good-neighbour', name: 'Good neighbour', about: 'Requests pay half again in gold.', branch: 'town', tier: 3, side: 'left', needs: ['woodcraft'], cost: 2, icon: 'skill_good_neighbour', effect: { requestGold: 1.5 } },
  { id: 'haggler', name: 'Haggler', about: 'The store pays a quarter more.', branch: 'town', tier: 3, side: 'right', needs: ['rock-reader'], cost: 2, icon: 'skill_haggler', effect: { sellGold: 1.25 } },
  { id: 'dear-friend', name: 'Dear friend', about: 'Friendships grow half again as fast.', branch: 'town', tier: 4, needs: ['good-neighbour', 'haggler'], cost: 3, icon: 'skill_dear_friend', effect: { friendship: 1.5 } },
];

/** XP from one level to the next (placeholders): 12 to reach level 2, which casting each rune by itself once pays for, then 25, and 30 from there on. */
export const levelCost = (level: number): number => (level === 1 ? 12 : level === 2 ? 25 : 30);
/** The top level: by then there is a point for every skill. */
export const MAX_LEVEL = SKILLS.reduce((n, s) => n + s.cost, 0) + 1;
