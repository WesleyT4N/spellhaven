// What a monster's attack does, from the wind-up that fixes where it will land to the hit: the chaser's dash, the brute's slam,
// the spitter's glob, the mender's croak and the caller's howl. When it attacks is in thinking.ts.
import { alive, mend, setState, type Actor, type Team } from '../actors';
import { moveActor, roomNear } from '../area';
import { STEP_HZ } from '../clock';
import { attackOf, monsterRow, type Attack, type MonsterRow } from '../data/monsters';
import { DEFENSE, feetDist, innShield } from '../defense/state';
import { landEffect } from '../effects';
import type { GameEvent } from '../events';
import { actorsHere, areaHere, findActor } from '../here';
import type { World } from '../world';
import { must } from '../../must';
import { MONSTER, MONSTER_FEET, spawnMonster, type Brain } from './state';
import { dist, face, inWay, spotOn } from './walking';

/** Land a monster's hit on every living actor of the other side within `radius` of a point. Returns how many it hit. */
export function strikeAt(world: World, events: GameEvent[], source: { id: string; team: Team }, row: MonsterRow, x: number, y: number, radius: number): number {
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

/** Stop and fix where the hit will land. From here the monster is committed until the strike is over. */
export function windUp(events: GameEvent[], a: Actor, b: Brain, row: Attack, target: { x: number; y: number }): void {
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
export function strike(world: World, events: GameEvent[], a: Actor, b: Brain, row: Attack): void {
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
function call(world: World, events: GameEvent[], a: Actor, b: Brain, row: Attack): void {
  const calls = row.calls;
  if (!calls) return;
  const area = areaHere(world), ids: string[] = [];
  for (let i = 0; i < calls.count; i++) {
    const n = b.called = (b.called ?? 0) + 1, id = `${a.id}:c${n}`, side = i % 2 ? 1 : -1;
    const at = roomNear(area, a.x + side * MONSTER.callOut, a.y + 10, MONSTER_FEET, actorsHere(world), { ...a }); // (a copy, so that he keeps clear of the caller too, and of the shield over the inn)
    spawnMonster(world, world.mage.area, calls.monster, id, at.x, at.y);
    const brain = must(world.monsters.brains[id], `the brain of ${id}`);
    if (b.march) { brain.march = true; brain.home = { ...b.home }; }
    ids.push(id);
    events.push({ type: 'monster-arrived', actor: id, row: calls.monster, gate: 'called', x: at.x, y: at.y });
  }
  events.push({ type: 'monster-called', actor: a.id, row: a.row, called: ids, x: a.x, y: a.y });
}

/** Globs in the air fly on, and the ones that land hurt whoever stands there. */
export function stepSpits(world: World, events: GameEvent[]): void {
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
