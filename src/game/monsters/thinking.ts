// What a monster does next: its state machine (see ../monsters.ts), one function for each state, and how a boss picks its moves.
import { alive, setState, type Actor } from '../actors';
import { attackOf, type Attack, type MonsterRow, type Move } from '../data/monsters';
import { marchOn } from '../defense/field';
import type { GameEvent } from '../events';
import { actorsHere } from '../here';
import { marchShare, sightShare } from '../sky';
import { speedShare, stateOf } from '../states';
import type { World } from '../world';
import { isMonsterState, MONSTER, type Brain, type MonsterState } from './state';
import { strike, strikeAt, windUp } from './strikes';
import { dist, face, flying, nearestFoe, sidestep, spotOn, walkTo } from './walking';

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

/** It has seen somebody: the "!" goes up, if it was not already busy with something. */
export function startle(events: GameEvent[], a: Actor): void {
  if (a.state === 'idle') setState(a, 'notice');
  events.push({ type: 'monster-noticed', actor: a.id, row: a.row, x: a.x, y: a.y });
}

/** One monster's step, as each state's function gets it. */
interface Turn {
  world: World; events: GameEvent[];
  a: Actor; b: Brain;
  /** Its row, and the numbers it attacks by now: the same but for a boss, whose move stands in for its row's. */
  base: MonsterRow; row: Attack;
  /** Who it is after, while they can still be got at. */
  target: Actor | null;
  /** How far it sees and how fast it walks right now. */
  sight: number; speed: number;
}

/** Let go of whoever it is after and go back to what it was doing; a marching one takes no notice of anybody for a while. */
function giveUp(a: Actor, b: Brain): void {
  b.target = null;
  if (b.march) b.blind = MONSTER.blind;
  setState(a, 'idle');
}

/** On its way to the inn, on a defense night: on along its road, or at whoever or whatever stands in it. */
function march({ world, events, a, b, row, speed }: Turn): void {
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
  if (next.foe.kind === 'obstacle') setState(a, 'approach'); else startle(events, a);
}

/** Nobody to fight: look out for somebody, or walk home. */
function idle(turn: Turn): void {
  const { world, events, a, b, row, sight, speed } = turn;
  // a mender with nobody to face croaks anyway once a monster near it is hurt
  if (row.behavior === 'mender' && hurtNear(world, a, row.radius)) { windUp(events, a, b, row, { x: a.x, y: a.y + 1 }); return; }
  if (b.march) { march(turn); return; }
  const foe = nearestFoe(world, a.team, a, sight);
  if (foe && dist(foe, b.home) <= MONSTER.leash) {
    b.target = foe.id;
    face(a, foe.x - a.x, foe.y - a.y);
    startle(events, a);
  } else if (dist(a, b.home) > 2) walkTo(world, a, b.home.x, b.home.y, speed * MONSTER.homeSpeed);
}

/** After somebody: up to them, and into the wind-up once they are in range. */
function approach({ world, events, a, b, base, row, target, speed }: Turn): void {
  if (!target) return;
  const at = spotOn(a, target), d = dist(a, at), person = target.kind !== 'obstacle';
  // a spitter with its target too close backs off first, and only spits from there if it is cornered (a boss
  // stands its ground, and nobody backs away from a door or a wall)
  if ((row.behavior === 'spitter' || row.behavior === 'mender') && !base.boss && person && d < MONSTER.keepAway && walkTo(world, a, a.x - (at.x - a.x), a.y - (at.y - a.y), speed)) return;
  // a boss that cannot catch somebody with a close attack stops trying: it takes its next move if that reaches
  // from afar, and otherwise turns back to its road for a while (so the mage cannot lead it round the town all night)
  if (base.boss && person && d > row.range && (b.chase = (b.chase ?? 0) + 1) > MONSTER.chase) {
    b.chase = 0; b.made = (b.made ?? 0) + 1; delete b.move;
    const far = base.boss.moves.findIndex(m => m.range >= d && !(m.calls && !mayCall(world, a, b, m.calls)));
    if (far >= 0) b.move = far;
    else { delete b.reach; giveUp(a, b); }
    return;
  }
  if (d <= (b.reach ?? row.range)) {
    // a monster that cannot attack while Muddy (the Capling: mud clogs its spit) keeps its distance and waits
    if (!(row.muddyStill && stateOf(world, a.id) === 'muddy')) windUp(events, a, b, row, at);
  } else if (!walkTo(world, a, at.x, at.y, speed) && b.march) {
    sidestep(world, a, at.x - a.x, at.y - a.y, speed);
    // a marching monster that cannot get at somebody (a wall between them) gives up and goes on to the inn
    if ((b.stuck = (b.stuck ?? 0) + 1) > MONSTER.giveUp && person) { b.stuck = 0; giveUp(a, b); }
  } else b.stuck = 0;
}

