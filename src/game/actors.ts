// Actors: the mage, villagers and monsters share one shape, so spells, collision and drawing treat them alike.
// Each kind keeps its own state machine in `state` (the mage's is in mage.ts).
import { must } from '../must';

export const DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'] as const;
export type Dir = typeof DIRS[number];

/** The facing for a walk direction (screen axes: +x east, +y south). */
export function dirOf(x: number, y: number): Dir | null {
  if (!x && !y) return null;
  const ns = y > 0 ? 'south' : y < 0 ? 'north' : null, ew = x > 0 ? 'east' : x < 0 ? 'west' : null;
  return ns && ew ? `${ns}-${ew}` : ns ?? ew;
}

/** The facing nearest to a direction (dx, dy), of the eight. `fallback` when the direction has no length. */
export function dirToward(dx: number, dy: number, fallback: Dir = 'south'): Dir {
  if (!dx && !dy) return fallback;
  // DIRS starts at south and goes round by way of east, an eighth of a turn each
  const turn = Math.round(Math.atan2(dx, dy) / (Math.PI / 4));
  return must(DIRS[((turn % 8) + 8) % 8], 'one of eight facings');
}

/** A unit vector for a facing (screen axes: +x east, +y south). */
export function vecOf(dir: Dir): { x: number; y: number } {
  const x = dir.includes('east') ? 1 : dir.includes('west') ? -1 : 0;
  const y = dir.includes('south') ? 1 : dir.includes('north') ? -1 : 0;
  const len = Math.hypot(x, y);
  return { x: x / len, y: y / len };
}

/** Half the width and depth of the ground an actor stands on, centred on its (x, y). */
export interface Feet {
  halfW: number; halfD: number;
  /** A circle of `halfW` across the ground and not a box: only the shield over the inn (defense/state.ts). */
  round?: true;
}
export const WALKER_FEET: Feet = { halfW: 7, halfD: 4 };

/** An obstacle is a thing a request puts on the map (a fallen tree): it never acts, but spells hurt and shove it like any actor. */
export type ActorKind = 'mage' | 'villager' | 'monster' | 'obstacle';
/** Whose side an actor is on. A damaging effect only hurts the other side (placeholder: no friendly fire). */
export type Team = 'town' | 'wild';

export interface Actor {
  /** Unique in the world: 'mage', a villager's id, or a monster's spawn id. */
  id: string;
  kind: ActorKind;
  team: Team;
  /** The row this actor was made from in its data table (a villager or monster id); '' for the mage. */
  row: string;
  /** Where it meets the ground, in map pixels. */
  x: number; y: number;
  dir: Dir;
  /** What it is doing; each kind has its own set of states. */
  state: string;
  /** Steps spent in the current state (picks the animation frame). */
  t: number;
  hp: number; maxHp: number;
  /** Steps left during which damage does not land on it (0 when it can be hurt). Whoever sets it counts it down. */
  invuln: number;
  feet: Feet;
  /** The box spells land on, when it is not the usual one for its kind: a boss's big body. Absent on everything else. */
  body?: Feet;
}

/**
 * The ground a monster's body covers for spells, centred on its (x, y): wider and much deeper than its feet, so a
 * spell that crosses the drawn body lands. Roughly the 30px body of the monster sprites (placeholder numbers).
 */
export const MONSTER_BODY: Feet = { halfW: 14, halfD: 12 };

/** The box a spell must reach to land on an actor: a monster's body (a boss's own, bigger one), anyone else's feet. Walking and blocking still use `feet`. */
export const hurtBox = (a: Actor): Feet => a.body ?? (a.kind === 'monster' ? MONSTER_BODY : a.feet);

/** How far a point is from an actor's hurt box, in pixels (0 inside it). */
export function gapTo(a: Actor, x: number, y: number): number {
  const b = hurtBox(a);
  return Math.hypot(Math.max(0, Math.abs(x - a.x) - b.halfW), Math.max(0, Math.abs(y - a.y) - b.halfD));
}

export function newActor(a: Pick<Actor, 'id' | 'kind' | 'team' | 'x' | 'y' | 'maxHp'> & Partial<Actor>): Actor {
  return { row: '', dir: 'south', state: 'idle', t: 0, hp: a.maxHp, invuln: 0, feet: { ...WALKER_FEET }, ...a };
}

export const alive = (a: Actor): boolean => a.hp > 0;

/** The row of a wall spell's pillar starts with this, then the spell's id (spells.ts, `raiseWall`). */
export const PILLAR_ROW = 'spell-wall:';
/** Is this actor a pillar of a wall spell? Its row tells the scene which spell's look to give it. */
export const isPillar = (a: Actor): boolean => a.kind === 'obstacle' && a.row.startsWith(PILLAR_ROW);
/**
 * A pillar's state once it has set as a sandbank against the sea (tide.ts): an Earth wall raised in the tide's way
 * stands until the water has gone back down past it, not for WALL_STEPS.
 */
export const BANKED = 'banked';
/** The spell a pillar was raised by. */
export const pillarSpell = (a: Actor): string => a.row.slice(PILLAR_ROW.length);

/** Take HP off an actor. Returns how much was actually lost (never below zero HP). */
export function hurt(a: Actor, amount: number): number {
  const lost = Math.max(0, Math.min(a.hp, amount));
  a.hp -= lost;
  return lost;
}

/** Give HP back to a living actor. Returns how much was actually restored (never above max HP). */
export function mend(a: Actor, amount: number): number {
  if (!alive(a)) return 0;
  const gained = Math.max(0, Math.min(a.maxHp - a.hp, amount));
  a.hp += gained;
  return gained;
}

/** Put an actor in a new state and restart its state clock. Does nothing if it is already there. */
export function setState(a: Actor, state: string): void {
  if (a.state !== state) { a.state = state; a.t = 0; }
}
