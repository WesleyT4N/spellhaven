// What the way down shows from frame to frame (../rules/descent.ts): the spire's light on the seal and the air out of the old stair,
// the light of both, and a note over the lift while the seal waits to be opened. The World says how things stand; nothing here is saved.
import type { Area, Prop } from '../../../game/area';
import { areaHere } from '../../../game/here';
import type { World } from '../../../game/world';
import type { HdView } from '../../../scenes/hdView';
import type { ParticleFx } from '../../../scenes/particleFx';
import { markBob, noteMark, type Mark } from '../../../scenes/requestView';
import type { FeatureView } from '../../kinds';
import { wayShines } from '../rules/reading';

/** The seal and the stair of each area seen so far (`stands` gives the same Area for the same state): nearly every area has neither. */
const waysIn = new WeakMap<Area, readonly Prop[]>();
function waysHere(world: World): readonly Prop[] {
  const area = areaHere(world);
  let ways = waysIn.get(area);
  if (!ways) { ways = area.props.filter(p => p.id === 'old-way' || p.id === 'old-hatch'); waysIn.set(area, ways); }
  return ways;
}

export class DescentView implements FeatureView {
  clear(): void {}
  takeMemory(): null { return null; }
  onEvents(): void {}

  step(world: World, parts: ParticleFx): void {
    const ways = waysHere(world);
    if (!ways.length) return;
    const name = wayShines(world) ? 'way-light' : 'stair-breath';
    for (const p of ways) parts.hold(`way:${p.id}:${name}`, name, p.x, p.y);
  }

  /** A note over the lift while there is something under the mine to go and see. */
  marks(world: World): readonly Mark[] {
    const lift = world.mage.area === 'mountain' && wayShines(world) ? areaHere(world).props.find(q => q.id === 'mine-lift') : undefined;
    if (!lift) return [];
    const { x, y } = lift;
    return [noteMark(x, y, 76, markBob(world))];
  }

  lights(v: HdView, world: World): void {
    const k = 0.94 + 0.06 * Math.sin(world.step * 0.06);
    for (const p of waysHere(world)) {
      if (p.id === 'old-way' && wayShines(world)) { v.light(p.x, p.y + 6, 70, 190, 1.5 * k, 1.2 * k, 0.6 * k); v.halo(p.x, p.y, 50, 90, 0.34 * k, 0.27 * k, 0.12 * k); }
      else v.light(p.x, p.y + 4, 20, 90, 0.5 * k, 0.35 * k, 0.9 * k);
    }
  }
}
