// The defense night's state and the questions the rest of the game asks about it: its numbers (DEFENSE), what is
// saved (DefenseState), and readers such as nightAhead and innHealth. Nothing here changes the World.
import { isPillar, type Actor, type Feet } from '../actors';
import { DOORS } from '../areas/town';
import { STEP_HZ } from '../clock';
import type { WardRow } from '../data/wards';
import type { Reward } from '../progress';
import { isDefenseDay, nightNumber } from '../calendar';
import type { World } from '../world';
import { areaIn, stateIn } from '../here';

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
  /** The shield over the inn (features/raising/): the damage it takes for each rune stone that was charged, what a monster gets back for each blow on it, and how far from its middle it reaches. */
  shieldPerStone: 125, shieldSting: 5, shieldRadius: 164,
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
  /** How long a detour by road a monster takes before it breaks a barrier instead, in half-tiles. */
  barrierCost: 40,
  /** How many half-tiles of road one half-tile off it is worth to a monster on the march: dear enough that it breaks a barrier that closes its road, and does not step round it over the grass. */
  offRoad: 12,
  /** Holding the inn pays this, and this much friendship with every villager. */
  reward: NIGHT_REWARD, rewardFriendship: 100,
  /** Placeholder: the small first night pays less. */
  firstReward: FIRST_NIGHT_REWARD,
  /** If the inn falls: HP each villager inside loses, and the share of the mage's gold the monsters carry off. */
  lossHurt: 20, lossGold: 0.25,
} as const;

/** The ground a defense takes up: a square `size` tiles a side (2 by 2 for all three), a little short of the tile lines. */
export const feetOf = (row: WardRow): Feet => ({ halfW: row.size * 16 - 2, halfD: row.size * 16 - 2 });
export const MONSTER_FEET: Feet = { halfW: 9, halfD: 4 };
/** Where the inn's door is hit: just inside the wall above the doorstep, so nobody can stand on it. */
export const INN_DOOR = { id: 'inn-door', x: DOORS.inn.x, y: DOORS.inn.y - 12 };

/** The shield over the inn: a dome round a point under its roof, which takes the monsters' blows before the door does. */
export const INN_SHIELD = { id: 'inn-shield', x: DOORS.inn.x, y: DOORS.inn.y - 36 };

/** A defense standing in the town, or down in the mine. */
export interface Placed {
  id: string;
  /** The area it stands in. Absent for the town. */
  area?: string;
  /** A row id in data/wards.ts. */
  ward: string;
  x: number; y: number;
  /** Firings left (a trap's bursts, a ward's pulses). */
  charges: number;
  /** Steps until it can fire again. */
  cd: number;
  /** A frost ward's ground churned to mud by an earth spell: steps until it dries (defense/moat.ts). Absent when it is not. */
  mud?: number;
}

export interface Night {
  day: number;
  phase: 'fight' | 'won' | 'lost';
  /** How many rows of WAVES have arrived, the wave now on, and the monsters still to walk in. */
  arrived: number; wave: number;
  queue: Array<{ monster: string; gate: string; hp?: number }>;
  /** Steps until the next monster in the queue walks in. */
  gap: number;
  /** Monsters sent so far, the ids of the ones still alive, and how many have been beaten. */
  sent: number; out: string[]; killed: number;
  /** The inn's health, kept here too so the HUD can show it after the door is gone. */
  innHp: number;
  /** The shield over the inn: what it still takes, and what it took on at dusk. Absent on a night without one. */
  shield?: { hp: number; max: number };
  /** Steps since the night was decided. */
  after: number;
  /** Villagers hurt and killed when the inn fell. */
  hurt: string[]; died: string[];
  /** The raid's boss while it stands in the town: its actor id. Absent before it walks in and once it has fallen. */
  boss?: string;
}

export interface DefenseState {
  placed: Placed[];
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
  /** No night comes any more: the mage queen, who sent the monsters, is gone (features/siege/). Every third day is a day like any other. */
  over: boolean;
}

/**
 * The signs a defense day gives of its night, in the order they come: a page as he wakes, something seen at the
 * east gate the first time he is in town, and the gate again as the inn's bell rings. The rules only say when;
 * the play scene shows them (scenes/overlays/cutscene.ts).
 */
export type Omen = 'morning' | 'scout' | 'dusk';
export const newDefense = (): DefenseState => ({ placed: [], made: 0, night: null, sheltered: [], doneDay: 0, last: null, bellDay: 0, wasDown: false, omens: { day: 0, shown: [] }, over: false });

