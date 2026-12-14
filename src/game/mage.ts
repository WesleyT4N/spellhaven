// The player's mage: an actor with a velocity, mana, a cast and a dodge step. Pure rules, stepped with one Intent per step; drawing lives
// in src/scenes/play.ts.
import { dirOf, newActor, setState, vecOf, type Actor } from './actors';
import { moveActor } from './area';
import { areaOf } from './areas';
import { STEP_HZ } from './clock';
import type { GameEvent } from './events';
import type { Intent } from './intent';
import { finishUse, USE_STEPS, USE_WALK } from './consume';
import { holdingStaff } from './bag';
import { beginCast } from './runes';
import { actorsHere, areaHere, type World } from './world';

export interface Mage extends Actor {
  kind: 'mage';
  state: 'idle' | 'walk' | 'cast' | 'dodge' | 'use';
  /** How fast he is moving, in map pixels per step. Walking eases it toward the held direction; a dodge sets it. */
  vx: number; vy: number;
  /** Steps until he can dodge again (0 when ready). */
  dodgeCd: number;
  /** Cast was pressed during a dodge: the cast starts as the dodge ends. */
  castQueued: boolean;
  /** The id of the area he is in. */
  area: string;
  mana: number; maxMana: number;
  /** The spell being cast and how many steps its cast takes; null when not casting. */
  casting: string | null;
  castSteps: number;
  /** The item he is eating or drinking (state 'use'), or null. consume.ts starts it; it is used up when he finishes. */
  using: string | null;
}

/** Top walking speed in map pixels per second. Placeholder until movement is tuned. */
export const WALK_SPEED = 96;
/** How fast he walks while casting, as a share of his walking speed (decided: slowly; placeholder: how slowly). */
export const CAST_WALK = 0.4;
/** Steps to reach top speed from a standstill, and to slide to a stop once the direction is released. */
export const ACCEL_STEPS = 6, STOP_STEPS = 7;
/**
 * The dodge step, a quick hop out of the way: DODGE_STEPS long, starting at DODGE_SPEED (px/s) and easing down to WALK_SPEED, in one locked
 * direction. He cannot be hurt for its first DODGE_INVULN steps, and cannot dodge again until DODGE_REST steps
 * after it ends. All four are placeholders picked for feel.
 */
export const DODGE_STEPS = 14, DODGE_SPEED = 400, DODGE_INVULN = 10, DODGE_REST = 24;
/** The furthest he can move along one axis in one step (the first step of a dodge). */
export const MAX_STEP_DIST = DODGE_SPEED / STEP_HZ;
/** A move longer than this is made in pieces, so a fast mage stops flush against a wall and never skips past one. */
const MOVE_PIECE = 2;

/** Placeholder maximums. Spells spend mana (runes.ts); nothing hurts the mage yet. */
export const MAGE_HP = 100, MAGE_MANA = 100;

export function newMage(area: string): Mage {
  const { x, y } = areaOf(area).start;
  return { ...newActor({ id: 'mage', kind: 'mage', team: 'town', x, y, maxHp: MAGE_HP }), kind: 'mage', state: 'idle',
    area, vx: 0, vy: 0, dodgeCd: 0, castQueued: false, mana: MAGE_MANA, maxMana: MAGE_MANA, casting: null, castSteps: 0, using: null };
}

/** Move the mage by his velocity, in short pieces. An axis that hits something loses its speed. */
function moveMage(world: World): void {
  const m = world.mage;
  if (!m.vx && !m.vy) return;
  const area = areaHere(world), others = actorsHere(world);
  const n = Math.ceil(Math.max(Math.abs(m.vx), Math.abs(m.vy)) / MOVE_PIECE);
  let hitX = false, hitY = false;
  for (let i = 0; i < n; i++) {
    const x = m.x, y = m.y;
    moveActor(area, others, m, hitX ? 0 : m.vx / n, hitY ? 0 : m.vy / n);
    if (m.vx && m.x === x) hitX = true;
    if (m.vy && m.y === y) hitY = true;
  }
  if (hitX) m.vx = 0;
  if (hitY) m.vy = 0;
}

/**
 * Walk: ease the mage's velocity toward the held direction at `topSpeed` (map pixels per second), or toward a
 * stop when nothing is held, then move him. Turns him to face the held direction unless `turn` is false. Every
 * way of walking (plain, or slowed by something) goes through here with its own top speed.
 */
export function steer(world: World, intent: Intent, topSpeed: number, turn = true): void {
  const m = world.mage;
  const dir = dirOf(intent.x, intent.y);
  let tx = 0, ty = 0;
  if (dir) {
    if (turn) m.dir = dir;
    // diagonal steps cover the same ground per second as straight ones
    const v = vecOf(dir);
    tx = v.x * topSpeed / STEP_HZ; ty = v.y * topSpeed / STEP_HZ;
  }
  // velocity closes on its target in a straight line, by a fixed amount per step: quicker to start than to stop
  const most = WALK_SPEED / STEP_HZ / (dir ? ACCEL_STEPS : STOP_STEPS);
  const dx = tx - m.vx, dy = ty - m.vy, gap = Math.hypot(dx, dy);
  if (gap <= most) { m.vx = tx; m.vy = ty; }
  else { m.vx += dx / gap * most; m.vy += dy / gap * most; }
  moveMage(world);
}

