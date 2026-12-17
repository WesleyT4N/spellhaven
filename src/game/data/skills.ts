// The skill tree and the levels that pay for it. XP fills a bar; each full bar is a level, and each level after the
// first is one skill point. A point buys one skill. Decided: the tree's first skill is the staff's second rune slot,
// and every other skill opens after it (Twin runes, below). Claude's picks, waiting on Wes's cards: levels with
// a point each, and three branches (magic, fighting, town life). The skills, their numbers and the level sizes are
// Claude's placeholders, to be tuned by playing. skills.ts carries the rules out.

/** The three branches, left to right on the tree. */
export type Branch = 'magic' | 'fight' | 'town';
export const BRANCHES: ReadonlyArray<{ id: Branch; name: string }> = [
  { id: 'magic', name: 'Magic' }, { id: 'fight', name: 'Fighting' }, { id: 'town', name: 'Town life' },
];

/** What a skill changes once learned. Each number is read by the system it names, through skills.ts. */
export interface SkillEffect {
  /** Rune slots on the staff, in all (the second slot is the tree's first skill). */
  slots?: number;
  /** Added to the most health and mana, at once and for good. */
  maxHp?: number;
  maxMana?: number;
  /** Multiplies how long a spell takes to cast, and the mana it costs. */
  castTime?: number;
  manaCost?: number;
  /** Multiplies the damage the mage's spells do. */
  damage?: number;
  /** Multiplies the rest after a dodge before the next one. */
  dodgeRest?: number;
  /** One more of a crop at each harvest, of wood from each felled tree. */
  harvest?: number;
  logs?: number;
  /** Multiplies the gold a request pays. */
  requestGold?: number;
}

export interface SkillRow {
  id: string;
  name: string;
  /** One short line for the tree's side panel. */
  about: string;
  /** null for the root, which sits above the branches. */
  branch: Branch | null;
  /** Its place down its branch, from 1; the root is 0. */
  tier: number;
  /** The skill that must be learned first; none for the root. */
  needs?: string;
  /** The kit sprite drawn in its node (assets/ui/kit/, 24 by 24). */
  icon: string;
  effect: SkillEffect;
}

/** The root skill: the staff's second rune slot. */
export const TWIN_RUNES = 'twin-runes';

export const SKILLS: SkillRow[] = [
  { id: TWIN_RUNES, name: 'Twin runes', about: 'Your staff holds two runes, for spells made of two.', branch: null, tier: 0, icon: 'skill_twin_runes', effect: { slots: 2 } },

  { id: 'quick-casting', name: 'Quick casting', about: 'Spells take a quarter less time to cast.', branch: 'magic', tier: 1, needs: TWIN_RUNES, icon: 'skill_quick_casting', effect: { castTime: 0.75 } },
  { id: 'thrift', name: 'Thrift', about: 'Spells cost a quarter less mana.', branch: 'magic', tier: 2, needs: 'quick-casting', icon: 'skill_thrift', effect: { manaCost: 0.75 } },
  { id: 'deep-well', name: 'Deep well', about: '20 more mana.', branch: 'magic', tier: 3, needs: 'thrift', icon: 'skill_deep_well', effect: { maxMana: 20 } },

  { id: 'sturdy', name: 'Sturdy', about: '20 more health.', branch: 'fight', tier: 1, needs: TWIN_RUNES, icon: 'skill_sturdy', effect: { maxHp: 20 } },
  { id: 'nimble', name: 'Nimble', about: 'Dodge again twice as soon.', branch: 'fight', tier: 2, needs: 'sturdy', icon: 'skill_nimble', effect: { dodgeRest: 0.5 } },
  { id: 'power', name: 'Power', about: 'Spells hit a quarter harder.', branch: 'fight', tier: 3, needs: 'nimble', icon: 'skill_power', effect: { damage: 1.25 } },

  { id: 'green-thumb', name: 'Green thumb', about: 'One more crop from every harvest.', branch: 'town', tier: 1, needs: TWIN_RUNES, icon: 'skill_green_thumb', effect: { harvest: 1 } },
  { id: 'woodcraft', name: 'Woodcraft', about: 'One more wood from every felled tree.', branch: 'town', tier: 2, needs: 'green-thumb', icon: 'skill_woodcraft', effect: { logs: 1 } },
  { id: 'good-neighbour', name: 'Good neighbour', about: 'Requests pay half again in gold.', branch: 'town', tier: 3, needs: 'woodcraft', icon: 'skill_good_neighbour', effect: { requestGold: 1.5 } },
];

/** XP from one level to the next: 20 to reach level 2, then 10 more each level (placeholder). */
export const levelCost = (level: number): number => 10 + 10 * level;
/** The top level: by then every skill can be learned. */
export const MAX_LEVEL = SKILLS.length + 1;
