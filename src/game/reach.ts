// What the interact key reaches: the nearest actor, usable prop or garden plot a little in front of the mage. Read by
// the step (an interact event), by the furniture (the piece he would lift) and by the use hint.
import { alive, vecOf } from './actors';
import type { Target } from './effects';
import { PLOT_USE, plotCentre, plotsIn } from './garden';
import { areaHere, stateHere } from './here';
import type { World } from './world';

/**
 * How far in front of the mage the interact key reaches, and how close to that point something must be: a wide
 * circle a little ahead of him, so a thing beside him is in reach too (a touch stick's facing is rough).
 */
export const REACH = 16, REACH_RADIUS = 26;

/** What the interact key would reach now: the nearest actor, usable prop or garden plot in front of the mage, or null. */
export function reachTarget(world: World): { target: Target; use: string } | null {
  const m = world.mage;
  if (m.state === 'cast') return null;
  const v = vecOf(m.dir);
  const px = m.x + v.x * REACH, py = m.y + v.y * REACH;
  let best: { target: Target; use: string } | null = null, bestD = REACH_RADIUS;
  for (const a of stateHere(world).actors) {
    // distance to their feet (as to a prop's blocked ground below), so the one he stands at wins over what is behind them
    const d = Math.hypot(Math.max(Math.abs(a.x - px) - a.feet.halfW, 0), Math.max(Math.abs(a.y - py) - a.feet.halfD, 0));
    if (alive(a) && d < bestD) { bestD = d; best = { target: { kind: 'actor', id: a.id }, use: a.kind }; }
  }
  for (const p of areaHere(world).props) {
    if (!p.use) continue;
    // distance to the ground the prop blocks (or to its base point if it blocks none)
    const s = p.solid ?? { halfW: 0, up: 0, down: 0 };
    const dx = Math.max(p.x - s.halfW - px, 0, px - (p.x + s.halfW)), dy = Math.max(p.y - s.up - py, 0, py - (p.y + s.down));
    const d = Math.hypot(dx, dy);
    if (d < bestD) { bestD = d; best = { target: { kind: 'prop', id: p.id }, use: p.use }; }
  }
  // a garden plot is ground, not a prop: it is reached by its middle
  for (const plot of plotsIn(world, m.area)) {
    const c = plotCentre(plot), d = Math.hypot(c.x - px, c.y - py);
    if (d < bestD) { bestD = d; best = { target: { kind: 'tile', tx: plot.tx, ty: plot.ty }, use: PLOT_USE }; }
  }
  return best;
}
