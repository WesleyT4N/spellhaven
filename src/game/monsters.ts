// Monsters. Stream E (monsters and hit feel) owns this file. A monster is an actor with a small state machine:
//
//   idle -> notice -> approach -> windup -> strike -> recover -> approach ...
//                                   \-> stagger (a hard enough hit breaks the wind-up) -> approach
//
// The wind-up is the warning: the monster stops, and where its hit will land is fixed when the wind-up starts, so
// the mage can step out of it or risk finishing a cast. Three behaviors make the three monsters (data/monsters.ts):
// the chaser lunges, the spitter lobs a glob at a spot, the brute slams the ground in front of it. Every hit goes
// through landEffect, the same as a spell. What a monster is thinking (its Brain) is kept beside the actor, by id.
import { alive, DIRS, newActor, setState, type Actor, type Team } from './actors';
import { moveActor } from './area';
import { AREAS } from './areas';
import { STEP_HZ } from './clock';
import { monsterRow, MONSTERS, type MonsterRow } from './data/monsters';
import { landEffect } from './effects';
import type { GameEvent } from './events';
import { newHitFeel, noteHits, type HitFeelState } from './hitFeel';
import { grant } from './progress';
import { rand } from './rng';
import { actorsHere, areaHere, stateHere, type World } from './world';

export type MonsterState = 'idle' | 'notice' | 'approach' | 'windup' | 'strike' | 'recover' | 'stagger';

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
} as const;

/** The ground a monster stands on and blocks. What spells land on is the bigger `MONSTER_BODY` in actors.ts. */
export const MONSTER_FEET = { halfW: 9, halfD: 4 };
const FEET = MONSTER_FEET;

/** Put a monster into an area. Returns its actor. */
export function spawnMonster(world: World, area: string, row: string, id: string, x: number, y: number): Actor {
  const r = monsterRow(row);
  const a = newActor({ id, kind: 'monster', team: 'wild', row: r.id, x, y, maxHp: r.hp, feet: { ...FEET } });
  world.areas[area].actors.push(a);
  world.monsters.brains[id] = { area, home: { x, y }, target: null, aim: { x: 0, y: 0 }, struck: false, kx: 0, ky: 0 };
  return a;
}

/** Stand a monster on every spawn point that names one. Called by newWorld. */
export function placeMonsters(world: World): void {
  for (const area of Object.values(AREAS)) for (const s of area.spawns) {
    if (MONSTERS.some(m => m.id === s.monster)) spawnMonster(world, area.id, s.monster!, `${area.id}:${s.id}`, s.x, s.y);
  }
}

const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Turn an actor to face along (dx, dy), to the nearest of the eight directions. */
function face(a: Actor, dx: number, dy: number): void {
  if (!dx && !dy) return;
  // DIRS starts at south and goes round by way of east, an eighth of a turn each
  const turn = Math.round(Math.atan2(dx, dy) / (Math.PI / 4));
  a.dir = DIRS[((turn % 8) + 8) % 8];
}

/** Walk an actor toward a point at a speed in pixels per second, sliding along whatever is in the way. */
function walkTo(world: World, a: Actor, x: number, y: number, speed: number): boolean {
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) return false;
  const s = Math.min(d, speed / STEP_HZ);
  face(a, dx, dy);
  return moveActor(areaHere(world), actorsHere(world), a, (dx / d) * s, (dy / d) * s);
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
    if (o.team === source.team || !alive(o) || dist(o, { x, y }) > radius) continue;
    landEffect(world, events, { tag: row.tag, damage: row.damage }, source, { kind: 'actor', id: o.id }, o.x, o.y);
    n++;
  }
  return n;
}

