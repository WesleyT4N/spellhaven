// The mine's tables: the rocks earth spells break, and the depth bands, each with its own monsters and rocks.
// Decided by Wes (2026-12-19): endless floors with a lift at every fifth, the way down by beating every monster
// on a floor or by finding the hole under a rock, earth spells breaking rock (ore takes more hits), and a new group
// of monsters every few floors. Every number here, the bands' floors and what each band holds are placeholders.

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
  /** What it gives when it breaks: an item id of data/items.ts, between min and max of it. */
  item: string; min: number; max: number;
}

export const ROCKS: readonly RockRow[] = [
  { id: 'stone', sprite: 'props/mine-stone.png', cracked: 'props/mine-stone-cracked.png', w: 24, h: 17, toughness: 2, item: 'stone', min: 1, max: 2 },
  { id: 'ore', sprite: 'props/mine-ore.png', cracked: 'props/mine-ore-cracked.png', w: 28, h: 26, toughness: 3, item: 'ore', min: 1, max: 2 },
  { id: 'crystal', sprite: 'props/mine-crystal.png', cracked: 'props/mine-crystal-cracked.png', w: 30, h: 30, toughness: 4, item: 'crystal', min: 1, max: 1 },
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
  /** Rows of data/monsters.ts that live here, picked at random for each monster. */
  monsters: readonly string[];
  /** How many monsters a floor holds, at least and at most. */
  count: readonly [number, number];
  /** How likely a rock spot is to hold a rock, and the share of each kind of rock (they need not add up to 1). */
  rocks: number;
  /** How likely any other open corner of a room (out of the passages and the entry room) is to hold a loose rock. */
  scatter: number;
  /** How many tries each room (but the entry room) gets at an outcrop of cave rock, one or two corners each way. */
  outcrops: number;
  mix: Readonly<Record<string, number>>;
}

/**
 * The bands, shallowest first. The upper mine is the first group Wes asked for: Rubble Mites and Drip Slimes. The
 * deep band is a stand-in until the next group is made: the same two with Lantern Shades among them, more of them, and
 * richer rock.
 */
export const BANDS: readonly Band[] = [
  { id: 'upper', from: 1, monsters: ['rubble-mite', 'drip-slime'], count: [3, 5], rocks: 0.8, scatter: 0.35, outcrops: 10, mix: { stone: 0.72, ore: 0.22, crystal: 0.06 } },
  { id: 'deep', from: 6, monsters: ['rubble-mite', 'drip-slime', 'lantern-shade'], count: [4, 7], rocks: 0.85, scatter: 0.4, outcrops: 12, mix: { stone: 0.55, ore: 0.33, crystal: 0.12 } },
];

/** The band a floor is in. */
export function bandOf(floor: number): Band {
  let band = BANDS[0];
  for (const b of BANDS) if (floor >= b.from) band = b;
  if (!band) throw new Error('no depth bands');
  return band;
}
