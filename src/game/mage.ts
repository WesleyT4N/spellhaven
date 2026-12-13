// The player's mage: an actor with a velocity, mana, a cast and a dodge roll. Pure rules, stepped with one Intent per step; drawing lives
// in src/scenes/play.ts.
import { dirOf, newActor, setState, vecOf, type Actor } from './actors';
import { moveActor } from './area';
import { areaOf } from './areas';
import { STEP_HZ } from './clock';
import { spellRow } from './data/spells';
import type { GameEvent } from './events';
import type { Intent } from './intent';
import { actorsHere, areaHere, type World } from './world';

export interface Mage extends Actor {
  kind: 'mage';
  state: 'idle' | 'walk' | 'cast' | 'roll';
  /** How fast he is moving, in map pixels per step. Walking eases it toward the held direction; a roll sets it. */
  vx: number; vy: number;
  /** Steps until he can roll again (0 when ready). */
  rollCd: number;
  /** The id of the area he is in. */
  area: string;
  mana: number; maxMana: number;
  /** The spell being cast and how many steps its cast takes; null when not casting. */
  casting: string | null;
  castSteps: number;
}

/** Top walking speed in map pixels per second. Placeholder until movement is tuned. */
export const WALK_SPEED = 96;
/** Steps to reach top speed from a standstill, and to slide to a stop once the direction is released. */
export const ACCEL_STEPS = 6, STOP_STEPS = 7;
/**
 * The dodge roll: ROLL_STEPS long, starting at ROLL_SPEED (px/s) and easing down to WALK_SPEED, in one locked
 * direction. He cannot be hurt for its first ROLL_INVULN steps, and cannot roll again until ROLL_REST steps
 * after it ends. All four are placeholders picked for feel.
 */
export const ROLL_STEPS = 18, ROLL_SPEED = 300, ROLL_INVULN = 12, ROLL_REST = 30;
/** The furthest he can move along one axis in one step (the first step of a roll). */
export const MAX_STEP_DIST = ROLL_SPEED / STEP_HZ;
/** A move longer than this is made in pieces, so a fast mage stops flush against a wall and never skips past one. */
const MOVE_PIECE = 2;

/** Placeholder maximums. Nothing spends mana or hurts the mage yet. */
export const MAGE_HP = 100, MAGE_MANA = 100;

export function newMage(area: string): Mage {
  const { x, y } = areaOf(area).start;
  return { ...newActor({ id: 'mage', kind: 'mage', team: 'town', x, y, maxHp: MAGE_HP }), kind: 'mage', state: 'idle',
    area, vx: 0, vy: 0, rollCd: 0, mana: MAGE_MANA, maxMana: MAGE_MANA, casting: null, castSteps: 0 };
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

/** The speed of a roll (map pixels per step) on its step `t`, counted from 0: fast out, easing down to a walk on its last step. */
export const rollSpeed = (t: number): number => (ROLL_SPEED + (WALK_SPEED - ROLL_SPEED) * t / (ROLL_STEPS - 1)) / STEP_HZ;

/**
 * Advance the mage one step. Emits 'cast-start' when a cast begins and 'cast-end' when it finishes (the spell
 * goes off as it finishes: spells.ts reads that event later in the same step), and 'roll-start' when he rolls.
 */
export function stepMage(world: World, intent: Intent, events: GameEvent[]): void {
  const m = world.mage;
  m.t++;
  if (m.invuln > 0) m.invuln--;
  if (m.rollCd > 0) m.rollCd--;
  // a mage with no HP left does nothing and goes nowhere
  if (m.hp <= 0) { m.vx = m.vy = 0; return; }
  if (m.state === 'cast') {
    // casting roots the mage until the cast ends (the design's cast-time risk)
    m.vx = m.vy = 0;
    if (m.t < m.castSteps) return;
    events.push({ type: 'cast-end', actor: m.id, spell: m.casting! });
    m.state = 'idle'; m.t = 0; m.casting = null;
    return;
  }
  if (m.state === 'roll') {
    if (m.t < ROLL_STEPS) { roll(world); return; }
    // the roll is over: he comes out of it at a walk, and this step steers as usual
    m.state = 'idle'; m.t = 0;
  } else if (intent.roll && m.rollCd === 0) {
    // roll the way the stick points, or the way he faces when nothing is held
    m.dir = dirOf(intent.x, intent.y) ?? m.dir;
    m.state = 'roll'; m.t = 0; m.rollCd = ROLL_STEPS + ROLL_REST; m.invuln = Math.max(m.invuln, ROLL_INVULN);
    events.push({ type: 'roll-start', actor: m.id, x: m.x, y: m.y, dir: m.dir });
    roll(world);
    return;
  }
  if (intent.cast) {
    const row = spellRow(world.spells.selected);
    m.state = 'cast'; m.t = 0; m.casting = row.id; m.castSteps = row.castSteps;
    m.vx = m.vy = 0;
    events.push({ type: 'cast-start', actor: m.id, spell: row.id, x: m.x, y: m.y, steps: row.castSteps });
    return;
  }
  setState(m, intent.x || intent.y ? 'walk' : 'idle');
  steer(world, intent, WALK_SPEED);
}

/** One step of a roll: his facing is locked and the roll's own speed curve replaces his velocity. */
function roll(world: World): void {
  const m = world.mage, v = vecOf(m.dir), speed = rollSpeed(m.t);
  m.vx = v.x * speed; m.vy = v.y * speed;
  moveMage(world);
}
