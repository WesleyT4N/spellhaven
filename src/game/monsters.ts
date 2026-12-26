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
//
// Two more behaviors come with the raids on the town. The mender (the Balm Toad) keeps back like a spitter, and its
// strike hurts nobody: it gives HP back to the monsters round it. A boss (the Briar Mother, the Slag Golem) has
// several attacks, its `moves`, and makes them in turn: each time it is free to attack it picks the next one, and
// until that attack is over the move's numbers stand in for its row's (`attackOf`). A boss's caller move brings
// other monsters to its side. A flier (the Dusk Moth) passes over raised barriers unless it is Wet, and a monster
// with `siege` breaks walls and the inn's door faster.
import { alive, dirToward, isPillar, mend, newActor, setState, type Actor, type Team } from './actors';
import { moveActor, roomNear } from './area';
import { AREAS } from './areas';
import { STEP_HZ } from './clock';
import { attackOf, monsterRow, MONSTERS, type MonsterRow, type Move } from './data/monsters';
import { crosses, marchOn } from './defense/field';
import { DEFENSE, feetDist, innShield, isBarrier } from './defense/state';
import { landEffect } from './effects';
import type { GameEvent } from './events';
import { balksAt, footing } from './land';
import { newHitFeel, noteHits, type HitFeelState } from './hitFeel';
import { spill } from './drops';
import { rand } from './rng';
import type { World } from './world';
import { actorsHere, areaHere, findActor, stateHere, stateIn } from './here';
import { marchShare, sightShare } from './sky';
import { speedShare, stateOf } from './states';
import { missing, must } from '../must';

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
  /** A boss: the move it will make next or is making (an index into its row's `boss.moves`); absent between attacks. */
  move?: number;
  /** A boss: how many attacks it has made (picks its next move), and how many monsters it has called (makes their ids). */
  made?: number; called?: number;
  /** A boss: steps it has spent walking after somebody without getting its attack off. */
  chase?: number;
}

/** A spitter's glob in the air. It flies from (x0, y0) to (tx, ty) in `steps` steps and hurts what stands there. */
export interface Spit {
  area: string;
  source: string; team: Team; row: string;
  x0: number; y0: number; tx: number; ty: number;
  t: number; steps: number;
  /** A boss's move that threw it (an index into its row's `boss.moves`): the glob lands with that move's numbers. */
  move?: number;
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
  /** A boss that has walked after somebody this many steps without getting a close attack off stops trying (see `think`). */
  chase: 170,
  /** How far from itself a caller sets down the monsters it calls. */
  callOut: 30,
} as const;

/** The ground a monster stands on and blocks. What spells land on is the bigger `MONSTER_BODY` in actors.ts. */
export const MONSTER_FEET = { halfW: 9, halfD: 4 };
const FEET = MONSTER_FEET;

/** Put a monster into an area. Returns its actor. `hpTimes` scales its health (a raid's boss on a small or a late night). */
export function spawnMonster(world: World, area: string, row: string, id: string, x: number, y: number, hpTimes = 1): Actor {
  const r = monsterRow(row);
  const a = newActor({ id, kind: 'monster', team: 'wild', row: r.id, x, y, maxHp: Math.max(1, Math.round(r.hp * hpTimes)), feet: { ...(r.boss?.feet ?? FEET) } });
  if (r.boss) a.body = { ...r.boss.body };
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

/** Is this a wall a flier passes over: a raised barrier or a wall spell's pillar (never the inn's door or the shield over it)? */
const isWall = (o: Actor): boolean => isBarrier(o) || isPillar(o);

/**
 * Is this monster in the air right now? A flier is, unless it is Wet: soaked wings cannot lift it. One that was
 * soaked while over a wall stays up until it is clear of it, so it is never set down inside one.
 */
export function flying(world: World, a: Actor): boolean {
  if (a.kind !== 'monster' || !monsterRow(a.row).flies) return false;
  if (stateOf(world, a.id) !== 'wet') return true;
  return actorsHere(world).some(o => isWall(o) && alive(o) && Math.abs(o.x - a.x) < o.feet.halfW + a.feet.halfW && Math.abs(o.y - a.y) < o.feet.halfD + a.feet.halfD);
}

/** Everything that can stand in a monster's way where it is: every actor here, less the walls a flier passes over. */
function inWay(world: World, a: Actor): readonly Actor[] {
  const all = actorsHere(world);
  return flying(world, a) ? all.filter(o => !isWall(o)) : all;
}

/** How far ahead of its feet a monster looks for flames, in pixels. */
const BALK = 10;

/** Walk an actor toward a point at a speed in pixels per second, sliding along whatever is in the way. */
function walkTo(world: World, a: Actor, x: number, y: number, speed: number): boolean {
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) return false;
  const s = Math.min(d, speed * footing(world, a) / STEP_HZ);
  face(a, dx, dy);
  if (balksAt(world, a, a.x + (dx / d) * BALK, a.y + (dy / d) * BALK)) return false; // it will not walk into flames
  return moveActor(areaHere(world), inWay(world, a), a, (dx / d) * s, (dy / d) * s);
}

