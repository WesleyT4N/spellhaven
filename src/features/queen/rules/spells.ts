// The queen's four spells once they have left her: five fireballs in a fan, a wave across the hall with one gap in it, spikes that
// come up where the mage stood, and whirlwinds that come after him. Each can be dodged: by walking out of its way, by the
// dodge (nothing of hers touches him while it carries him), and the fireballs by standing behind a pillar or a wall of his
// own. None leaves a state on him. They live in the World (`world.duel.spells`) until they land or run out.
import { alive, type Actor } from '../../../game/actors';
import { actorAt, blocksShot } from '../../../game/area';
import { STEP_HZ } from '../../../game/clock';
import { landEffect, type Effect } from '../../../game/effects';
import type { GameEvent } from '../../../game/events';
import { actorsHere, areaHere } from '../../../game/here';
import { rand } from '../../../game/rng';
import type { World } from '../../../game/world';
import { ROOM } from './hall';
import { FIRE, SPIKES, WAVE, WINDS, type Element } from './tables';

/** One thing of hers on its way. `n` tells it from the others for as long as it lasts. */
export type Peril =
  | { kind: 'ball'; n: number; x: number; y: number; vx: number; vy: number; left: number }
  /** The wave is a line right across the hall at `x`, going `dir` (1 is east), with a gap round `gap` (a y). */
  | { kind: 'wave'; n: number; x: number; dir: 1 | -1; gap: number; hit: boolean }
  /** What lays the marks one after another, and each mark. */
  | { kind: 'marks'; n: number; left: number; t: number }
  | { kind: 'mark'; n: number; x: number; y: number; t: number }
  | { kind: 'whirl'; n: number; x: number; y: number; vx: number; vy: number; t: number };

/** Her spells do to him only what their numbers say: they react with nothing. */
const land = (world: World, events: GameEvent[], her: Actor, fx: Effect, at: { x: number; y: number }, target: Actor = world.mage): void =>
  landEffect(world, events, { ...fx, react: false }, { id: her.id, team: her.team }, { kind: 'actor', id: target.id }, at.x, at.y);

/** Can anything of hers touch him now? Not while a dodge carries him, or once he is down. */
const open = (m: Actor): boolean => alive(m) && m.invuln <= 0;

/** A spell of this element leaves her, at the mage. */
export function cast(world: World, her: Actor, element: Element): void {
  const d = world.duel, m = world.mage;
  const dx = m.x - her.x, dy = m.y - her.y, turn = Math.atan2(dy, dx);
  switch (element) {
    case 'fire':
      for (let i = 0; i < FIRE.balls; i++) {
        const a = turn + (i - (FIRE.balls - 1) / 2) * FIRE.fan;
        d.spells.push({ kind: 'ball', n: d.made++, x: her.x, y: her.y, vx: Math.cos(a) * FIRE.speed / STEP_HZ, vy: Math.sin(a) * FIRE.speed / STEP_HZ, left: FIRE.range });
      }
      break;
    case 'water': {
      // from the side he is farther from, so he has the time to find the gap, which is always a few steps away from him
      const dir = m.x > (ROOM.x0 + ROOM.x1) / 2 ? 1 : -1, off = 50 + rand(world.rng) * 60;
      const up = m.y - off, down = m.y + off, room = WAVE.gap + 8;
      const gap = up < ROOM.y0 + room ? down : down > ROOM.y1 - room ? up : rand(world.rng) < 0.5 ? up : down;
      d.spells.push({ kind: 'wave', n: d.made++, x: dir > 0 ? ROOM.x0 : ROOM.x1, dir, gap: Math.round(gap), hit: false });
      break;
    }
    case 'earth': d.spells.push({ kind: 'marks', n: d.made++, left: SPIKES.marks, t: 0 }); break;
    case 'wind':
      for (let i = 0; i < WINDS.count; i++) {
        const a = turn + (i - (WINDS.count - 1) / 2) * 1.3, v = WINDS.speed / STEP_HZ;
        d.spells.push({ kind: 'whirl', n: d.made++, x: her.x + Math.cos(a) * WINDS.out, y: her.y + Math.sin(a) * WINDS.out, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0 });
      }
      break;
  }
}

/** One step of everything of hers on its way. */
export function stepPerils(world: World, events: GameEvent[], her: Actor): void {
  const d = world.duel, m = world.mage, left: Peril[] = [];
  // marks laid this step join the list as it is walked
  const all = [...d.spells];
  for (const p of all) {
    switch (p.kind) {
      case 'ball': {
        p.x += p.vx; p.y += p.vy; p.left -= Math.hypot(p.vx, p.vy);
        const hit = actorAt(actorsHere(world).filter(o => o.team !== her.team && (o !== m || open(m))), p.x, p.y, FIRE.pad);
        if (hit) land(world, events, her, { tag: 'fire', damage: FIRE.damage }, p, hit);
        if (hit || p.left <= 0 || blocksShot(areaHere(world), p.x, p.y)) events.push({ type: 'queen-ball-burst', x: p.x, y: p.y });
        else left.push(p);
        break;
      }
      case 'wave':
        p.x += p.dir * WAVE.speed / STEP_HZ;
        if (!p.hit && open(m) && Math.abs(m.x - p.x) < WAVE.half + m.feet.halfW && Math.abs(m.y - p.gap) > WAVE.gap) {
          p.hit = true;
          land(world, events, her, { tag: 'water', damage: WAVE.damage, push: WAVE.push }, m);
        }
        if (p.x > ROOM.x0 - 1 && p.x < ROOM.x1 + 1) left.push(p);
        break;
      case 'marks':
        if (p.t++ % SPIKES.apart === 0) { all.push({ kind: 'mark', n: d.made++, x: m.x, y: m.y, t: 0 }); p.left--; }
        if (p.left > 0) left.push(p);
        break;
      case 'mark':
        if (++p.t < SPIKES.fuse) { left.push(p); break; }
        events.push({ type: 'queen-spikes', x: p.x, y: p.y });
        if (open(m) && Math.hypot(m.x - p.x, m.y - p.y) <= SPIKES.radius) land(world, events, her, { tag: 'earth', damage: SPIKES.damage }, m);
        break;
      case 'whirl': {
        // it turns after him a little at a time, so a sharp turn shakes it off
        const v = WINDS.speed / STEP_HZ, dx = m.x - p.x, dy = m.y - p.y, far = Math.hypot(dx, dy) || 1;
        p.vx += (dx / far * v - p.vx) * WINDS.turn; p.vy += (dy / far * v - p.vy) * WINDS.turn;
        p.x += p.vx; p.y += p.vy; p.t++;
        const hit = open(m) && far <= WINDS.reach;
        if (hit) land(world, events, her, { tag: 'wind', damage: WINDS.damage, push: WINDS.push }, m);
        if (hit || p.t >= WINDS.steps) events.push({ type: 'queen-whirl-gone', x: p.x, y: p.y });
        else left.push(p);
        break;
      }
    }
  }
  d.spells = left;
}
