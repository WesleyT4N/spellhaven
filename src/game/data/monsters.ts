// The monster table. Stream E owns it. The three forest monsters and their behaviors are decided; every number, the tag
// each one's hit carries and what each one drops are placeholders. How each behavior plays out is in ../monsters.ts.
// Decided (Wes, 2026-12-19): the beach's and the mine's monsters raid the town too, with monsters made for the raids
// (the Dusk Moth, the Bark Ram, the Balm Toad), and a boss leads every raid (the Briar Mother, the Slag Golem). Which
// monsters those are, what each does and every number of theirs are placeholders. Who comes on which night is waves.ts.
import type { Feet } from '../actors';
import type { Tag } from '../effects';

/** How a monster attacks: see `MonsterRow.behavior`. A `caller` is only ever a boss's move. */
export type Behavior = 'chaser' | 'spitter' | 'brute' | 'mender' | 'caller';

/**
 * One of a boss's attacks. A boss has several and makes them in turn (`order`); while it makes one, these numbers
 * stand in for its row's own, and its sheet has a wind-up and an attack clip named for the move.
 */
export interface Move {
  /** Names the move: its clips in the monster's sheet (`moves.<move>`), and its sound. */
  move: string;
  behavior: Behavior;
  damage: number;
  tag: Tag;
  range: number; radius: number;
  windup: number; strike: number; recover: number;
  /** A caller's move: which monster it calls to its side, how many at a time, the most of them alive at once, and how many in all. */
  calls?: { monster: string; count: number; most: number; total: number };
}

export interface MonsterRow {
  id: string;
  name: string;
  /** Path under assets/. */
  sprite: string;
  hp: number;
  /** Pixels per second. */
  speed: number;
  /**
   * chaser: fast, runs at its target and lunges. spitter: lobs a glob from range. brute: slow, slams the ground.
   * mender: keeps back like a spitter and hurts nobody; its "attack" gives HP back to the monsters round it (`mends`).
   * caller: a boss's move that calls other monsters to its side (`Move.calls`).
   */
  behavior: Behavior;
  /** HP one of its hits takes, and the tag the hit carries through the effect pipeline. */
  damage: number;
  tag: Tag;
  /** How close a target must come before it notices, in pixels. */
  notice: number;
  /** How close it gets before it winds up, in pixels (for the spitter, how far it spits). */
  range: number;
  /** How near the hit must land to hurt, in pixels: the lunge's reach, or the radius of a slam or a splat. */
  radius: number;
  /** Steps of wind-up (the warning before the hit), of the strike itself, and of rest afterwards. */
  windup: number; strike: number; recover: number;
  /** The lowest hit tier that staggers it and breaks its wind-up (0 light, 1 solid, 2 big). */
  poise: number;
  /** How far a hit knocks it back: 1 is normal, less is heavier. */
  shove: number;
  /**
   * It has a hard shell: tucked in (standing, noticing, walking up) no hit hurts or shoves it. It is only open
   * while it attacks: the wind-up, the strike and the rest afterwards, and while a hit has staggered it.
   */
  shell?: boolean;
  /** Fire sets it Burning (states.ts). Without it fire only hurts it. */
  burns?: boolean;
  /** While Burning it sets others that burn alight, every BURN_EVERY steps, within SPREAD_REACH (states.ts). */
  spreads?: boolean;
  /** While Wet its own light is out: hits on it do this many times their damage (the Lantern Shade). */
  dousedTimes?: number;
  /** While Muddy it cannot attack: it keeps its distance but never winds up (the Capling's spit). */
  muddyStill?: boolean;
  /**
   * It flies: a raised barrier or a wall spell's pillar is nothing to it. On a defense night it takes the road as
   * if none stood, and passes over them. Soaked (Wet) it cannot fly: it walks, and walls stop it like anyone.
   */
  flies?: boolean;
  /** Its hits on a barrier, a pillar or the inn's door do this many times their damage (the Bark Ram, the Slag Golem). */
  siege?: number;
  /** A mender's croak gives this much HP back to every other living monster within `radius` of it. */
  mends?: number;
  /**
   * A boss: one big monster that leads a raid. It makes its `moves` in the order of `order` (indexes into
   * `moves`, gone round again and again), stands on bigger ground (`feet`) and is hit on a bigger body (`body`),
   * and a push does not move it.
   */
  boss?: { moves: Move[]; order: number[]; feet: Feet; body: Feet };
  /**
   * The element it is weak to: effects with this tag deal WEAK_DAMAGE times their damage (decided by Wes, 2026-12-15),
   * and a spell that does less than its `bite` of its own (the water, earth and wind spells) still bites it for that much before that.
   */
  weak: Tag;
  /**
   * The elements it resists: effects with these tags deal RESIST_DAMAGE times their damage (decided by Wes,
   * 2026-12-19: resisted is half, weak is double). Which monster resists what is a placeholder, chosen so that no
   * one spell serves against a whole raid: fire, the plain choice, is resisted by four of them.
   */
  resists: Tag[];
  /**
   * Item ids from items.ts and the chance (0 to 1) each drops. Decided: monsters drop materials by chance, each
   * drop rolled on its own, so a monster can leave nothing. A row's first is its own material and drops most of
   * the time; the rest are a bonus now and then. The chances themselves are tuning.
   */
  drops: Array<{ item: string; chance: number; count?: number }>;
}