/** The point of a target to go for: an actor's own spot, or the nearest point of something wide (a barrier, the inn's door). */
function spotOn(a: { x: number; y: number }, target: Actor): { x: number; y: number } {
  if (target.kind !== 'obstacle') return target;
  if (target.feet.round) {
    const d = dist(a, target), k = d > target.feet.halfW ? target.feet.halfW / d : 1;
    return { x: target.x + (a.x - target.x) * k, y: target.y + (a.y - target.y) * k };
  }
  return { x: Math.max(target.x - target.feet.halfW, Math.min(target.x + target.feet.halfW, a.x)), y: Math.max(target.y - target.feet.halfD, Math.min(target.y + target.feet.halfD, a.y)) };
}

/** Blocked on the way somewhere: try a step to one side of it, the side chosen by the monster's id so a crowd spreads out. */
function sidestep(world: World, a: Actor, dx: number, dy: number, speed: number): boolean {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return false;
  const side = a.id.charCodeAt(a.id.length - 1) % 2 ? 1 : -1, s = speed / STEP_HZ;
  if (balksAt(world, a, a.x + (-dy / d) * BALK * side, a.y + (dx / d) * BALK * side)) return false;
  return moveActor(areaHere(world), inWay(world, a), a, (-dy / d) * s * side, (dx / d) * s * side);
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

/** Does the shield over the inn stand between a monster and somebody? */
function underShield(world: World, a: Actor, o: Actor): boolean {
  const shield = innShield(world);
  return shield !== null && crosses(a, o, shield);
}

/** Land a monster's hit on every living actor of the other side within `radius` of a point. Returns how many it hit. */
function strikeAt(world: World, events: GameEvent[], source: { id: string; team: Team }, row: MonsterRow, x: number, y: number, radius: number): number {
  let n = 0;
  const shield = innShield(world);
  for (const o of actorsHere(world)) {
    // whoever is under the shield over the inn, and its door, is out of reach: the shield takes the blow
    if (shield && o !== shield && feetDist(o, shield) === 0) continue;
    // something wide (a barrier) is hit anywhere along it, not only at its middle
    if (o.team === source.team || !alive(o) || (o.kind === 'obstacle' ? feetDist({ x, y }, o) : dist(o, { x, y })) > radius) continue;
    const at = o.feet.round ? spotOn({ x, y }, o) : o;
    // a monster made for breaking things (`siege`) does more to a wall or the inn's door
    landEffect(world, events, { tag: row.tag, damage: row.damage * (o.kind === 'obstacle' ? row.siege ?? 1 : 1) }, source, { kind: 'actor', id: o.id }, at.x, at.y);
    // the shield over the inn stings whoever strikes it
    const by = o === shield ? findActor(world, source.id) : undefined;
    if (by) landEffect(world, events, { tag: 'force', damage: DEFENSE.shieldSting }, { id: o.id, team: o.team }, { kind: 'actor', id: by.id }, by.x, by.y);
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
    if (!alive(a) || monsterRow(a.row).own) continue; // (a feature steps its own foes: FeatureRules.foes)
    const b = s.brains[a.id] ??= { area, home: { x: a.x, y: a.y }, target: null, aim: { x: 0, y: 0 }, struck: false, kx: 0, ky: 0 };
    // Baked: stuck fast, its pose held, until the crust cracks off (states.ts)
    const baked = stateOf(world, a.id) === 'baked';
    if (!baked) a.t++;
    if (b.slow) b.slow--;
    if (b.blind) b.blind--;
    if (b.kx || b.ky) {
      moveActor(areaHere(world), inWay(world, a), a, b.kx, b.ky);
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
    const row = monsterRow(a.row);
    if (h.died) {
      for (const d of row.drops) if (rand(world.rng) < d.chance) spill(world, events, d.item, d.count ?? 1, a.x, a.y);
      continue;
    }
    if (row.own) continue;
    const b = s.brains[a.id] ?? missing(`the brain of ${a.id}`);
    b.kx = h.dx * MONSTER.shove[h.tier] * row.shove; b.ky = h.dy * MONSTER.shove[h.tier] * row.shove;
    // being hit from out of sight still tells it who did it (but nobody can be got at under the shield over the inn)
    if (!b.target && actorsHere(world).some(o => o.id === h.source && alive(o) && o.team !== a.team && !underShield(world, a, o))) {
      b.target = h.source;
      if (a.state === 'idle') setState(a, 'notice');
      events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
    }
    if (h.tier >= row.poise && !h.dot) { setState(a, 'stagger'); delete b.move; }
  }
  // a hit that bounced off a shell hurt nothing, but it still tells the monster who threw it
  for (const e of events) {
    if (e.type !== 'hit-blocked') continue;
    const a = monsters.find(o => o.id === e.actor), b = a && s.brains[a.id];
    if (!a || !b || b.target || monsterRow(a.row).own || s.calm || !actorsHere(world).some(o => o.id === e.source && alive(o) && o.team !== a.team && !underShield(world, a, o))) continue;
    b.target = e.source;
    if (a.state === 'idle') setState(a, 'notice');
    events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
  }
}

/** How many of the monsters a caller has called are still alive (their ids begin with its own). */
const calledAlive = (world: World, a: Actor): number => actorsHere(world).filter(o => o.kind === 'monster' && alive(o) && o.id.startsWith(`${a.id}:c`)).length;

/** May a caller call again: not while enough of the called are still alive, and not once it has called all it has in it. */
const mayCall = (world: World, a: Actor, b: Brain, calls: NonNullable<Move['calls']>): boolean =>
  calledAlive(world, a) + calls.count <= calls.most && (b.called ?? 0) + calls.count <= calls.total;

/**
 * A boss picks its next move: the next in its row's `order`, passing over a call while enough of the called are
 * still alive or once it has called its fill. Called whenever it is free to attack and has none picked.
 */
function pickMove(world: World, a: Actor, b: Brain, row: MonsterRow): void {
  const boss = row.boss;
  if (!boss) return;
  const made = b.made ?? 0;
  for (let k = 0; k < boss.order.length; k++) {
    const i = boss.order[(made + k) % boss.order.length], m = i === undefined ? undefined : boss.moves[i];
    if (i === undefined || !m) continue;
    if (m.calls && !mayCall(world, a, b, m.calls)) continue;
    b.move = i;
    return;
  }
  b.move = boss.order[0] ?? 0;
}

/** A hurt monster (other than itself) within a mender's reach: the reason it croaks without anybody to face. */
const hurtNear = (world: World, a: Actor, radius: number): boolean =>
  actorsHere(world).some(o => o !== a && o.kind === 'monster' && o.team === a.team && alive(o) && o.hp < o.maxHp && dist(o, a) <= radius);

/** One monster's turn: follow its state machine. */
function think(world: World, events: GameEvent[], a: Actor, b: Brain, base: MonsterRow): void {
  // a boss between attacks picks its next one, and attacks by that move's numbers until it is over
  if (base.boss && b.move === undefined && (a.state === 'idle' || a.state === 'notice' || a.state === 'approach')) pickMove(world, a, b, base);
  const row = attackOf(base, b.move), sight = row.notice * sightShare(world); // fog shortens it
  let target = b.target ? actorsHere(world).find(o => o.id === b.target && alive(o)) ?? null : null;
  // a marching monster has no home to be led away from: it drops someone who gets away, and never a door or a barrier
  if (target && !b.march && (dist(target, b.home) > MONSTER.leash || dist(target, a) > sight * MONSTER.loseAt)) target = null;
  if (target && b.march && target.kind !== 'obstacle' && dist(target, a) > sight) target = null;
  if (!target && b.target) { b.target = null; delete b.reach; b.stuck = 0; b.chase = 0; if (a.state === 'approach' || a.state === 'notice') setState(a, 'idle'); }
  const state = isMonsterState(a.state) ? a.state : null;
  const speed = row.speed * (b.slow ? MONSTER.slowed : 1) * speedShare(world, a.id); // Muddy: half speed

  // a mender with nobody to face croaks anyway once a monster near it is hurt
  if (state === 'idle' && row.behavior === 'mender' && hurtNear(world, a, row.radius)) { windUp(events, a, b, row, { x: a.x, y: a.y + 1 }); return; }
  if (state === 'idle' && b.march) {
    const next = marchOn(world, a, row, (b.blind ?? 0) > 0, flying(world, a));
    if (!next) return;
    if ('to' in next) {
      const pace = speed * marchShare(world); // slower in fog
      // somebody in the way (another monster, mostly): step round them
      if (!walkTo(world, a, next.to.x, next.to.y, pace)) sidestep(world, a, next.to.x - a.x, next.to.y - a.y, pace);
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
    const foe = nearestFoe(world, a.team, a, sight);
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
    // a spitter with its target too close backs off first, and only spits from there if it is cornered (a boss
    // stands its ground, and nobody backs away from a door or a wall)
    if ((row.behavior === 'spitter' || row.behavior === 'mender') && !base.boss && target.kind !== 'obstacle' && d < MONSTER.keepAway && walkTo(world, a, a.x - (at.x - a.x), a.y - (at.y - a.y), speed)) return;
    // a boss that cannot catch somebody with a close attack stops trying: it takes its next move if that reaches
    // from afar, and otherwise turns back to its road for a while (so the mage cannot lead it round the town all night)
    if (base.boss && target.kind !== 'obstacle' && d > row.range && (b.chase = (b.chase ?? 0) + 1) > MONSTER.chase) {
      b.chase = 0; b.made = (b.made ?? 0) + 1; delete b.move;
      const far = base.boss.moves.findIndex(m => m.range >= d && !(m.calls && !mayCall(world, a, b, m.calls)));
      if (far >= 0) b.move = far;
      else { b.target = null; delete b.reach; if (b.march) b.blind = MONSTER.blind; setState(a, 'idle'); }
      return;
    }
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
      events.push({ type: 'monster-strike', actor: a.id, row: a.row, x: a.x, y: a.y, ...(row.move === undefined ? {} : { move: row.move }), ...(row.behavior === 'brute' ? { ax: b.aim.x, ay: b.aim.y } : {}) });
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
    if (a.t >= row.recover) {
      setState(a, target ? 'approach' : 'idle');
      // a boss's attack is over: the next one will be its next move
      if (base.boss) { b.made = (b.made ?? 0) + 1; b.chase = 0; delete b.move; }
    }
  } else if (a.t >= MONSTER.stagger) setState(a, target ? 'approach' : 'idle');
}

/** Stop and fix where the hit will land. From here the monster is committed until the strike is over. */
function windUp(events: GameEvent[], a: Actor, b: Brain, row: ReturnType<typeof attackOf>, target: { x: number; y: number }): void {
  const dx = target.x - a.x, dy = target.y - a.y, d = Math.hypot(dx, dy) || 1;
  face(a, dx, dy);
  if (row.behavior === 'chaser') b.aim = { x: dx / d, y: dy / d };
  else if (row.behavior === 'spitter') b.aim = { x: target.x, y: target.y };
  // a mender's croak and a caller's howl go out round itself
  else if (row.behavior === 'mender' || row.behavior === 'caller') b.aim = { x: a.x, y: a.y };
  else b.aim = { x: a.x + (dx / d) * MONSTER.slamAhead, y: a.y + (dy / d) * MONSTER.slamAhead };
  setState(a, 'windup');
  b.chase = 0;
  events.push({ type: 'monster-windup', actor: a.id, row: a.row, x: a.x, y: a.y, steps: row.windup, ...(row.move === undefined ? {} : { move: row.move }) });
}

/** One step of a strike. The chaser dashes and hits the first one it reaches; the others act on the first step. */
function strike(world: World, events: GameEvent[], a: Actor, b: Brain, row: ReturnType<typeof attackOf>): void {
  const source = { id: a.id, team: a.team };
  if (row.behavior === 'chaser') {
    moveActor(areaHere(world), inWay(world, a), a, b.aim.x * MONSTER.lunge / STEP_HZ, b.aim.y * MONSTER.lunge / STEP_HZ);
    if (!b.struck && strikeAt(world, events, source, row, a.x, a.y, row.radius) > 0) b.struck = true;
  } else if (a.t === 1 && row.behavior === 'brute') strikeAt(world, events, source, row, b.aim.x, b.aim.y, row.radius);
  else if (a.t === 1 && row.behavior === 'mender') mendRound(world, events, a, row);
  else if (a.t === 1 && row.behavior === 'caller') call(world, events, a, b, row);
  else if (a.t === 1) {
    const flight = Math.round(dist(a, b.aim) / (MONSTER.spitSpeed / STEP_HZ));
    world.monsters.spits.push({ area: world.mage.area, source: a.id, team: a.team, row: row.id, x0: a.x, y0: a.y, tx: b.aim.x, ty: b.aim.y,
      t: 0, steps: Math.max(MONSTER.spitMinSteps, Math.min(MONSTER.spitMaxSteps, flight)), ...(b.move === undefined ? {} : { move: b.move }) });
  }
}

/** A mender's croak: every other living monster of its side within reach gets HP back. */
function mendRound(world: World, events: GameEvent[], a: Actor, row: MonsterRow): void {
  let mended = 0;
  for (const o of actorsHere(world)) {
    if (o === a || o.kind !== 'monster' || o.team !== a.team || !alive(o) || dist(o, a) > row.radius) continue;
    const amount = mend(o, row.mends ?? 0);
    if (amount <= 0) continue;
    mended++;
    events.push({ type: 'actor-healed', actor: o.id, amount, hp: o.hp, source: a.id, x: o.x, y: o.y });
  }
  events.push({ type: 'monster-mended', actor: a.id, row: a.row, x: a.x, y: a.y, radius: row.radius, mended });
}

/**
 * A caller's howl: the monsters it calls stand up round it, already after whoever it is after. They are its own
 * (their ids begin with its id), and on a defense night they march like it does.
 */
function call(world: World, events: GameEvent[], a: Actor, b: Brain, row: ReturnType<typeof attackOf>): void {
  const calls = row.calls;
  if (!calls) return;
  const area = areaHere(world), ids: string[] = [];
  for (let i = 0; i < calls.count; i++) {
    const n = b.called = (b.called ?? 0) + 1, id = `${a.id}:c${n}`, side = i % 2 ? 1 : -1;
    const at = roomNear(area, a.x + side * MONSTER.callOut, a.y + 10, FEET, actorsHere(world), { ...a }); // (a copy, so that he keeps clear of the caller too, and of the shield over the inn)
    spawnMonster(world, world.mage.area, calls.monster, id, at.x, at.y);
    const brain = must(world.monsters.brains[id], `the brain of ${id}`);
    if (b.march) { brain.march = true; brain.home = { ...b.home }; }
    ids.push(id);
    events.push({ type: 'monster-arrived', actor: id, row: calls.monster, gate: 'called', x: at.x, y: at.y });
  }
  events.push({ type: 'monster-called', actor: a.id, row: a.row, called: ids, x: a.x, y: a.y });
}

/** Globs in the air fly on, and the ones that land hurt whoever stands there. */
function stepSpits(world: World, events: GameEvent[]): void {
  const spits = world.monsters.spits;
  for (let i = spits.length - 1; i >= 0; i--) {
    const p = spits[i];
    if (!p || ++p.t < p.steps) continue;
    spits.splice(i, 1);
    const row = attackOf(monsterRow(p.row), p.move);
    const hit = strikeAt(world, events, { id: p.source, team: p.team }, row, p.tx, p.ty, row.radius);
    events.push({ type: 'spit-landed', row: p.row, x: p.tx, y: p.ty, hit: hit > 0, radius: row.radius });
  }
}

/** Where a glob is on the ground between its two ends, from 0 to 1 of its flight. */
export const spitAt = (p: Spit): { x: number; y: number; k: number } => {
  const k = p.t / p.steps;
  return { x: p.x0 + (p.tx - p.x0) * k, y: p.y0 + (p.ty - p.y0) * k, k };
};
