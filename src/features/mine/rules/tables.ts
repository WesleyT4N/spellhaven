// The mine's tables: the rocks earth spells break, the depth bands, each with its own monsters and rocks, and the
// monsters and items the mine brings to the game.
// Decided by Wes (2026-12-19): endless floors with a lift at every fifth, the way down by beating every monster
// on a floor or by finding a hole under a rock (more than one rock hides one, 2026-12-23), earth spells breaking rock (ore takes more hits), and a new group
// of monsters every few floors. Every number here, the bands' floors and what each band holds are placeholders.

import type { ItemRow } from '../../../game/data/items';
import type { MonsterRow } from '../../../game/data/monsters';

/** A lift stop every this many floors: the lift on the mountain goes down to the deepest one reached. */
export const LIFT_EVERY = 5;

export interface RockRow {
  id: string;
  /** Path under assets/: the whole rock. */
  sprite: string;
  /** Its look once it has taken half the hits it can take, split by a crack. */
  cracked: string;
  /** The sprite's size: its foot is the middle of its bottom row of pixels. */
  w: number; h: number;
  /** Chips it takes to break: each earth effect that lands on it chips it by its `chip` (effects.ts). */
  toughness: number;
  /** What it gives when it breaks: an item id, between min and max of it. */
  item: string; min: number; max: number;
}

export const ROCKS: readonly RockRow[] = [
  { id: 'stone', sprite: 'props/mine-stone.png', cracked: 'props/mine-stone-cracked.png', w: 24, h: 17, toughness: 2, item: 'stone', min: 1, max: 2 },
  { id: 'ore', sprite: 'props/mine-ore.png', cracked: 'props/mine-ore-cracked.png', w: 28, h: 26, toughness: 3, item: 'ore', min: 1, max: 2 },
  { id: 'crystal', sprite: 'props/mine-crystal.png', cracked: 'props/mine-crystal-cracked.png', w: 30, h: 30, toughness: 4, item: 'crystal', min: 1, max: 1 },
  { id: 'deepstone', sprite: 'props/mine-deepstone.png', cracked: 'props/mine-deepstone-cracked.png', w: 28, h: 26, toughness: 4, item: 'deepstone', min: 1, max: 1 },
];

export function rockRow(id: string): RockRow {
  const row = ROCKS.find(r => r.id === id);
  if (!row) throw new Error(`no rock "${id}"`);
  return row;
}

/** A depth band: a run of floors with its own monsters and its own mix of rocks. */
export interface Band {
  id: string;
  /** The first floor of the band. It runs until the next band starts (the last one runs on for ever). */
  from: number;
  /** Rows of the monster table that live here, picked at random for each monster. */
  monsters: readonly string[];
  /** How many monsters a floor holds, at least and at most. */
  count: readonly [number, number];
  /** How likely a rock spot is to hold a rock, and the share of each kind of rock (they need not add up to 1). */
  rocks: number;
  /** How likely any other open corner of a room (out of the passages and the entry room) is to hold a loose rock. */
  scatter: number;
  /** How many tries each room (but the entry room) gets at an outcrop of cave rock, one or two corners each way. */
  outcrops: number;
  /** The share of each room's rocks (but the entry room's) with a hole down under them. A room with rocks always has one at least. */
  holes: number;
  mix: Readonly<Record<string, number>>;
}

/**
 * The bands, shallowest first. The upper mine is the first group Wes asked for: Rubble Mites and Drip Slimes. The
 * deep band is a stand-in until the next group is made: the same two with Lantern Shades among them, more of them, and
 * richer rock, deepstone among it.
 */
export const BANDS: readonly Band[] = [
  { id: 'upper', from: 1, monsters: ['rubble-mite', 'drip-slime'], count: [3, 5], rocks: 0.8, scatter: 0.35, outcrops: 10, holes: 1 / 8, mix: { stone: 0.72, ore: 0.22, crystal: 0.06 } },
  { id: 'deep', from: 6, monsters: ['rubble-mite', 'drip-slime', 'lantern-shade'], count: [4, 7], rocks: 0.85, scatter: 0.4, outcrops: 12, holes: 1 / 8, mix: { stone: 0.49, ore: 0.3, crystal: 0.11, deepstone: 0.1 } },
];

/** The band a floor is in. */
export function bandOf(floor: number): Band {
  let band = BANDS[0];
  for (const b of BANDS) if (floor >= b.from) band = b;
  if (!band) throw new Error('no depth bands');
  return band;
}

/** The upper mine's two: a quick biter that comes in a pack, and a slime that spits water from range. Names and every number are placeholders. */
export const MINE_MONSTERS: readonly MonsterRow[] = [
  { id: 'rubble-mite', name: 'Rubble Mite', sprite: 'monsters/rubble-mite.png', hp: 18, speed: 95, behavior: 'chaser', damage: 6, tag: 'earth', weak: 'wind', resists: ['fire', 'earth'],
    notice: 140, range: 30, radius: 20, windup: 22, strike: 10, recover: 40, poise: 1, shove: 1, drops: [{ item: 'stone', chance: 0.7 }, { item: 'crystal', chance: 0.08 }] },
  { id: 'drip-slime', name: 'Drip Slime', sprite: 'monsters/drip-slime.png', hp: 26, speed: 45, behavior: 'spitter', damage: 7, tag: 'water', weak: 'fire', resists: ['water'],
    notice: 160, range: 120, radius: 18, windup: 40, strike: 12, recover: 66, poise: 1, shove: 0.9, drops: [{ item: 'salt', chance: 0.5 }, { item: 'ore', chance: 0.15 }] },
];

/** What only the mine gives. Ore is the game's own: a Lantern Shade drops it too. */
export const MINE_ITEMS: readonly ItemRow[] = [
  { id: 'stone', about: 'A chunk of grey rock broken off a boulder in the mine with an earth spell.', name: 'Stone', icon: 'icon_stone', buy: null, sell: 2 },
  { id: 'crystal', about: 'A pale blue crystal from deep in the mine. It hums faintly when held.', name: 'Cave crystal', icon: 'icon_crystal', buy: null, sell: 15 },
  { id: 'deepstone', about: 'A dark, heavy block from the mine\'s deepest floors. The top of a tower could stand on it.', name: 'Deepstone', icon: 'icon_deepstone', buy: null, sell: 12 },
];