/** Striking, until its blow is spent. */
function striking({ world, events, a, b, row, target }: Turn): void {
  strike(world, events, a, b, row);
  if (a.t < row.strike) return;
  // a dash at the inn's door or a barrier that others stood in the way of still lands: a crowd at the door all push on it
  if (row.behavior === 'chaser' && !b.struck && b.reach !== undefined && target?.kind === 'obstacle') {
    const at = spotOn(a, target);
    if (dist(a, at) <= b.reach) strikeAt(world, events, { id: a.id, team: a.team }, row, at.x, at.y, 1);
  }
  setState(a, 'recover');
}

/** What a monster in each state does with its step. */
const TURNS: Record<MonsterState, (turn: Turn) => void> = {
  idle, approach, strike: striking,
  notice({ a, target }) {
    if (target) face(a, target.x - a.x, target.y - a.y);
    if (a.t >= MONSTER.notice) setState(a, 'approach');
  },
  windup({ events, a, b, row }) {
    if (a.t < row.windup) return;
    setState(a, 'strike');
    b.struck = false;
    events.push({ type: 'monster-strike', actor: a.id, row: a.row, x: a.x, y: a.y, ...(row.move === undefined ? {} : { move: row.move }), ...(row.behavior === 'brute' ? { ax: b.aim.x, ay: b.aim.y } : {}) });
  },
  recover({ a, b, base, row, target }) {
    if (a.t < row.recover) return;
    setState(a, target ? 'approach' : 'idle');
    // a boss's attack is over: the next one will be its next move
    if (base.boss) { b.made = (b.made ?? 0) + 1; b.chase = 0; delete b.move; }
  },
  stagger({ a, target }) { if (a.t >= MONSTER.stagger) setState(a, target ? 'approach' : 'idle'); },
};

/** Who it is still after: nobody once they are dead, gone, or too far off. */
function stillAfter(world: World, a: Actor, b: Brain, sight: number): Actor | null {
  const target = b.target ? actorsHere(world).find(o => o.id === b.target && alive(o)) : undefined;
  if (!target) return null;
  // a marching monster has no home to be led away from: it drops someone who gets away, and never a door or a barrier
  const away = dist(target, a), lost = b.march ? target.kind !== 'obstacle' && away > sight : dist(target, b.home) > MONSTER.leash || away > sight * MONSTER.loseAt;
  return lost ? null : target;
}

/** One monster's turn: follow its state machine. */
export function think(world: World, events: GameEvent[], a: Actor, b: Brain, base: MonsterRow): void {
  // a boss between attacks picks its next one, and attacks by that move's numbers until it is over
  if (base.boss && b.move === undefined && (a.state === 'idle' || a.state === 'notice' || a.state === 'approach')) pickMove(world, a, b, base);
  const row = attackOf(base, b.move), sight = row.notice * sightShare(world); // fog shortens it
  const target = stillAfter(world, a, b, sight);
  if (!target && b.target) { b.target = null; delete b.reach; b.stuck = 0; b.chase = 0; if (a.state === 'approach' || a.state === 'notice') setState(a, 'idle'); }
  const speed = row.speed * (b.slow ? MONSTER.slowed : 1) * speedShare(world, a.id); // Muddy: half speed
  // (a pose that is none of its states is one to get over)
  TURNS[isMonsterState(a.state) ? a.state : 'stagger']({ world, events, a, b, base, row, target, sight, speed });
}