/** The speed of a dodge (map pixels per step) on its step `t`, counted from 0: fast out, easing down to a walk on its last step. */
export const dodgeSpeed = (t: number): number => (DODGE_SPEED + (WALK_SPEED - DODGE_SPEED) * t / (DODGE_STEPS - 1)) / STEP_HZ;

/**
 * Start a dodge if dodge was pressed and he has rested. A dodge interrupts a cast: the cast is dropped with a
 * 'cast-cancelled' event, and its spell never goes off. Returns true if he dodged this step.
 */
export function tryDodge(world: World, intent: Intent, events: GameEvent[]): boolean {
  const m = world.mage;
  if (!intent.dodge || m.dodgeCd > 0) return false;
  if (m.casting !== null) {
    events.push({ type: 'cast-cancelled', actor: m.id, spell: m.casting });
    m.casting = null;
  }
  // and cuts eating or drinking short: the item is kept
  if (m.state === 'use' && m.using !== null) events.push({ type: 'use-cancelled', actor: m.id, item: m.using });
  m.using = null;
  // dodge the way the stick points, or the way he faces when nothing is held
  m.dir = dirOf(intent.x, intent.y) ?? m.dir;
  m.state = 'dodge'; m.t = 0; m.dodgeCd = DODGE_STEPS + DODGE_REST; m.invuln = Math.max(m.invuln, DODGE_INVULN);
  m.castQueued = false;
  events.push({ type: 'dodge-start', actor: m.id, x: m.x, y: m.y, dir: m.dir });
  dodgeStep(world);
  return true;
}

/**
 * Advance the mage one step. Emits 'cast-start' when a cast begins and 'cast-end' when it finishes (the spell
 * goes off as it finishes: spells.ts reads that event later in the same step), 'dodge-start' when he dodges, and
 * 'cast-cancelled' when that dodge cut a cast short. While he eats or drinks (state 'use', started by consume.ts) he
 * ambles at USE_WALK of his speed and cannot cast; what he took lands when USE_STEPS are up.
 * A spell is aimed by facing: the way he faces when cast is pressed is the way it goes, and he cannot turn until
 * it has gone off. During a cast he walks through `steer` at CAST_WALK of his speed.
 */
export function stepMage(world: World, intent: Intent, events: GameEvent[]): void {
  const m = world.mage;
  m.t++;
  if (m.invuln > 0) m.invuln--;
  if (m.dodgeCd > 0) m.dodgeCd--;
  // a mage with no HP left does nothing and goes nowhere
  if (m.hp <= 0) { m.vx = m.vy = 0; m.castQueued = false; m.using = null; return; }
  if (m.state !== 'use') m.using = null;
  if (m.state === 'use') {
    // eating or drinking: a dodge cuts it short, cast waits, and he can only amble until he has finished
    if (tryDodge(world, intent, events)) return;
    if (m.t >= USE_STEPS) {
      finishUse(world, events);
      m.state = 'idle'; m.t = 0;
      return;
    }
    steer(world, intent, WALK_SPEED * USE_WALK);
    return;
  }
  if (m.state === 'cast') {
    if (tryDodge(world, intent, events)) return;
    if (m.t >= m.castSteps) {
      events.push({ type: 'cast-end', actor: m.id, spell: m.casting! });
      m.state = 'idle'; m.t = 0; m.casting = null;
      return;
    }
    // casting slows him to a shuffle (the design's cast-time risk); he keeps facing the way he aimed
    steer(world, intent, WALK_SPEED * CAST_WALK, false);
    return;
  }
  // the action key casts only with the staff in hand; with anything else it is hotbar.ts's to answer
  const staff = holdingStaff(world);
  let cast = intent.cast && staff;
  if (m.state === 'dodge') {
    if (m.t < DODGE_STEPS) {
      // a cast pressed mid-dodge is not lost: it waits for the dodge to end
      if (intent.cast && staff) m.castQueued = true;
      dodgeStep(world);
      return;
    }
    // the dodge is over: he comes out of it at a walk, and this step steers (or casts) as usual
    m.state = 'idle'; m.t = 0;
    cast ||= m.castQueued && staff;
    m.castQueued = false;
  } else if (tryDodge(world, intent, events)) return;
  if (cast) {
    const row = beginCast(world, events);
    if (row) {
      m.state = 'cast'; m.t = 0; m.casting = row.id; m.castSteps = row.castSteps;
      // whatever speed he had drops to the shuffle at once, so a cast never carries him further than it should
      const most = WALK_SPEED * CAST_WALK / STEP_HZ, v = Math.hypot(m.vx, m.vy);
      if (v > most) { m.vx *= most / v; m.vy *= most / v; }
      events.push({ type: 'cast-start', actor: m.id, spell: row.id, x: m.x, y: m.y, steps: row.castSteps });
      return;
    }
  }
  setState(m, intent.x || intent.y ? 'walk' : 'idle');
  steer(world, intent, WALK_SPEED);
}

/** One step of a dodge: his facing is locked and the dodge's own speed curve replaces his velocity. */
function dodgeStep(world: World): void {
  const m = world.mage, v = vecOf(m.dir), speed = dodgeSpeed(m.t);
  m.vx = v.x * speed; m.vy = v.y * speed;
  moveMage(world);
}
