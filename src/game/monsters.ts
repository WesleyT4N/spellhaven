// Monsters. Stream E (monsters and hit feel) owns this file. A monster is an actor with a small state machine:
//
//   idle -> notice -> approach -> windup -> strike -> recover -> approach ...
//                                   \-> stagger (a hard enough hit breaks the wind-up) -> approach
//
// The wind-up is the warning: the monster stops, and where its hit will land is fixed when the wind-up starts, so
// the mage can step out of it or risk finishing a cast. Three behaviors make the monsters (data/monsters.ts):
// the chaser lunges, the spitter lobs a glob at a spot, the brute slams the ground in front of it. Every hit goes
// through landEffect, the same as a spell. A monster with a shell (the beach's crab) is a chaser that cannot be hurt
// until its wind-up starts: effects.ts (`shelled`) turns hits away while it is tucked in. What a monster is thinking (its Brain) is kept beside the actor, by id.
import { alive, dirToward, newActor, setState, type Actor, type Team } from './actors';
import { moveActor } from './area';
import { AREAS } from './areas';
import { STEP_HZ } from './clock';
import { monsterRow, MONSTERS, type MonsterRow } from './data/monsters';
import { marchOn } from './defense/field';
import { feetDist } from './defense/state';
import { landEffect } from './effects';
import type { GameEvent } from './events';
import { newHitFeel, noteHits, type HitFeelState } from './hitFeel';
import { spill } from './drops';
import { rand } from './rng';
import type { World } from './world';
import { actorsHere, areaHere, stateHere, stateIn } from './here';
import { speedShare, stateOf } from './states';
import { must } from '../must';

const MONSTER_STATES = ['idle', 'notice', 'approach', 'windup', 'strike', 'recover', 'stagger'] as const;
export type MonsterState = typeof MONSTER_STATES[number];
const isMonsterState = (s: string): s is MonsterState => MONSTER_STATES.some(m => m === s);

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
}

/** A spitter's glob in the air. It flies from (x0, y0) to (tx, ty) in `steps` steps and hurts what stands there. */
export interface Spit {
  area: string;
  source: string; team: Team; row: string;
  x0: number; y0: number; tx: number; ty: number;
  t: number; steps: number;
}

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
} as const;

/** The ground a monster stands on and blocks. What spells land on is the bigger `MONSTER_BODY` in actors.ts. */
export const MONSTER_FEET = { halfW: 9, halfD: 4 };
const FEET = MONSTER_FEET;

