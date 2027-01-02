// How the week bot (bot.ts) gets about: it takes one step of the World at a time and counts what comes of it, finds its way
// round props and people on a grid, and walks from area to area through the exits. Pure: it runs in Node.
import { alive, vecOf, type Actor, type Dir } from '../game/actors';
import { canStand, exitAt, feetMeet, PERSONAL_SPACE, spaceBetween, type Area } from '../game/area';
import { AREAS, areaOf } from '../game/areas';
import type { GameEvent } from '../game/events';
import { liveSteps } from '../game/hitFeel';
import { IDLE, type Intent } from '../game/intent';
import { stepWorld, type World } from '../game/world';
import { areaIn, stateIn } from '../game/here';
import { must } from '../must';

/** The cells of the grid it finds its way on, in map pixels. */
export const CELL = 8;
export type Point = { x: number; y: number };
export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** What the bot counts while it plays. */
export interface Tally {
  steps: number; casts: number; fizzles: number; manaSpent: number; hurt: number; hits: number; downs: number;
  kills: number; eaten: Record<string, number>; stuck: number;
}

/** The day is over, or the bot was told to stop: thrown out of whatever it was doing. */
export class DayOver extends Error {}

export class Walker {
  readonly log: string[] = [];
  readonly tally: Tally = { steps: 0, casts: 0, fizzles: 0, manaSpent: 0, hurt: 0, hits: 0, downs: 0, kills: 0, eaten: {}, stuck: 0 };
  /** Every event of the last step. */
  last: GameEvent[] = [];
  /** Called with each step's events, for whoever is keeping the books. */
  onEvents: (events: GameEvent[]) => void = () => undefined;
  /** Called with every intent just before the World takes it, for whoever is recording the game (recording.ts). */
  onIntent: (intent: Intent) => void = () => undefined;
  /** While set, primitives stop (by throwing DayOver) once the calendar leaves this day. */
  private day = 0;
  private grids = new WeakMap<Area, Uint8Array>();

  constructor(readonly world: World) {}

  get mage(): World['mage'] { return this.world.mage; }
  note(text: string): void { this.log.push(`day ${this.world.time.day} ${clock(this.world.time.minutes)}  ${text}`); }

  /** Play one day's plan. It ends when the plan returns or the day changes under it. */
  playDay(plan: () => void): void {
    this.day = this.world.time.day;
    try { plan(); } catch (e) { if (!(e instanceof DayOver)) throw e; }
    this.day = 0;
  }

  // --- one step -------------------------------------------------------------------------------------------

  private advance(intent: Intent): GameEvent[] { this.onIntent(intent); return stepWorld(this.world, intent); }

  step(intent: Partial<Intent> = {}): GameEvent[] {
    const m = this.mage, mana = m.mana, live = liveSteps(this.world);
    const events = this.advance({ ...IDLE, ...intent });
    // a hit pause holds the world for a few steps and keeps what was pressed meanwhile: one step of the bot's is
    // one step the world really took, so what it pressed has been answered by the time this returns
    for (let n = 0; n < 40 && liveSteps(this.world) === live; n++) events.push(...this.advance({ ...IDLE, x: intent.x ?? 0, y: intent.y ?? 0 }));
    const t = this.tally;
    t.steps++;
    for (const e of events) {
      if (e.type === 'cast-start') { t.casts++; t.manaSpent += Math.max(0, mana - m.mana); }
      else if (e.type === 'spell-fizzled') t.fizzles++;
      else if (e.type === 'actor-hurt' && e.actor === m.id) { t.hurt += e.amount; t.hits++; }
      else if (e.type === 'mage-down') t.downs++;
      else if (e.type === 'actor-died' && e.kind === 'monster' && e.source === m.id) t.kills++;
      else if (e.type === 'item-used') t.eaten[e.item] = (t.eaten[e.item] ?? 0) + 1;
    }
    this.last = events;
    this.onEvents(events);
    if (this.day && this.world.time.day !== this.day) throw new DayOver();
    return events;
  }

