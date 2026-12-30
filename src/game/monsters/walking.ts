// How a monster finds its way about: what stands in its way (less for a flier), walking toward a spot and round whoever is
// there, and who it can get at.
import { alive, dirToward, isPillar, type Actor, type Team } from '../actors';
import { moveActor } from '../area';
import { STEP_HZ } from '../clock';
import { monsterRow } from '../data/monsters';
import { crosses } from '../defense/field';
import { innShield, isBarrier } from '../defense/state';
import { actorsHere, areaHere } from '../here';
import { balksAt, footing } from '../land';
import { stateOf } from '../states';
import type { World } from '../world';

export const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Turn an actor to face along (dx, dy), to the nearest of the eight directions. */
export function face(a: Actor, dx: number, dy: number): void {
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
export function inWay(world: World, a: Actor): readonly Actor[] {
  const all = actorsHere(world);
  return flying(world, a) ? all.filter(o => !isWall(o)) : all;
}

/** How far ahead of its feet a monster looks for flames, in pixels. */
const BALK = 10;

/** Walk an actor toward a point at a speed in pixels per second, sliding along whatever is in the way. */
export function walkTo(world: World, a: Actor, x: number, y: number, speed: number): boolean {
  const dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy);
  if (d < 1e-6) return false;
  const s = Math.min(d, speed * footing(world, a) / STEP_HZ);
  face(a, dx, dy);
  if (balksAt(world, a, a.x + (dx / d) * BALK, a.y + (dy / d) * BALK)) return false; // it will not walk into flames
  return moveActor(areaHere(world), inWay(world, a), a, (dx / d) * s, (dy / d) * s);
}

/** The point of a target to go for: an actor's own spot, or the nearest point of something wide (a barrier, the inn's door). */
export function spotOn(a: { x: number; y: number }, target: Actor): { x: number; y: number } {
  if (target.kind !== 'obstacle') return target;
  if (target.feet.round) {
    const d = dist(a, target), k = d > target.feet.halfW ? target.feet.halfW / d : 1;
    return { x: target.x + (a.x - target.x) * k, y: target.y + (a.y - target.y) * k };
  }
  return { x: Math.max(target.x - target.feet.halfW, Math.min(target.x + target.feet.halfW, a.x)), y: Math.max(target.y - target.feet.halfD, Math.min(target.y + target.feet.halfD, a.y)) };
}

/** Blocked on the way somewhere: try a step to one side of it, the side chosen by the monster's id so a crowd spreads out. */
export function sidestep(world: World, a: Actor, dx: number, dy: number, speed: number): boolean {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return false;
  const side = a.id.charCodeAt(a.id.length - 1) % 2 ? 1 : -1, s = speed / STEP_HZ;
  if (balksAt(world, a, a.x + (-dy / d) * BALK * side, a.y + (dx / d) * BALK * side)) return false;
  return moveActor(areaHere(world), inWay(world, a), a, (-dy / d) * s * side, (dx / d) * s * side);
}

/** The nearest living actor on the other side within `reach` pixels of a point. */
export function nearestFoe(world: World, team: Team, p: { x: number; y: number }, reach: number): Actor | null {
  let best: Actor | null = null, bestD = reach;
  for (const o of actorsHere(world)) {
    const d = dist(o, p);
    if (o.team !== team && alive(o) && d <= bestD) { best = o; bestD = d; }
  }
  return best;
}

/** Does the shield over the inn stand between a monster and somebody? */
export function underShield(world: World, a: Actor, o: Actor): boolean {
  const shield = innShield(world);
  return shield !== null && crosses(a, o, shield);
}