/** Put a monster into an area. Returns its actor. */
export function spawnMonster(world: World, area: string, row: string, id: string, x: number, y: number): Actor {
  const r = monsterRow(row);
  const a = newActor({ id, kind: 'monster', team: 'wild', row: r.id, x, y, maxHp: r.hp, feet: { ...FEET } });
  stateIn(world, area).actors.push(a);
  world.monsters.brains[id] = { area, home: { x, y }, target: null, aim: { x: 0, y: 0 }, struck: false, kx: 0, ky: 0 };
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
function returnMonsters(world: World): void {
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

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Turn an actor to face along (dx, dy), to the nearest of the eight directions. */
function face(a: Actor, dx: number, dy: number): void {
  if (!dx && !dy) return;
  a.dir = dirToward(dx, dy);
}

/** Walk an actor toward a point at a speed in pixels per second, sliding along whatever is in the way. */
function walkTo(world: World, a: Actor, x: number, y: number, speed: number): boolean {
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) return false;
  const s = Math.min(d, speed / STEP_HZ);
  face(a, dx, dy);
  return moveActor(areaHere(world), actorsHere(world), a, (dx / d) * s, (dy / d) * s);
}

/** The point of a target to go for: an actor's own spot, or the nearest point of something wide (a barrier, the inn's door). */
function spotOn(a: Actor, target: Actor): { x: number; y: number } {
  if (target.kind !== 'obstacle') return target;
  return { x: Math.max(target.x - target.feet.halfW, Math.min(target.x + target.feet.halfW, a.x)), y: Math.max(target.y - target.feet.halfD, Math.min(target.y + target.feet.halfD, a.y)) };
}

/** Blocked on the way somewhere: try a step to one side of it, the side chosen by the monster's id so a crowd spreads out. */
function sidestep(world: World, a: Actor, dx: number, dy: number, speed: number): boolean {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return false;
  const side = a.id.charCodeAt(a.id.length - 1) % 2 ? 1 : -1, s = speed / STEP_HZ;
  return moveActor(areaHere(world), actorsHere(world), a, (-dy / d) * s * side, (dx / d) * s * side);
}

/** The nearest living actor on the other side within `reach` pixels of a point. */
function nearestFoe(world: World, team: Team, p: { x: number; y: number }, reach: number): Actor | null {
  let best: Actor | null = null, bestD = reach;
  for (const o of actorsHere(world)) {
    const d = dist(o, p);
    if (o.team !== team && alive(o) && d <= bestD) { best = o; bestD = d; }
  }
  return best;
}

/** Land a monster's hit on every living actor of the other side within `radius` of a point. Returns how many it hit. */
function strikeAt(world: World, events: GameEvent[], source: { id: string; team: Team }, row: MonsterRow, x: number, y: number, radius: number): number {
  let n = 0;
  for (const o of actorsHere(world)) {
    // something wide (a barrier) is hit anywhere along it, not only at its middle
    if (o.team === source.team || !alive(o) || (o.kind === 'obstacle' ? feetDist({ x, y }, o) : dist(o, { x, y })) > radius) continue;
    landEffect(world, events, { tag: row.tag, damage: row.damage }, source, { kind: 'actor', id: o.id }, o.x, o.y);
    n++;
  }
  return n;
}

/** Called once per step by stepWorld, after the mage and his spells: monsters think and move, globs fly, hits are read. */
export function stepMonsters(world: World, events: GameEvent[]): void {
  if (events.some(e => e.type === 'day-started')) returnMonsters(world);
  const s = world.monsters, here = stateHere(world), area = world.mage.area;
  const monsters = here.actors.filter(a => a.kind === 'monster');
  // forget the brains of monsters that are gone, and globs left behind in another area
  const ids = new Set(monsters.map(a => a.id));
  for (const [id, brain] of Object.entries(s.brains)) if (brain.area === area && !ids.has(id)) delete s.brains[id];
  if (s.spits.some(p => p.area !== area)) s.spits = s.spits.filter(p => p.area === area);

  for (const a of monsters) {
    if (!alive(a)) continue;
    const b = s.brains[a.id] ??= { area, home: { x: a.x, y: a.y }, target: null, aim: { x: 0, y: 0 }, struck: false, kx: 0, ky: 0 };
    // Baked: stuck fast, its pose held, until the crust cracks off (states.ts)
    const baked = stateOf(world, a.id) === 'baked';
    if (!baked) a.t++;
    if (b.slow) b.slow--;
    if (b.blind) b.blind--;
    if (b.kx || b.ky) {
      moveActor(areaHere(world), actorsHere(world), a, b.kx, b.ky);
      b.kx *= MONSTER.shoveKeep; b.ky *= MONSTER.shoveKeep;
      if (Math.hypot(b.kx, b.ky) < 0.05) { b.kx = 0; b.ky = 0; }
    }
    if (!s.calm && !baked) think(world, events, a, b, monsterRow(a.row));
  }
  stepSpits(world, events);

  const hits = noteHits(world, events, id => ids.has(id) && !monsters.some(o => o.id !== id && alive(o)));
  for (const h of hits) {
    const a = monsters.find(o => o.id === h.actor);
    if (!a) continue;
    const row = monsterRow(a.row), b = must(s.brains[a.id], `the brain of ${a.id}`);
    if (h.died) {
      for (const d of row.drops) if (rand(world.rng) < d.chance) spill(world, events, d.item, 1, a.x, a.y);
      continue;
    }
    b.kx = h.dx * MONSTER.shove[h.tier] * row.shove; b.ky = h.dy * MONSTER.shove[h.tier] * row.shove;
    // being hit from out of sight still tells it who did it
    if (!b.target && actorsHere(world).some(o => o.id === h.source && alive(o) && o.team !== a.team)) {
      b.target = h.source;
      if (a.state === 'idle') setState(a, 'notice');
      events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
    }
    if (h.tier >= row.poise && !h.dot) setState(a, 'stagger');
  }
  // a hit that bounced off a shell hurt nothing, but it still tells the monster who threw it
  for (const e of events) {
    if (e.type !== 'hit-blocked') continue;
    const a = monsters.find(o => o.id === e.actor), b = a && s.brains[a.id];
    if (!a || !b || b.target || s.calm || !actorsHere(world).some(o => o.id === e.source && alive(o) && o.team !== a.team)) continue;
    b.target = e.source;
    if (a.state === 'idle') setState(a, 'notice');
    events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
  }
}

/** One monster's turn: follow its state machine. */
function think(world: World, events: GameEvent[], a: Actor, b: Brain, row: MonsterRow): void {
  let target = b.target ? actorsHere(world).find(o => o.id === b.target && alive(o)) ?? null : null;
  // a marching monster has no home to be led away from: it drops someone who gets away, and never a door or a barrier
  if (target && !b.march && (dist(target, b.home) > MONSTER.leash || dist(target, a) > row.notice * MONSTER.loseAt)) target = null;
  if (target && b.march && target.kind !== 'obstacle' && dist(target, a) > row.notice) target = null;
  if (!target && b.target) { b.target = null; delete b.reach; b.stuck = 0; if (a.state === 'approach' || a.state === 'notice') setState(a, 'idle'); }
  const state = isMonsterState(a.state) ? a.state : null;
  const speed = row.speed * (b.slow ? MONSTER.slowed : 1) * speedShare(world, a.id); // Muddy: half speed

  if (state === 'idle' && b.march) {
    const next = marchOn(world, a, row, (b.blind ?? 0) > 0);
    if (!next) return;
    if ('to' in next) {
      // somebody in the way (another monster, mostly): step round them
      if (!walkTo(world, a, next.to.x, next.to.y, speed)) sidestep(world, a, next.to.x - a.x, next.to.y - a.y, speed);
      return;
    }
    b.target = next.foe.id; b.stuck = 0;
    if (next.reach === undefined) delete b.reach; else b.reach = next.reach;
    const at = spotOn(a, next.foe);
    face(a, at.x - a.x, at.y - a.y);
    // a person gets the "!" first; a door or a barrier is just walked up to
    if (next.foe.kind === 'obstacle') setState(a, 'approach');
    else { setState(a, 'notice'); events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y }); }
  } else if (state === 'idle') {
    const foe = nearestFoe(world, a.team, a, row.notice);
    if (foe && dist(foe, b.home) <= MONSTER.leash) {
      b.target = foe.id;
      face(a, foe.x - a.x, foe.y - a.y);
      setState(a, 'notice');
      events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
    } else if (dist(a, b.home) > 2) walkTo(world, a, b.home.x, b.home.y, speed * MONSTER.homeSpeed);
  } else if (state === 'notice') {
    if (target) face(a, target.x - a.x, target.y - a.y);
    if (a.t >= MONSTER.notice) setState(a, 'approach');
  } else if (state === 'approach') {
    if (!target) return;
    const at = spotOn(a, target), d = dist(a, at);
    // a spitter with its target too close backs off first, and only spits from there if it is cornered
    if (row.behavior === 'spitter' && d < MONSTER.keepAway && walkTo(world, a, a.x - (at.x - a.x), a.y - (at.y - a.y), speed)) return;
    // a monster that cannot attack while Muddy (the Capling: mud clogs its spit) keeps its distance and waits
    if (d <= (b.reach ?? row.range)) { if (!(row.muddyStill && stateOf(world, a.id) === 'muddy')) windUp(events, a, b, row, at); }
    else if (!walkTo(world, a, at.x, at.y, speed) && b.march) {
      sidestep(world, a, at.x - a.x, at.y - a.y, speed);
      // a marching monster that cannot get at somebody (a wall between them) gives up and goes on to the inn
      if ((b.stuck = (b.stuck ?? 0) + 1) > MONSTER.giveUp && target.kind !== 'obstacle') { b.target = null; b.stuck = 0; b.blind = MONSTER.blind; setState(a, 'idle'); }
    } else b.stuck = 0;
  } else if (state === 'windup') {
    if (a.t >= row.windup) {
      setState(a, 'strike');
      b.struck = false;
      events.push({ type: 'monster-strike', actor: a.id, row: a.row, x: a.x, y: a.y });
    }
  } else if (state === 'strike') {
    strike(world, events, a, b, row);
    if (a.t >= row.strike) {
      // a dash at the inn's door or a barrier that others stood in the way of still lands: a crowd at the door all push on it
      if (row.behavior === 'chaser' && !b.struck && b.reach !== undefined && target?.kind === 'obstacle') {
        const at = spotOn(a, target);
        if (dist(a, at) <= b.reach) strikeAt(world, events, { id: a.id, team: a.team }, row, at.x, at.y, 1);
      }
      setState(a, 'recover');
    }
  } else if (state === 'recover') {
    if (a.t >= row.recover) setState(a, target ? 'approach' : 'idle');
  } else if (a.t >= MONSTER.stagger) setState(a, target ? 'approach' : 'idle');
}