/** How much more an effect of a monster's weak element hurts it, and how much less one of an element it resists. */
export const WEAK_DAMAGE = 2, RESIST_DAMAGE = 0.5;
/**
 * The least damage one of the mage's water, earth or wind spells counts as on a monster weak to its element, before
 * WEAK_DAMAGE (the spells carry it as their `bite`): a splash of water does nothing to an imp, but it hurts a Dusk
 * Moth, and a puff of wind that barely scratches an imp bowls a Capling over. A placeholder.
 */
export const WEAK_BITE = 8;
/** The same for the doubled water, earth and wind spells (Downpour, Overgrowth, Gale), which cost twice the mana and more. A placeholder. */
export const GREAT_BITE = 20;

export const MONSTERS: MonsterRow[] = [
  { id: 'bramble-imp', name: 'Bramble Imp', sprite: 'monsters/bramble-imp.png', hp: 24, speed: 110, behavior: 'chaser', damage: 6, tag: 'force', weak: 'fire', resists: ['earth'], burns: true, spreads: true,
    notice: 150, range: 34, radius: 22, windup: 20, strike: 10, recover: 34, poise: 1, shove: 1.2, drops: [{ item: 'thorn', chance: 0.85 }, { item: 'herb', chance: 0.5 }] },
  { id: 'capling', name: 'Capling', sprite: 'monsters/capling.png', hp: 20, speed: 60, behavior: 'spitter', damage: 8, tag: 'earth', weak: 'wind', resists: ['water'], burns: true, muddyStill: true,
    notice: 170, range: 130, radius: 18, windup: 36, strike: 12, recover: 60, poise: 1, shove: 1, drops: [{ item: 'shroom', chance: 0.75 }, { item: 'herb', chance: 0.25 }] },
  { id: 'lantern-shade', name: 'Lantern Shade', sprite: 'monsters/lantern-shade.png', hp: 40, speed: 40, behavior: 'brute', damage: 18, tag: 'force', weak: 'water', resists: ['fire'], dousedTimes: 2,
    notice: 170, range: 30, radius: 34, windup: 48, strike: 16, recover: 60, poise: 2, shove: 0.4, drops: [{ item: 'ore', chance: 0.75 }, { item: 'shroom', chance: 0.3 }] },
  // the beach's crab (Wes picked the hard shell; the name and every number are placeholders). A slow chaser that
  // cannot be hurt until it opens up to pinch, so the fight is waiting for the wind-up and then hitting back
  { id: 'shell-crab', name: 'Shell Crab', sprite: 'monsters/shell-crab.png', hp: 24, speed: 62, behavior: 'chaser', damage: 7, tag: 'force', weak: 'earth', resists: ['water', 'fire'],
    notice: 120, range: 36, radius: 22, windup: 34, strike: 10, recover: 150, poise: 1, shove: 0.8, shell: true, drops: [{ item: 'shell', chance: 0.75 }] },
  // the upper mine's two (data/mine.ts): a quick biter that comes in a pack, and a slime that spits water from range.
  // Names and every number are placeholders
  { id: 'rubble-mite', name: 'Rubble Mite', sprite: 'monsters/rubble-mite.png', hp: 18, speed: 95, behavior: 'chaser', damage: 6, tag: 'earth', weak: 'wind', resists: ['fire', 'earth'],
    notice: 140, range: 30, radius: 20, windup: 22, strike: 10, recover: 40, poise: 1, shove: 1, drops: [{ item: 'stone', chance: 0.7 }, { item: 'crystal', chance: 0.08 }] },
  { id: 'drip-slime', name: 'Drip Slime', sprite: 'monsters/drip-slime.png', hp: 26, speed: 45, behavior: 'spitter', damage: 7, tag: 'water', weak: 'fire', resists: ['water'],
    notice: 160, range: 120, radius: 18, windup: 40, strike: 12, recover: 66, poise: 1, shove: 0.9, drops: [{ item: 'salt', chance: 0.5 }, { item: 'ore', chance: 0.15 }] },
  // the raiders: three monsters that only ever come on a defense night, each with a job that matters there. The Dusk
  // Moth flies over barriers (soak it and it has to walk); the Bark Ram is slow and tough and breaks barriers and
  // the inn's door three times as fast; the Balm Toad hurts nobody but keeps mending the monsters round it
  { id: 'dusk-moth', name: 'Dusk Moth', sprite: 'monsters/dusk-moth.png', hp: 16, speed: 92, behavior: 'chaser', damage: 5, tag: 'force', weak: 'water', resists: ['wind'], flies: true, burns: true,
    notice: 150, range: 40, radius: 20, windup: 24, strike: 10, recover: 44, poise: 0, shove: 1.4, drops: [{ item: 'herb', chance: 0.4 }] },
  { id: 'bark-ram', name: 'Bark Ram', sprite: 'monsters/bark-ram.png', hp: 56, speed: 48, behavior: 'chaser', damage: 12, tag: 'force', weak: 'fire', resists: ['wind', 'earth'], burns: true, siege: 2,
    notice: 130, range: 46, radius: 24, windup: 40, strike: 12, recover: 70, poise: 2, shove: 0.5, drops: [{ item: 'wood', chance: 0.8 }, { item: 'thorn', chance: 0.3 }] },
  { id: 'balm-toad', name: 'Balm Toad', sprite: 'monsters/balm-toad.png', hp: 30, speed: 44, behavior: 'mender', damage: 0, tag: 'heal', weak: 'earth', resists: ['water'], mends: 10,
    notice: 150, range: 110, radius: 90, windup: 44, strike: 14, recover: 90, poise: 1, shove: 0.9, drops: [{ item: 'herb', chance: 0.8 }, { item: 'shroom', chance: 0.3 }] },
  // the bosses. The Briar Mother slams the ground with both arms and howls two Bramble Imps to her side; the Slag
  // Golem hurls boulders from far off (at the door too, once it is in range) and stomps whatever is near
  { id: 'briar-mother', name: 'Briar Mother', sprite: 'monsters/briar-mother.png', hp: 340, speed: 34, behavior: 'brute', damage: 18, tag: 'force', weak: 'fire', resists: ['earth', 'water', 'wind'], burns: true,
    notice: 190, range: 40, radius: 46, windup: 54, strike: 16, recover: 64, poise: 2, shove: 0.15, drops: [{ item: 'thorn', chance: 1, count: 4 }, { item: 'herb', chance: 1, count: 3 }, { item: 'wood', chance: 1, count: 2 }],
    boss: { feet: { halfW: 9, halfD: 4 }, body: { halfW: 30, halfD: 20 }, order: [0, 1, 0, 0],
      moves: [
        { move: 'slam', behavior: 'brute', damage: 18, tag: 'force', range: 40, radius: 46, windup: 54, strike: 16, recover: 64 },
        { move: 'call', behavior: 'caller', damage: 0, tag: 'force', range: 170, radius: 0, windup: 60, strike: 20, recover: 70, calls: { monster: 'bramble-imp', count: 2, most: 4, total: 4 } },
      ] } },
  { id: 'slag-golem', name: 'Slag Golem', sprite: 'monsters/slag-golem.png', hp: 440, speed: 30, behavior: 'brute', damage: 22, tag: 'earth', weak: 'water', resists: ['fire', 'earth'],
    notice: 200, range: 40, radius: 50, windup: 58, strike: 16, recover: 70, poise: 2, shove: 0.1, drops: [{ item: 'ore', chance: 1, count: 3 }, { item: 'stone', chance: 1, count: 4 }, { item: 'crystal', chance: 1, count: 1 }],
    boss: { feet: { halfW: 9, halfD: 4 }, body: { halfW: 28, halfD: 20 }, order: [1, 0, 1, 1, 0],
      moves: [
        { move: 'stomp', behavior: 'brute', damage: 22, tag: 'earth', range: 40, radius: 50, windup: 58, strike: 16, recover: 70 },
        { move: 'hurl', behavior: 'spitter', damage: 16, tag: 'earth', range: 190, radius: 30, windup: 52, strike: 14, recover: 60 },
      ] } },
];

/** A monster whose light a soaking puts out: its row has `dousedTimes` (any other row, the mage's too, is not). */
export const dousable = (row: string): boolean => MONSTERS.some(m => m.id === row && m.dousedTimes !== undefined);

export function monsterRow(id: string): MonsterRow {
  const row = MONSTERS.find(m => m.id === id);
  if (!row) throw new Error(`no monster "${id}"`);
  return row;
}

/** Is this row a boss? */
export const isBoss = (row: string): boolean => MONSTERS.some(m => m.id === row && m.boss !== undefined);

/**
 * The row a monster attacks by right now: its own, or, for a boss that has picked a move, its row with that
 * move's numbers in place of its own. `move` names the move (absent for a monster with one attack).
 */
export function attackOf(row: MonsterRow, move: number | undefined): MonsterRow & { move?: string; calls?: Move['calls'] } {
  const m = move === undefined ? undefined : row.boss?.moves[move];
  return m ? { ...row, ...m } : row;
}
