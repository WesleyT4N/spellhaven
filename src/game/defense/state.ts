// The defense night's state and the questions the rest of the game asks about it: its numbers (DEFENSE), what is
// saved (DefenseState), and readers such as nightAhead and innHealth. Nothing here changes the World.
import { isPillar, type Actor, type Feet } from '../actors';
import { areaOf } from '../areas';
import { DOORS } from '../areas/town';
import { STEP_HZ } from '../clock';
import type { WardRow } from '../data/wards';
import type { Reward } from '../progress';
import { isDefenseDay, nightNumber } from '../calendar';
import type { World } from '../world';
import { stateIn } from '../here';

/** The night happens in the town, whatever else the game grows. */
export const TOWN = 'town';
/** The unlock flag the defenses wait for. */
export const DEFENSES_UNLOCK = 'defenses';

// what holding the inn pays (DEFENSE.reward and firstReward)
const NIGHT_REWARD: Reward = { gold: 150, xp: 60 }, FIRST_NIGHT_REWARD: Reward = { gold: 60, xp: 30 };

/** Placeholders, in game minutes, steps, pixels and HP. */
export const DEFENSE = {
  /** Placeholder: the defenses unlock on day 3, the day before the first night, when Old Fen gives his warning. */
  unlockDay: 3,
  /**
   * The inn's bell rings and the villagers walk to the inn (as evening starts); the night begins (as the clock's night does); the monsters
   * give up (20 minutes before 1 AM). Written out because time.ts and this file import each other; tests/defense.ts checks them against time.ts.
   */
  bell: 18 * 60, start: 21 * 60, end: 25 * 60 - 20,
  /** Steps between the night being decided and the morning after. */
  after: 4 * STEP_HZ,
  /** The health of the inn's door. Tuned with `npm run week`: a player who prepared keeps most of it, one who did not may lose it. */
  innHp: 1000,
  /** Steps between two monsters walking in at the same gate. */
  spawnGap: 45,
  /** The most defenses standing at once, and how far one must be from the inn's door. */
  maxPlaced: 10, doorClear: 44,
  /** The mage can take back a defense whose ground is this close to him. */
  liftReach: 28,
  /** A defense this close to a gate counts as warding it (Old Fen's request). */
  gateNear: 240,
  /** Monsters of the night only turn aside for someone this share of their usual notice distance away. */
  notice: 0.5,
  /** How long a detour a monster takes before it breaks a barrier instead, in half-tiles. */
  barrierCost: 40,
  /** Holding the inn pays this, and this much friendship with every villager. */
  reward: NIGHT_REWARD, rewardFriendship: 100,
  /** Placeholder: the small first night pays less. */
  firstReward: FIRST_NIGHT_REWARD,
  /** If the inn falls: HP each villager inside loses, and the share of the mage's gold the monsters carry off. */
  lossHurt: 20, lossGold: 0.25,
} as const;

/** The ground a defense takes up: a square `size` tiles a side (2 by 2 for all three), a little short of the tile lines. */
/** How a barrier is turned: 0 its wall runs east to west, 1 north to south. */
export type Turn = 0 | 1;
/** Half the thickness of a barrier's wall, in pixels: the strip of ground it blocks is this deep each side of its line. */
export const WALL_HALF = 9;
/**
 * The ground a defense takes. A trap or a ward takes its whole square. A barrier is a wall: it blocks a strip across
 * the middle of its square, as long as the square and `WALL_HALF` each side of the line, the way it is turned.
 */
export const feetOf = (row: WardRow, turn: Turn = 0): Feet => {
  const half = row.size * 16 - 2;
  if (row.kind !== 'barrier') return { halfW: half, halfD: half };
  return turn ? { halfW: WALL_HALF, halfD: half } : { halfW: half, halfD: WALL_HALF };
};
export const MONSTER_FEET: Feet = { halfW: 9, halfD: 4 };
/** Where the inn's door is hit: just inside the wall above the doorstep, so nobody can stand on it. */
export const INN_DOOR = { id: 'inn-door', x: DOORS.inn.x, y: DOORS.inn.y - 12 };

/** A defense standing in the town. */
export interface Placed {
  id: string;
  /** A row id in data/wards.ts. */
  ward: string;
  x: number; y: number;
  /** Firings left (a trap's bursts, a ward's pulses). */
  charges: number;
  /** Steps until it can fire again. */
  cd: number;
  /** A barrier turned to run north to south (1). Absent, it runs east to west. */
  turn?: Turn;
  /** A frost ward's ground churned to mud by an earth spell: steps until it dries (defense/moat.ts). Absent when it is not. */
  mud?: number;
}