/** What holding the inn pays on a defense day's night. */
export const nightReward = (day: number): Reward => nightNumber(day) <= 1 ? DEFENSE.firstReward : DEFENSE.reward;

/** Today ends in a defense night that has not happened yet. The bed says no until it has. */
export const nightAhead = (world: World): boolean => !world.defense.over && isDefenseDay(world.time.day) && world.defense.doneDay !== world.time.day;
/** The night is on (or just decided): nobody leaves the town. */
export const nightOn = (world: World): boolean => world.defense.night !== null;
export const fighting = (world: World): boolean => world.defense.night?.phase === 'fight';
/** A villager the defense night has taken over: walking to the inn since the bell, or inside it. */
export const sheltering = (world: World, id: string): boolean =>
  world.defense.sheltered.some(a => a.id === id) || (nightAhead(world) && world.time.minutes >= DEFENSE.bell);
/** Game minutes until the night begins, on its day; null on other days and once it has begun. */
export const minutesToNight = (world: World): number | null =>
  nightAhead(world) && !world.defense.night && world.time.minutes < DEFENSE.start ? DEFENSE.start - world.time.minutes : null;
/** The raid's boss, while it stands in the town. */
export function bossActor(world: World): Actor | null {
  const id = world.defense.night?.boss;
  return id === undefined ? null : townActors(world).find(a => a.id === id && a.hp > 0) ?? null;
}
/**
 * The night's time is up and its boss still stands: the clock waits at the last minute until the boss falls or the
 * inn does (time.ts), so a boss cannot be waited out.
 */
export const clockHeld = (world: World): boolean =>
  world.defense.night?.phase === 'fight' && world.defense.night.boss !== undefined && world.time.minutes >= DEFENSE.end - 1;
/** The inn's health now and at its best, while a night is on. */
export function innHealth(world: World): { hp: number; max: number } | null {
  const n = world.defense.night;
  return n ? { hp: n.innHp, max: DEFENSE.innHp } : null;
}
/** The shield over the inn now and at its best, while a night with one is on (`hp` 0 once it is broken). */
export const shieldHealth = (world: World): { hp: number; max: number } | null => world.defense.night?.shield ?? null;
/** How strong the shield will be tonight: so much for each rune stone round the tower that has been charged for it (features/raising/). */
export const shieldAhead = (world: World): number => (world.floors.light ? world.floors.charge.filter(Boolean).length * DEFENSE.shieldPerStone : 0);
/** A raised barrier, the inn's door or the shield over it: the things the night puts on the map as actors (not a wall spell's pillars). */
export const isDefenseActor = (a: Actor): boolean => a.kind === 'obstacle' && a.team === 'town' && !isPillar(a);
/** A raised barrier alone: a flier passes over it, and a monster on the ground may go round it. */
export const isBarrier = (a: Actor): boolean => isDefenseActor(a) && a.id !== INN_DOOR.id && a.id !== INN_SHIELD.id;
export const isNightMonster = (a: Actor): boolean => a.kind === 'monster' && a.id.startsWith('night:');

/** The area a defense stands in, and those standing where the mage is. */
export const areaOfPlaced = (p: Placed): string => p.area ?? TOWN;
export const placedHere = (world: World): Placed[] => world.defense.placed.filter(p => areaOfPlaced(p) === world.mage.area);
/** Can the mage set a defense down where he is? Not in the town once it is safe for good: they are for the mine then. */
export const wardsHere = (world: World): boolean => areaIn(world, world.mage.area).wards === true && !(world.mage.area === TOWN && world.defense.over);
/** A barrier set down here and now is up at once: in the town only while the monsters are in it, in the mine always. */
export const risesNow = (world: World): boolean => world.mage.area !== TOWN || fighting(world);

/** The town as it stands now, with what the features have put up in it (here.ts, `areaIn`). */
export const town = (world: World) => areaIn(world, TOWN);
export const townActors = (world: World): Actor[] => stateIn(world, TOWN).actors;
/** The shield over the inn, while it stands. */
export const innShield = (world: World): Actor | null => (world.defense.night?.shield ? townActors(world).find(a => a.id === INN_SHIELD.id && a.hp > 0) ?? null : null);
/** How far a point is from the ground an actor's feet cover (0 inside it). */
export const feetDist = (p: { x: number; y: number }, a: Actor): number => a.feet.round
  ? Math.max(0, Math.hypot(p.x - a.x, p.y - a.y) - a.feet.halfW)
  : Math.hypot(Math.max(0, Math.abs(p.x - a.x) - a.feet.halfW), Math.max(0, Math.abs(p.y - a.y) - a.feet.halfD));