/** Stop and fix where the hit will land. From here the monster is committed until the strike is over. */
function windUp(events: GameEvent[], a: Actor, b: Brain, row: MonsterRow, target: { x: number; y: number }): void {
  const dx = target.x - a.x, dy = target.y - a.y, d = Math.hypot(dx, dy) || 1;
  face(a, dx, dy);
  if (row.behavior === 'chaser') b.aim = { x: dx / d, y: dy / d };
  else if (row.behavior === 'spitter') b.aim = { x: target.x, y: target.y };
  else b.aim = { x: a.x + (dx / d) * MONSTER.slamAhead, y: a.y + (dy / d) * MONSTER.slamAhead };
  setState(a, 'windup');
  events.push({ type: 'monster-windup', actor: a.id, row: a.row, x: a.x, y: a.y, steps: row.windup });
}

/** One step of a strike. The chaser dashes and hits the first one it reaches; the others act on the first step. */
function strike(world: World, events: GameEvent[], a: Actor, b: Brain, row: MonsterRow): void {
  const source = { id: a.id, team: a.team };
  if (row.behavior === 'chaser') {
    moveActor(areaHere(world), actorsHere(world), a, b.aim.x * MONSTER.lunge / STEP_HZ, b.aim.y * MONSTER.lunge / STEP_HZ);
    if (!b.struck && strikeAt(world, events, source, row, a.x, a.y, row.radius) > 0) b.struck = true;
  } else if (a.t === 1 && row.behavior === 'brute') strikeAt(world, events, source, row, b.aim.x, b.aim.y, row.radius);
  else if (a.t === 1) {
    const flight = Math.round(dist(a, b.aim) / (MONSTER.spitSpeed / STEP_HZ));
    world.monsters.spits.push({ area: world.mage.area, source: a.id, team: a.team, row: row.id, x0: a.x, y0: a.y, tx: b.aim.x, ty: b.aim.y,
      t: 0, steps: Math.max(MONSTER.spitMinSteps, Math.min(MONSTER.spitMaxSteps, flight)) });
  }
}

/** Globs in the air fly on, and the ones that land hurt whoever stands there. */
function stepSpits(world: World, events: GameEvent[]): void {
  const spits = world.monsters.spits;
  for (let i = spits.length - 1; i >= 0; i--) {
    const p = spits[i];
    if (!p || ++p.t < p.steps) continue;
    spits.splice(i, 1);
    const row = monsterRow(p.row);
    const hit = strikeAt(world, events, { id: p.source, team: p.team }, row, p.tx, p.ty, row.radius);
    events.push({ type: 'spit-landed', row: p.row, x: p.tx, y: p.ty, hit: hit > 0 });
  }
}

/** Where a glob is on the ground between its two ends, from 0 to 1 of its flight. */
export const spitAt = (p: Spit): { x: number; y: number; k: number } => {
  const k = p.t / p.steps;
  return { x: p.x0 + (p.tx - p.x0) * k, y: p.y0 + (p.ty - p.y0) * k, k };
};
