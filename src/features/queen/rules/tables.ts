// The mage queen's numbers: her row of the monster table, the stages of the duel and her four spells. Decided (Wes, 2026-12-22):
// she is a queen from long ago with four magic stones, a stone lights up to show the next spell, a spell of the opposite element
// breaks it and leaves her open, and dodging works too. Every number is a placeholder.
import type { MonsterRow, Move } from '../../../game/data/monsters';

export const QUEEN = 'mage-queen';

/** Her stones, in the order they circle her. */
export const STONES = ['fire', 'water', 'earth', 'wind'] as const;
export type Element = typeof STONES[number];
/** The element that breaks a spell of each. */
export const OPPOSITE: Readonly<Record<Element, Element>> = { fire: 'water', water: 'fire', earth: 'wind', wind: 'earth' };

/** Share of a hit she takes while her guard is up. Open, she takes it all. */
export const GUARD = 0.5;

/** One stage of the duel, from its share of her health down. */
export interface Stage {
  /** It begins once her health is at this share or under. */
  under: number;
  /** The stones that can light. */
  stones: readonly Element[];
  /** How many spells she makes in a row, and how long each is warned of, in steps. */
  chain: number; warn: number;
  /** How long she is open after the row, by how many of its spells were broken (none, one, two...). 0: not at all. */
  open: readonly number[];
}
export const STAGES: readonly Stage[] = [
  { under: 1, stones: ['fire', 'water'], chain: 1, warn: 150, open: [0, 210] },
  { under: 0.75, stones: STONES, chain: 1, warn: 120, open: [0, 210] },
  { under: 0.5, stones: STONES, chain: 2, warn: 120, open: [0, 150, 330] },
  // at the last she has to rest after every row, whatever became of it
  { under: 0.25, stones: STONES, chain: 3, warn: 90, open: [90, 180, 270, 360] },
];

/** Steps of the parts of the duel. */
export const DUEL = {
  /** How near he comes before she speaks (his y on the map, in tiles), and how long until she starts, the first time and after. */
  ask: 9.2, askFirst: 50, askAgain: 40,
  /** The longest she glides for, and how fast, in pixels per second. */
  glide: 100, glideSpeed: 120,
  /** From the end of the warning until the spell leaves her, and until she is done with it. */
  release: 6, cast: 34,
  /** A broken spell in the middle of a row; the breath after a row that opened nothing; getting up; all stones waking for a new stage. */
  flinch: 30, breath: 30, rise: 40, wake: 70,
  /** After her health runs out: when the first stone cracks, how far apart they do, and when she is gone. */
  crack: 40, crackGap: 40, gone: 200,
} as const;

/** Her fireballs: a fan of them at the mage. */
export const FIRE = { balls: 5, fan: Math.PI / 10, speed: 150, damage: 12, pad: 5, range: 520 } as const;
/** Her wave: across the whole hall, with one gap to stand in. */
export const WAVE = { speed: 120, damage: 18, push: 40, gap: 34, half: 9 } as const;
/** Her spikes: marks under the mage one after another, each a while before what comes up there. */
export const SPIKES = { marks: 5, apart: 18, fuse: 45, radius: 22, damage: 16 } as const;
/** Her whirlwinds: they come after him until they blow out. */
export const WINDS = { count: 3, speed: 70, steps: 240, turn: 0.05, reach: 13, damage: 8, push: 36, out: 26 } as const;

const move = (element: Element, damage: number, range: number, radius: number): Move =>
  ({ move: element, behavior: 'spitter', damage, tag: element, range, radius, windup: 120, strike: DUEL.cast, recover: DUEL.breath });

/** Her row. The duel steps her itself (`own`), so of the shared numbers only her health, her size, her spells' damage and the names of her clips are read. */
export const QUEEN_ROW: MonsterRow = {
  id: QUEEN, name: 'The Mage Queen', sprite: 'monsters/mage-queen.png', hp: 400, speed: DUEL.glideSpeed, behavior: 'spitter', damage: FIRE.damage, tag: 'force', weak: null, resists: [], own: true,
  notice: 600, range: 500, radius: 30, windup: 120, strike: DUEL.cast, recover: DUEL.breath, poise: 3, shove: 0, drops: [],
  boss: { feet: { halfW: 11, halfD: 5 }, body: { halfW: 21, halfD: 17 }, order: [0, 1, 2, 3],
    moves: [move('fire', FIRE.damage, 500, 10), move('water', WAVE.damage, 500, 40), move('earth', SPIKES.damage, 500, SPIKES.radius), move('wind', WINDS.damage, 500, WINDS.reach)] },
};
