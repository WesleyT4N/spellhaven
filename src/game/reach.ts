// What the interact key reaches: the nearest actor, usable prop or garden plot in front of the mage, or, with nothing
// in front, the nearest one right beside or behind him. Read by the step (an interact event, which turns him toward
// what it reached), by the furniture (the piece he would lift) and by the use hint. `nearUse` is the wider check the
// menus use: they stay open while he stands by their prop.
import { alive, vecOf } from './actors';
import type { Target } from './effects';
import { PLOT_USE, plotCentre, plotsIn } from './garden';
import { terrainAtPx, type Prop } from './area';
import { areaHere, areaIn, stateHere } from './here';
import type { World } from './world';

/**
 * How far in front of the mage the interact key reaches, and how close to that point something must be: a wide
 * circle a little ahead of him, so a thing beside him is in reach too (a touch stick's facing is rough).
 */
export const REACH = 16, REACH_RADIUS = 26;
/**
 * With nothing in that circle, how close to the mage himself something must be to be reached whichever way he
 * faces: about a tile, so a herb beside or behind him can be picked without turning to it first.
 */
export const REACH_AROUND = 30;

/** What the interact key reached, where (the point it was measured to), and whether it was in front of him. */
export interface Reached { target: Target; use: string; at: { x: number; y: number }; front: boolean }

/** What the interact key would reach now: the nearest actor, usable prop or garden plot in front of the mage, else beside or behind him, or null. */
export function reachTarget(world: World): { target: Target; use: string } | null {
  const r = reachOf(world);
  return r && { target: r.target, use: r.use };
}

/**
 * reachTarget with where the thing is. Each thing is scored by its distance to the point in front of him; a thing
 * outside that circle but within REACH_AROUND of him scores after everything inside it, nearest to him first, so
 * whatever he faces always wins and the reach around him only fills in when nothing is there.
 */
export function reachOf(world: World): Reached | null {
  const m = world.mage;
  if (m.state === 'cast') return null;
  const v = vecOf(m.dir);
  const px = m.x + v.x * REACH, py = m.y + v.y * REACH;
  const found: { reached: Reached; score: number }[] = [];
  /** Offer a thing whose nearest point to (x, y) is found by `gap`; `at` is where it stands. */
  const offer = (target: Target, use: string, at: { x: number; y: number }, gap: (x: number, y: number) => number): void => {
    const front = gap(px, py), self = gap(m.x, m.y);
    const score = front < REACH_RADIUS ? front : self < REACH_AROUND ? REACH_RADIUS + self : Infinity;
    if (score < Infinity) found.push({ reached: { target, use, at: { x: at.x, y: at.y }, front: front < REACH_RADIUS }, score });
  };
  for (const a of stateHere(world).actors) {
    // distance to their feet (as to a prop's blocked ground below), so the one he stands at wins over what is behind them
    if (!alive(a)) continue;
    offer({ kind: 'actor', id: a.id }, a.kind, a, (x, y) =>
      Math.hypot(Math.max(Math.abs(a.x - x) - a.feet.halfW, 0), Math.max(Math.abs(a.y - y) - a.feet.halfD, 0)));
  }
  const area = areaHere(world);
  for (const p of area.props) {
    if (!p.use) continue;
    // a gathering spot the tide has covered (tide.ts) is out of reach until the sea goes out again
    if (p.plant && terrainAtPx(area, p.x, p.y) === 'water') continue;
    // distance to the ground the prop blocks (or to its base point if it blocks none)
    const s = p.solid ?? { halfW: 0, up: 0, down: 0 };
    offer({ kind: 'prop', id: p.id }, p.use, p, (x, y) =>
      Math.hypot(Math.max(p.x - s.halfW - x, 0, x - (p.x + s.halfW)), Math.max(p.y - s.up - y, 0, y - (p.y + s.down))));
  }
  // a garden plot is ground, not a prop: it is reached by its middle
  for (const plot of plotsIn(world, m.area)) {
    const c = plotCentre(plot);
    offer({ kind: 'tile', tx: plot.tx, ty: plot.ty }, PLOT_USE, c, (x, y) => Math.hypot(c.x - x, c.y - y));
  }
  // the lowest score; on a tie the one offered first (actors, then props, then plots), as before
  let best: { reached: Reached; score: number } | undefined;
  for (const f of found) if (!best || f.score < best.score) best = f;
  return best?.reached ?? null;
}

/** The prop with this `use` within the mage's reach, whichever way he faces, or null. Menus stay open while he stands there. */
export function nearUse(world: World, use: string): Prop | null {
  const m = world.mage;
  for (const p of areaIn(world, m.area).props) {
    if (p.use !== use) continue;
    const s = p.solid ?? { halfW: 0, up: 0, down: 0 };
    const dx = Math.max(p.x - s.halfW - m.x, 0, m.x - (p.x + s.halfW)), dy = Math.max(p.y - s.up - m.y, 0, m.y - (p.y + s.down));
    if (Math.hypot(dx, dy) <= REACH + REACH_RADIUS) return p;
  }
  return null;
}