export interface Night {
  day: number;
  phase: 'fight' | 'won' | 'lost';
  /** How many rows of WAVES have arrived, the wave now on, and the monsters still to walk in. */
  arrived: number; wave: number;
  queue: Array<{ monster: string; gate: string }>;
  /** Steps until the next monster in the queue walks in. */
  gap: number;
  /** Monsters sent so far, the ids of the ones still alive, and how many have been beaten. */
  sent: number; out: string[]; killed: number;
  /** The inn's health, kept here too so the HUD can show it after the door is gone. */
  innHp: number;
  /** Steps since the night was decided. */
  after: number;
  /** Villagers hurt and killed when the inn fell. */
  hurt: string[]; died: string[];
}

export interface DefenseState {
  placed: Placed[];
  /** How the barrier in his hand is turned: the next one set down stands this way. Absent, east to west. */
  turn?: Turn;
  /** How many defenses have ever been placed (makes their ids). */
  made: number;
  /** The night in progress, from dusk until the morning after. Null on every other step. */
  night: Night | null;
  /** The villagers inside the inn, taken off the map until morning. */
  sheltered: Actor[];
  /** The last day whose night is over, and how it went. */
  doneDay: number;
  last: 'won' | 'lost' | null;
  /** The day the inn's bell last rang. */
  bellDay: number;
  /** The mage was knocked out on the last step (to notice him falling and waking). */
  wasDown: boolean;
  /** The signs of the coming night already shown on a defense day (see OMENS), so each is shown once, also across a save. */
  omens: { day: number; shown: Omen[] };
}

/**
 * The signs a defense day gives of its night, in the order they come: a page as he wakes, something seen at the
 * east gate the first time he is in town, and the gate again as the inn's bell rings. The rules only say when;
 * the play scene shows them (scenes/overlays/cutscene.ts).
 */
export type Omen = 'morning' | 'scout' | 'dusk';
export const newDefense = (): DefenseState => ({ placed: [], made: 0, night: null, sheltered: [], doneDay: 0, last: null, bellDay: 0, wasDown: false, omens: { day: 0, shown: [] } });

/** What holding the inn pays on a defense day's night. */
export const nightReward = (day: number): Reward => nightNumber(day) <= 1 ? DEFENSE.firstReward : DEFENSE.reward;

/** Today ends in a defense night that has not happened yet. The bed says no until it has. */
export const nightAhead = (world: World): boolean => isDefenseDay(world.time.day) && world.defense.doneDay !== world.time.day;
/** The night is on (or just decided): nobody leaves the town. */
export const nightOn = (world: World): boolean => world.defense.night !== null;
export const fighting = (world: World): boolean => world.defense.night?.phase === 'fight';
/** A villager the defense night has taken over: walking to the inn since the bell, or inside it. */
export const sheltering = (world: World, id: string): boolean =>
  world.defense.sheltered.some(a => a.id === id) || (nightAhead(world) && world.time.minutes >= DEFENSE.bell);
/** Game minutes until the night begins, on its day; null on other days and once it has begun. */
export const minutesToNight = (world: World): number | null =>
  nightAhead(world) && !world.defense.night && world.time.minutes < DEFENSE.start ? DEFENSE.start - world.time.minutes : null;
/** The inn's health now and at its best, while a night is on. */
export function innHealth(world: World): { hp: number; max: number } | null {
  const n = world.defense.night;
  return n ? { hp: n.innHp, max: DEFENSE.innHp } : null;
}
/** A raised barrier or the inn's door: the things the night puts on the map as actors (not a wall spell's pillars). */
export const isDefenseActor = (a: Actor): boolean => a.kind === 'obstacle' && a.team === 'town' && !isPillar(a);
export const isNightMonster = (a: Actor): boolean => a.kind === 'monster' && a.id.startsWith('night:');

export const town = () => areaOf(TOWN);
export const townActors = (world: World): Actor[] => stateIn(world, TOWN).actors;
/** How far a point is from the ground an actor's feet cover (0 inside it). */
export const feetDist = (p: { x: number; y: number }, a: Actor): number =>
  Math.hypot(Math.max(0, Math.abs(p.x - a.x) - a.feet.halfW), Math.max(0, Math.abs(p.y - a.y) - a.feet.halfD));
