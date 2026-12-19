// The monster table. Stream E owns it. The three forest monsters and their behaviors are decided; every number, the tag
// each one's hit carries and what each one drops are placeholders. How each behavior plays out is in ../monsters.ts.
import type { Tag } from '../effects';

export interface MonsterRow {
  id: string;
  name: string;
  /** Path under assets/. */
  sprite: string;
  hp: number;
  /** Pixels per second. */
  speed: number;
  /** chaser: fast, runs at its target and lunges. spitter: lobs a glob from range. brute: slow, slams the ground. */
  behavior: 'chaser' | 'spitter' | 'brute';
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
  /** The element it is weak to: effects with this tag deal WEAK_DAMAGE times their damage (decided by Wes, 2026-12-15). */
  weak: Tag;
  /**
   * Item ids from items.ts and the chance (0 to 1) each drops. Decided: monsters drop materials by chance, each
   * drop rolled on its own, so a monster can leave nothing. A row's first is its own material and drops most of
   * the time; the rest are a bonus now and then. The chances themselves are tuning.
   */
  drops: Array<{ item: string; chance: number }>;
}

/** How much more an effect of a monster's weak element hurts it. */
export const WEAK_DAMAGE = 2;

export const MONSTERS: MonsterRow[] = [
  { id: 'bramble-imp', name: 'Bramble Imp', sprite: 'monsters/bramble-imp.png', hp: 24, speed: 110, behavior: 'chaser', damage: 6, tag: 'force', weak: 'fire', burns: true, spreads: true,
    notice: 150, range: 34, radius: 22, windup: 20, strike: 10, recover: 34, poise: 1, shove: 1.2, drops: [{ item: 'thorn', chance: 0.85 }, { item: 'herb', chance: 0.5 }] },
  { id: 'capling', name: 'Capling', sprite: 'monsters/capling.png', hp: 20, speed: 60, behavior: 'spitter', damage: 8, tag: 'earth', weak: 'wind', burns: true, muddyStill: true,
    notice: 170, range: 130, radius: 18, windup: 36, strike: 12, recover: 60, poise: 1, shove: 1, drops: [{ item: 'shroom', chance: 0.75 }, { item: 'herb', chance: 0.25 }] },
  { id: 'lantern-shade', name: 'Lantern Shade', sprite: 'monsters/lantern-shade.png', hp: 40, speed: 40, behavior: 'brute', damage: 18, tag: 'force', weak: 'water', dousedTimes: 2,
    notice: 170, range: 30, radius: 34, windup: 48, strike: 16, recover: 60, poise: 2, shove: 0.4, drops: [{ item: 'ore', chance: 0.75 }, { item: 'shroom', chance: 0.3 }] },
  // the beach's crab (Wes picked the hard shell; the name and every number are placeholders). A slow chaser that
  // cannot be hurt until it opens up to pinch, so the fight is waiting for the wind-up and then hitting back
  { id: 'shell-crab', name: 'Shell Crab', sprite: 'monsters/shell-crab.png', hp: 24, speed: 62, behavior: 'chaser', damage: 7, tag: 'force', weak: 'earth',
    notice: 120, range: 36, radius: 22, windup: 34, strike: 10, recover: 150, poise: 1, shove: 0.8, shell: true, drops: [{ item: 'shell', chance: 0.75 }] },
  // the upper mine's two (data/mine.ts): a quick biter that comes in a pack, and a slime that spits water from range.
  // Names and every number are placeholders
  { id: 'rubble-mite', name: 'Rubble Mite', sprite: 'monsters/rubble-mite.png', hp: 18, speed: 95, behavior: 'chaser', damage: 6, tag: 'earth', weak: 'wind',
    notice: 140, range: 30, radius: 20, windup: 22, strike: 10, recover: 40, poise: 1, shove: 1, drops: [{ item: 'stone', chance: 0.7 }, { item: 'crystal', chance: 0.08 }] },
  { id: 'drip-slime', name: 'Drip Slime', sprite: 'monsters/drip-slime.png', hp: 26, speed: 45, behavior: 'spitter', damage: 7, tag: 'water', weak: 'fire',
    notice: 160, range: 120, radius: 18, windup: 40, strike: 12, recover: 66, poise: 1, shove: 0.9, drops: [{ item: 'salt', chance: 0.5 }, { item: 'ore', chance: 0.15 }] },
];

/** A monster whose light a soaking puts out: its row has `dousedTimes` (any other row, the mage's too, is not). */
export const dousable = (row: string): boolean => MONSTERS.some(m => m.id === row && m.dousedTimes !== undefined);

export function monsterRow(id: string): MonsterRow {
  const row = MONSTERS.find(m => m.id === id);
  if (!row) throw new Error(`no monster "${id}"`);
  return row;
}
