// What the queen's attack shows from frame to frame: the looks in on the town (visions.ts), the thuds that come down through the
// rock to him while her monsters are at the shield, and on the morning after the dome still standing over the inn, with a note over it
// until he has come by.
import { DOORS } from '../../../game/areas/town';
import { STEP_HZ } from '../../../game/clock';
import { INN_SHIELD, TOWN } from '../../../game/defense/state';
import type { GameEvent } from '../../../game/events';
import type { World } from '../../../game/world';
import type { Vision } from '../../../scenes/overlays/vision';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import { icon } from '../../../scenes/ui';
import type { FeatureView } from '../../kinds';
import { siegeOn } from '../rules/reading';
import { HALL } from '../rules/tables';
import { breaks, gathers } from './visions';

/** Steps from one thud to the next: at least, and up to so many more. */
const THUD = 11 * STEP_HZ, MORE = 8 * STEP_HZ;
/** Where dust falls round him, in pixels. */
const DUST: ReadonlyArray<readonly [number, number]> = [[-96, -30], [34, -58], [118, 6], [-40, 34]];

export class SiegeView implements FeatureView {
  private vision: Vision | null = null;
  private next = 5 * STEP_HZ;
  private thud = false;

  /** (A look in is not dropped: he changes area on the very step that asks for one.) */
  clear(): void { this.thud = false; }
  takeMemory(): null { return null; }
  takeVision(): Vision | null { const v = this.vision; this.vision = null; return v; }
  takeThud(): { tier: 0; sound: 'siege-thud' } | null { const t = this.thud; this.thud = false; return t ? { tier: 0, sound: 'siege-thud' } : null; }

  onEvents(events: readonly GameEvent[], _parts: ParticleFx, world: World): void {
    for (const e of events) {
      if (e.type === 'siege-began' && e.first) this.vision = gathers(world);
      else if (e.type === 'siege-broke') this.vision = breaks(world);
    }
  }

  step(world: World, parts: ParticleFx): void {
    const m = world.mage;
    // not over a fight of his own
    if (siegeOn(world) && !world.descent.wave && (m.area !== HALL || world.duel.phase === 'waits') && --this.next <= 0) {
      this.next = THUD + world.step * 7 % MORE;
      this.thud = true;
      for (const [dx, dy] of DUST) parts.burst('siege-dust', m.x + dx, m.y + dy);
    }
    if (world.siege.phase === 'dawn' && m.area === TOWN) parts.hold('siege-dome', 'inn-dome-0', INN_SHIELD.x, INN_SHIELD.y);
  }

  marks(world: World): readonly Mark[] {
    if (world.siege.phase !== 'dawn' || world.mage.area !== TOWN) return [];
    const { x, y } = DOORS.inn, bob = Math.round(Math.sin(world.step / 14) * 1.5);
    return [{ x, y, draw: c => icon(c, 'marker_request', x - 9, y - 76 + bob) }];
  }
}