  wait(steps: number, until: () => boolean = () => false): boolean {
    for (let i = 0; i < steps; i++) { if (until()) return true; this.step(); }
    return until();
  }

  /** Wait for the clock (minutes of the day, 24-hour and past midnight as 24:00 on). */
  waitUntil(minutes: number): void { while (this.world.time.minutes < minutes) this.step(); }

  // --- finding the way ------------------------------------------------------------------------------------

  /** Where the mage's feet can stand in an area, props only, one byte for each 8 pixel cell. */
  private grid(area: Area): Uint8Array {
    let g = this.grids.get(area);
    if (!g) {
      const cols = area.cols * 4 + 1, rows = area.rows * 4 + 1;
      g = new Uint8Array(cols * rows);
      for (let cy = 0; cy < rows; cy++) for (let cx = 0; cx < cols; cx++) {
        // (a strip that leads to another area is no way through this one)
        g[cy * cols + cx] = canStand(area, cx * CELL, cy * CELL, this.mage.feet) && !exitAt(area, cx * CELL, cy * CELL) ? 1 : 0;
      }
      this.grids.set(area, g);
    }
    return g;
  }

  /**
   * The shortest way from the mage to the nearest cell `goal` accepts, as points, or null if there is none.
   * `around` are actors to walk round (everyone standing in the area by default).
   */
  path(goal: (p: Point) => boolean, around?: Actor[]): Point[] | null {
    const area = areaIn(this.world, this.mage.area), base = this.grid(area), m = this.mage;
    const cols = area.cols * 4 + 1, rows = area.rows * 4 + 1;
    // (his own shield over the inn is no wall to him)
    const others = (around ?? stateIn(this.world, m.area).actors).filter(a => alive(a) && !a.feet.round);
    const wider = { halfW: m.feet.halfW + 1, halfD: m.feet.halfD + 1 };
    // the cells with room for him and nobody standing in them: the props' grid, with the cells round each actor taken out
    const open = Uint8Array.from(base);
    for (const o of others) {
      const space = spaceBetween(m, o), rx = wider.halfW + o.feet.halfW + PERSONAL_SPACE.halfW, ry = wider.halfD + o.feet.halfD + PERSONAL_SPACE.halfD;
      const x1 = Math.min(cols - 1, Math.ceil((o.x + rx) / CELL)), y1 = Math.min(rows - 1, Math.ceil((o.y + ry) / CELL));
      for (let cy = Math.max(0, Math.floor((o.y - ry) / CELL)); cy <= y1; cy++) for (let cx = Math.max(0, Math.floor((o.x - rx) / CELL)); cx <= x1; cx++) {
        if (feetMeet(cx * CELL, cy * CELL, wider, o, space)) open[cy * cols + cx] = 0;
      }
    }
    const free = (cx: number, cy: number): boolean => cx >= 0 && cy >= 0 && cx < cols && cy < rows && open[cy * cols + cx] === 1;
    // start from the free cell nearest his feet (he is rarely dead on one) that he can walk straight to: the nearest of all may be round a corner
    let sx = Math.round(m.x / CELL), sy = Math.round(m.y / CELL);
    if (!free(sx, sy)) {
      const near: Array<{ cx: number; cy: number; d: number }> = [];
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        if (free(sx + dx, sy + dy)) near.push({ cx: sx + dx, cy: sy + dy, d: Math.hypot((sx + dx) * CELL - m.x, (sy + dy) * CELL - m.y) });
      }
      near.sort((a, b) => a.d - b.d);
      const pick = near.find(c => this.straightTo(area, { x: c.cx * CELL, y: c.cy * CELL }, others)) ?? near[0];
      if (pick) { sx = pick.cx; sy = pick.cy; }
    }
    const from = new Int32Array(cols * rows).fill(-1);
    const start = sy * cols + sx;
    from[start] = start;
    let edge = [start];
    const done = (i: number): Point[] => {
      const out: Point[] = [];
      for (let at = i; at !== start; at = from[at] ?? start) out.push({ x: (at % cols) * CELL, y: Math.floor(at / cols) * CELL });
      out.push({ x: sx * CELL, y: sy * CELL });
      return out.reverse();
    };
    if (goal({ x: sx * CELL, y: sy * CELL })) return [{ x: sx * CELL, y: sy * CELL }];
    while (edge.length) {
      const next: number[] = [];
      for (const i of edge) {
        const cx = i % cols, cy = Math.floor(i / cols);
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy, n = ny * cols + nx;
          if ((from[n] ?? 0) >= 0 || !free(nx, ny)) continue;
          if (dx && dy && (!free(cx + dx, cy) || !free(cx, cy + dy))) continue; // no cutting corners
          from[n] = i;
          if (goal({ x: nx * CELL, y: ny * CELL })) return done(n);
          next.push(n);
        }
      }
      edge = next;
    }
    return null;
  }

  /** Would walking at a point as `toward` pushes him bring the mage there, sliding along what is in the way as he does? */
  private straightTo(area: Area, p: Point, others: Actor[]): boolean {
    const m = this.mage;
    let { x, y } = m;
    for (let n = 0; n < 60; n++) {
      const dx = Math.abs(p.x - x) >= 1 ? Math.sign(p.x - x) : 0, dy = Math.abs(p.y - y) >= 1 ? Math.sign(p.y - y) : 0;
      if (!dx && !dy) return true;
      const goX = dx !== 0 && canStand(area, x + dx, y, m.feet, others, m);
      if (goX) x += dx;
      const goY = dy !== 0 && canStand(area, x, y + dy, m.feet, others, m);
      if (goY) y += dy;
      if (!goX && !goY) return false;
    }
    return false;
  }

  /** The eight-way push that takes the mage toward a point. */
  protected toward(p: Point, slack = 0.8): { x: number; y: number } {
    const dx = p.x - this.mage.x, dy = p.y - this.mage.y;
    // less than a step off counts as there, but not much less: a pixel off a cell is enough to catch on a post beside it
    return { x: Math.abs(dx) > slack ? Math.sign(dx) : 0, y: Math.abs(dy) > slack ? Math.sign(dy) : 0 };
  }

  /**
   * Walk until `goal` accepts where he stands, in the area he is in. Plans again when something is in the way or
   * the goal moves (pass `moving`). False if there is no way or it took too long.
   */
  walk(goal: (p: Point) => boolean, opts: { moving?: boolean; maxSteps?: number; press?: Partial<Intent> } = {}): boolean {
    const m = this.mage, area = m.area, limit = opts.maxSteps ?? 3600;
    let path = this.path(goal), i = 0, since = 0, still = 0, tries = 0;
    for (let n = 0; n < limit; n++) {
      if (m.area !== area) return false;
      if (!path) { if (++tries > 4) return false; this.jiggle(); path = this.path(goal); i = 0; continue; }
      for (let p = path[i]; i < path.length - 1 && p && dist(m, p) < 6; p = path[i]) i++;
      const at = path[i];
      if (i >= path.length - 1 || !at) {
        // the last cell is one the goal accepts: step onto it, since he stops a little off wherever he walks to
        if (goal(m) && Math.hypot(m.vx, m.vy) < 0.3) return true;
        const end = must(path[path.length - 1], 'the end of the path');
        if (dist(m, end) <= 2.5 || this.settle(end, 1.6)) return true;
        if (++tries > 4) return false;
        path = this.path(goal); i = 0; continue;
      }
      const x = m.x, y = m.y;
      // held up for a moment: he may be a hair off the cell and caught on a post beside it, so line up exactly
      this.step({ ...this.toward(at, still > 6 ? 0.01 : 0.8), ...opts.press });
      still = Math.hypot(m.x - x, m.y - y) < 0.2 ? still + 1 : 0;
      if (still > 24 || (opts.moving && ++since > 40)) {
        if (still > 24) { this.tally.stuck++; if (++tries > 6) return false; this.jiggle(); }
        path = this.path(goal); i = 0; since = 0; still = 0;
      }
    }
    return false;
  }

  /** A few steps in some free direction, to get off whatever he is caught on. */
  protected jiggle(): void {
    const ways: Dir[] = ['north', 'east', 'south', 'west', 'north-east', 'south-west', 'north-west', 'south-east'];
    const v = vecOf(must(ways[(this.tally.steps + this.tally.stuck) % ways.length], 'a way to jiggle'));
    for (let i = 0; i < 14; i++) this.step({ x: Math.sign(Math.round(v.x)), y: Math.sign(Math.round(v.y)) });
  }

  /** The first exit of the way from the mage's area to another, or null. */
  private exitToward(to: string): Area['exits'][number] | null {
    const from = this.mage.area, seen = new Set([from]);
    let edge = areaOf(from).exits.map(e => ({ first: e, to: e.to }));
    while (edge.length) {
      const next: typeof edge = [];
      for (const s of edge) {
        const there = AREAS[s.to];
        if (seen.has(s.to) || !there) continue;
        if (s.to === to) return s.first;
        seen.add(s.to);
        for (const e of there.exits) next.push({ first: s.first, to: e.to });
      }
      edge = next;
    }
    return null;
  }

  /** Walk to another area through the exits. False if he could not get there. */
  travel(to: string): boolean {
    for (let hops = 0; hops < 6 && this.mage.area !== to; hops++) {
      const exit = this.exitToward(to), here = this.mage.area;
      if (!exit) return false;
      const mid = { x: (exit.x0 + exit.x1) / 2, y: (exit.y0 + exit.y1) / 2 };
      const gap = (p: Point): number => Math.hypot(Math.max(exit.x0 - p.x, 0, p.x - exit.x1), Math.max(exit.y0 - p.y, 0, p.y - exit.y1));
      this.walk(p => gap(p) <= 10, { maxSteps: 5000 });
      // the last few pixels: lean into the strip until the other side appears
      for (let i = 0; i < 90 && this.mage.area === here; i++) this.step(this.toward(mid));
      if (this.mage.area === here) return false;
    }
    return this.mage.area === to;
  }

  /** Go and stand within `within` pixels of a point in an area. */
  goTo(area: string, at: Point, within = 12): boolean {
    if (!this.travel(area)) return false;
    return this.walk(p => dist(p, at) <= within);
  }

  /** Shuffle onto a point to within `tol` pixels: short taps, since he coasts a little after each. */
  settle(at: Point, tol = 2, axis: 'x' | 'y' | 'both' = 'both'): boolean {
    const m = this.mage;
    for (let i = 0; i < 240; i++) {
      const dx = axis === 'y' ? 0 : at.x - m.x, dy = axis === 'x' ? 0 : at.y - m.y;
      const slow = Math.abs(m.vx) < 0.12 && Math.abs(m.vy) < 0.12;
      if (Math.abs(dx) <= tol && Math.abs(dy) <= tol) { if (slow) return true; this.step(); continue; }
      const far = Math.hypot(dx, dy) > 10;
      this.step(far || slow ? { x: Math.abs(dx) > tol ? Math.sign(dx) : 0, y: Math.abs(dy) > tol ? Math.sign(dy) : 0 } : {});
    }
    return false;
  }
}

/** "9:05" on a 24-hour clock; past midnight reads 24:10. */
export function clock(minutes: number): string { return `${Math.floor(minutes / 60)}:${String(Math.floor(minutes % 60)).padStart(2, '0')}`; }
