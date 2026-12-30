// What is kept of the monsters (`world.monsters`), the numbers they share, and setting them down on a map and taking them
// off it. What they do each step is in ../monsters.ts and the other files beside this one.
import { alive, newActor, type Actor, type Team } from '../actors';
import { AREAS } from '../areas';
import { monsterRow, MONSTERS } from '../data/monsters';
import { stateIn } from '../here';
import { newHitFeel, type HitFeelState } from '../hitFeel';
import type { World } from '../world';

const MONSTER_STATES = ['idle', 'notice', 'approach', 'windup', 'strike', 'recover', 'stagger'] as const;
export type MonsterState = typeof MONSTER_STATES[number];
export const isMonsterState = (s: string): s is MonsterState => MONSTER_STATES.some(m => m === s);

/** What one monster is thinking. Plain data, kept in the World under the monster's actor id. */
export interface Brain {
  /** The area it lives in and the spot it goes back to. */
  area: string;
  home: { x: number; y: number };
  /** The actor it is after, or null. */
  target: string | null;
  /** Where its hit will land (spitter, brute), or the unit direction of its lunge (chaser). Set when a wind-up starts. */
  aim: { x: number; y: number };
  /** The strike has already landed its hit. */
  struck: boolean;
  /** Knockback still to play out, in pixels per step. */
  kx: number; ky: number;
  /**
   * A monster of the defense night: it has no home to guard. With nobody to fight it asks defense.ts where to
   * walk (toward the inn's door) and what to break on the way.
   */
  march?: boolean;
  /** How close it must get to its target before it winds up, when that is not its usual range (a door, a barrier). */
  reach?: number;
  /** Steps left of walking slowly (a slowing ward). */
  slow?: number;
  /** Steps in a row a marching monster has failed to get nearer its target, and steps left of ignoring people after giving up. */
  stuck?: number; blind?: number;
  /** A boss: the move it will make next or is making (an index into its row's `boss.moves`); absent between attacks. */
  move?: number;
  /** A boss: how many attacks it has made (picks its next move), and how many monsters it has called (makes their ids). */
  made?: number; called?: number;
  /** A boss: steps it has spent walking after somebody without getting its attack off. */
  chase?: number;
}

/** The mind of a monster that has just been set down: its home is where it stands, and it is after nobody. */
export const newBrain = (area: string, x: number, y: number): Brain => ({ area, home: { x, y }, target: null, aim: { x: 0, y: 0 }, struck: false, kx: 0, ky: 0 });

/** A spitter's glob in the air. It flies from (x0, y0) to (tx, ty) in `steps` steps and hurts what stands there. */
export interface Spit {
  area: string;
  source: string; team: Team; row: string;
  x0: number; y0: number; tx: number; ty: number;
  t: number; steps: number;
  /** A boss's move that threw it (an index into its row's `boss.moves`): the glob lands with that move's numbers. */
  move?: number;
}

/** Where a glob is on the ground between its two ends, from 0 to 1 of its flight. */
export const spitAt = (p: Spit): { x: number; y: number; k: number } => {
  const k = p.t / p.steps;
  return { x: p.x0 + (p.tx - p.x0) * k, y: p.y0 + (p.ty - p.y0) * k, k };
};

export interface MonstersState {
  brains: Record<string, Brain>;
  spits: Spit[];
  /** The hit pause, slow motion and knockout (hitFeel.ts). */
  feel: HitFeelState;
  /** Monsters stand still and ignore everyone. For tests and scripts that need them out of the way. */
  calm: boolean;
}
export const newMonsters = (): MonstersState => ({ brains: {}, spits: [], feel: newHitFeel(), calm: false });

/** Placeholder numbers shared by every monster, in steps, pixels and pixels per second. */
export const MONSTER = {
  /** How long the "!" lasts before it comes for you. */
  notice: 18,
  stagger: 16,
  /** It gives up when its target is this far from its home, or this many times its notice distance away. */
  leash: 320, loseAt: 2,
  /** Walking home is slower than chasing. */
  homeSpeed: 0.6,
  /** The chaser's lunge, and how far ahead of itself the brute slams. */
  lunge: 260, slamAhead: 20,
  /** The spitter backs off when its target is closer than this, and its glob flies this fast. */
  keepAway: 70, spitSpeed: 170, spitMinSteps: 20, spitMaxSteps: 70,
  /** Pixels per step a hit shoves a monster, by tier, and how much of that is left each step after. */
  shove: [0.8, 2, 3.2, 3.2], shoveKeep: 0.8,
  /** A slowed monster walks at this share of its speed. */
  slowed: 0.45,
  /** A marching monster that cannot reach somebody for this many steps gives up on them for a while. */
  giveUp: 50, blind: 150,
  /** A boss that has walked after somebody this many steps without getting a close attack off stops trying (see `think`). */
  chase: 170,
  /** How far from itself a caller sets down the monsters it calls. */
  callOut: 30,
} as const;

/** The ground a monster stands on and blocks. What spells land on is the bigger `MONSTER_BODY` in actors.ts. */
export const MONSTER_FEET = { halfW: 9, halfD: 4 };

/** Put a monster into an area. Returns its actor. `hpTimes` scales its health (a raid's boss on a small or a late night). */
export function spawnMonster(world: World, area: string, row: string, id: string, x: number, y: number, hpTimes = 1): Actor {
  const r = monsterRow(row);
  const a = newActor({ id, kind: 'monster', team: 'wild', row: r.id, x, y, maxHp: Math.max(1, Math.round(r.hp * hpTimes)), feet: { ...(r.boss?.feet ?? MONSTER_FEET) } });
  if (r.boss) a.body = { ...r.boss.body };
  stateIn(world, area).actors.push(a);
  world.monsters.brains[id] = newBrain(area, x, y);
  return a;
}

/** Take monsters off an area's map, each with its brain. Returns the ones removed, in the order they stood in the list. */
export function removeMonsters(world: World, area: string, which: (a: Actor) => boolean): Actor[] {
  const list = stateIn(world, area).actors, gone = list.filter(a => a.kind === 'monster' && which(a));
  // in place: callers hold on to the list
  for (const a of gone) { list.splice(list.indexOf(a), 1); delete world.monsters.brains[a.id]; }
  return gone;
}

/** Stand a monster on every spawn point that names one. Called by newWorld. */
export function placeMonsters(world: World): void {
  for (const area of Object.values(AREAS)) for (const s of area.spawns) {
    if (s.monster && MONSTERS.some(m => m.id === s.monster)) spawnMonster(world, area.id, s.monster, `${area.id}:${s.id}`, s.x, s.y);
  }
}

/** A new morning: where a spawn `returns`, a monster beaten there is back (the forest stays wild). The rest stay gone. */
export function returnMonsters(world: World): void {
  for (const area of Object.values(AREAS)) for (const s of area.spawns) {
    const id = `${area.id}:${s.id}`;
    if (!s.returns || !s.monster || !MONSTERS.some(m => m.id === s.monster)) continue;
    const state = stateIn(world, area.id);
    if (state.actors.some(a => a.id === id && alive(a))) continue;
    // one beaten as the mage left the area is still lying there: it goes, and a fresh one stands in its place
    state.actors = state.actors.filter(a => a.id !== id);
    delete world.monsters.brains[id];
    spawnMonster(world, area.id, s.monster, id, s.x, s.y);
  }
}
