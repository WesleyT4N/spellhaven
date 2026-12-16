// The mage's walking and dodge step: the TypeScript twin of crate/src/mage.rs (itself a port of src/game/mage.ts).
import { canStand, WALKER_HALF_D, WALKER_HALF_W, type Town } from './town';

export const STEP_HZ = 60, WALK_SPEED = 96, ACCEL_STEPS = 6, STOP_STEPS = 7, DODGE_STEPS = 14, DODGE_SPEED = 400, DODGE_REST = 24;
const MOVE_PIECE = 2;
export const DIRS = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'] as const;

export type State = 'idle' | 'walk' | 'dodge';
export interface Intent { x: number; y: number; dodge: boolean }
export interface Mage { x: number; y: number; vx: number; vy: number; dir: number; state: State; t: number; dodgeCd: number }

export const newMage = (x: number, y: number): Mage => ({ x, y, vx: 0, vy: 0, dir: 0, state: 'idle', t: 0, dodgeCd: 0 });

const DIR_OF: Record<string, number> = { '0,1': 0, '1,1': 1, '1,0': 2, '1,-1': 3, '0,-1': 4, '-1,-1': 5, '-1,0': 6, '-1,1': 7 };
export function dirOf(x: number, y: number): number | null { return x || y ? DIR_OF[`${Math.sign(x)},${Math.sign(y)}`] : null; }
const D = [[0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1], [-1, 0], [-1, 1]];
export function vecOf(dir: number): [number, number] { const [x, y] = D[dir], l = Math.hypot(x, y); return [x / l, y / l]; }

function setState(m: Mage, s: State): void { if (m.state !== s) { m.state = s; m.t = 0; } }

function moveActor(t: Town, m: Mage, dx: number, dy: number): void {
  if (dx && canStand(t, m.x + dx, m.y, WALKER_HALF_W, WALKER_HALF_D)) m.x += dx;
  if (dy && canStand(t, m.x, m.y + dy, WALKER_HALF_W, WALKER_HALF_D)) m.y += dy;
}

function moveMage(t: Town, m: Mage): void {
  if (!m.vx && !m.vy) return;
  const n = Math.ceil(Math.max(Math.abs(m.vx), Math.abs(m.vy)) / MOVE_PIECE);
  let hitX = false, hitY = false;
  for (let i = 0; i < n; i++) {
    const x = m.x, y = m.y;
    moveActor(t, m, hitX ? 0 : m.vx / n, hitY ? 0 : m.vy / n);
    if (m.vx && m.x === x) hitX = true;
    if (m.vy && m.y === y) hitY = true;
  }
  if (hitX) m.vx = 0;
  if (hitY) m.vy = 0;
}

function steer(t: Town, m: Mage, i: Intent, top: number): void {
  const dir = dirOf(i.x, i.y);
  let tx = 0, ty = 0;
  if (dir !== null) { m.dir = dir; const [vx, vy] = vecOf(dir); tx = vx * top / STEP_HZ; ty = vy * top / STEP_HZ; }
  const most = WALK_SPEED / STEP_HZ / (dir !== null ? ACCEL_STEPS : STOP_STEPS);
  const dx = tx - m.vx, dy = ty - m.vy, gap = Math.hypot(dx, dy);
  if (gap <= most) { m.vx = tx; m.vy = ty; } else { m.vx += dx / gap * most; m.vy += dy / gap * most; }
  moveMage(t, m);
}

export const dodgeSpeed = (s: number): number => (DODGE_SPEED + (WALK_SPEED - DODGE_SPEED) * s / (DODGE_STEPS - 1)) / STEP_HZ;
function dodgeStep(t: Town, m: Mage): void { const [vx, vy] = vecOf(m.dir), s = dodgeSpeed(m.t); m.vx = vx * s; m.vy = vy * s; moveMage(t, m); }

function tryDodge(t: Town, m: Mage, i: Intent): boolean {
  if (!i.dodge || m.dodgeCd > 0) return false;
  const d = dirOf(i.x, i.y);
  if (d !== null) m.dir = d;
  m.state = 'dodge'; m.t = 0; m.dodgeCd = DODGE_STEPS + DODGE_REST;
  dodgeStep(t, m);
  return true;
}

/** One step of the mage. Returns true when a dodge started. */
export function stepMage(t: Town, m: Mage, i: Intent): boolean {
  m.t++;
  if (m.dodgeCd > 0) m.dodgeCd--;
  if (m.state === 'dodge') {
    if (m.t < DODGE_STEPS) { dodgeStep(t, m); return false; }
    m.state = 'idle'; m.t = 0;
  } else if (tryDodge(t, m, i)) return true;
  setState(m, i.x || i.y ? 'walk' : 'idle');
  steer(t, m, i, WALK_SPEED);
  return false;
}
