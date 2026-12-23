// What the way down shows from frame to frame (../rules/descent.ts): the spire's light on the seal and the air out of the old stair,
// the light of both, and a note over the lift while the seal waits to be opened. The World says how things stand; nothing here is saved.
import { areaHere } from '../../../game/here';
import type { World } from '../../../game/world';
import type { HdView } from '../../../scenes/hdView';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import { icon } from '../../../scenes/ui';
import type { FeatureView } from '../../kinds';
import { wayShines } from '../rules/reading';

export class DescentView implements FeatureView {
  clear(): void {}
  takeMemory(): null { return null; }
  onEvents(): void {}

  step(world: World, parts: ParticleFx): void {
    const name = wayShines(world) ? 'way-light' : 'stair-breath';
    for (const p of areaHere(world).props) if (p.id === 'old-way' || p.id === 'old-hatch') parts.hold(`way:${p.id}:${name}`, name, p.x, p.y);
  }

  /** A note over the lift while there is something under the mine to go and see. */
  marks(world: World): readonly Mark[] {
    const lift = world.mage.area === 'mountain' && wayShines(world) ? areaHere(world).props.find(q => q.id === 'mine-lift') : undefined;
    if (!lift) return [];
    const { x, y } = lift, bob = Math.round(Math.sin(world.step / 14) * 1.5);
    return [{ x, y, draw: c => icon(c, 'marker_request', x - 9, y - 76 + bob) }];
  }

  lights(v: HdView, world: World): void {
    const k = 0.94 + 0.06 * Math.sin(world.step * 0.06);
    for (const p of areaHere(world).props) {
      if (p.id === 'old-way' && wayShines(world)) { v.light(p.x, p.y + 6, 70, 190, 1.5 * k, 1.2 * k, 0.6 * k); v.halo(p.x, p.y, 50, 90, 0.34 * k, 0.27 * k, 0.12 * k); }
      else if (p.id === 'old-way' || p.id === 'old-hatch') v.light(p.x, p.y + 4, 20, 90, 0.5 * k, 0.35 * k, 0.9 * k);
    }
  }
}