/** Called once per step by stepWorld, after the mage and his spells: monsters think and move, globs fly, hits are read. */
export function stepMonsters(world: World, events: GameEvent[]): void {
  const s = world.monsters, here = stateHere(world), area = world.mage.area;
  const monsters = here.actors.filter(a => a.kind === 'monster');
  // forget the brains of monsters that are gone, and globs left behind in another area
  const ids = new Set(monsters.map(a => a.id));
  for (const id of Object.keys(s.brains)) if (s.brains[id].area === area && !ids.has(id)) delete s.brains[id];
  if (s.spits.some(p => p.area !== area)) s.spits = s.spits.filter(p => p.area === area);

  for (const a of monsters) {
    if (!alive(a)) continue;
    const b = s.brains[a.id] ??= { area, home: { x: a.x, y: a.y }, target: null, aim: { x: 0, y: 0 }, struck: false, kx: 0, ky: 0 };
    a.t++;
    if (b.kx || b.ky) {
      moveActor(areaHere(world), actorsHere(world), a, b.kx, b.ky);
      b.kx *= MONSTER.shoveKeep; b.ky *= MONSTER.shoveKeep;
      if (Math.hypot(b.kx, b.ky) < 0.05) { b.kx = 0; b.ky = 0; }
    }
    if (!s.calm) think(world, events, a, b, monsterRow(a.row));
  }
  stepSpits(world, events);

  const hits = noteHits(world, events, id => ids.has(id) && !monsters.some(o => o.id !== id && alive(o)));
  for (const h of hits) {
    const a = monsters.find(o => o.id === h.actor);
    if (!a) continue;
    const row = monsterRow(a.row), b = s.brains[a.id];
    if (h.died) {
      for (const d of row.drops) if (rand(world.rng) < d.chance) grant(world, events, { items: [{ item: d.item, count: 1 }] });
      continue;
    }
    b.kx = h.dx * MONSTER.shove[h.tier] * row.shove; b.ky = h.dy * MONSTER.shove[h.tier] * row.shove;
    // being hit from out of sight still tells it who did it
    if (!b.target && actorsHere(world).some(o => o.id === h.source && alive(o) && o.team !== a.team)) {
      b.target = h.source;
      if (a.state === 'idle') setState(a, 'notice');
      events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
    }
    if (h.tier >= row.poise) setState(a, 'stagger');
  }
}

/** One monster's turn: follow its state machine. */
function think(world: World, events: GameEvent[], a: Actor, b: Brain, row: MonsterRow): void {
  let target = b.target ? actorsHere(world).find(o => o.id === b.target && alive(o)) ?? null : null;
  if (target && (dist(target, b.home) > MONSTER.leash || dist(target, a) > row.notice * MONSTER.loseAt)) target = null;
  if (!target && b.target) { b.target = null; if (a.state === 'approach' || a.state === 'notice') setState(a, 'idle'); }
  const state = a.state as MonsterState;

  if (state === 'idle') {
    const foe = nearestFoe(world, a.team, a, row.notice);
    if (foe && dist(foe, b.home) <= MONSTER.leash) {
      b.target = foe.id;
      face(a, foe.x - a.x, foe.y - a.y);
      setState(a, 'notice');
      events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
    } else if (dist(a, b.home) > 2) walkTo(world, a, b.home.x, b.home.y, row.speed * MONSTER.homeSpeed);
  } else if (state === 'notice') {
    if (target) face(a, target.x - a.x, target.y - a.y);
    if (a.t >= MONSTER.notice) setState(a, 'approach');
  } else if (state === 'approach') {
    if (!target) return;
    const d = dist(a, target);
    // a spitter with its target too close backs off first, and only spits from there if it is cornered
    if (row.behavior === 'spitter' && d < MONSTER.keepAway && walkTo(world, a, a.x - (target.x - a.x), a.y - (target.y - a.y), row.speed)) return;
    if (d <= row.range) windUp(events, a, b, row, target);
    else walkTo(world, a, target.x, target.y, row.speed);
  } else if (state === 'windup') {
    if (a.t >= row.windup) {
      setState(a, 'strike');
      b.struck = false;
      events.push({ type: 'monster-strike', actor: a.id, row: a.row, x: a.x, y: a.y });
    }
  } else if (state === 'strike') {
    strike(world, events, a, b, row);
    if (a.t >= row.strike) setState(a, 'recover');
  } else if (state === 'recover') {
    if (a.t >= row.recover) setState(a, target ? 'approach' : 'idle');
  } else if (a.t >= MONSTER.stagger) setState(a, target ? 'approach' : 'idle');
}

/** Stop and fix where the hit will land. From here the monster is committed until the strike is over. */
function windUp(events: GameEvent[], a: Actor, b: Brain, row: MonsterRow, target: Actor): void {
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
    if (++p.t < p.steps) continue;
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
