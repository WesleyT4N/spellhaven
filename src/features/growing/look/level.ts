// The town's level as the screens show it: a house, the level, and a bar of the town XP toward the next. The list of homes
// (homes.ts) has it along its foot, a small one hangs over the town's plans and the huts (view.ts), and the page between
// two days shows what the day added (scenes/overlays/daySummary.ts, through `grew`).
import type { Ctx } from '../../../engine/gfx';
import type { World } from '../../../game/world';
import type { DayGrowth } from '../../kinds';
import { gauge, icon, panel } from '../../../scenes/ui';
import { townLevel, townProgress } from '../rules/levels';

export const HOME_ICON = 'icon_home';

/** The mark over a hut or the plans: the house and the bar on a small sheet, centred on x with its top at y. */
export function levelMark(c: Ctx, world: World, x: number, y: number): void {
  const { done, of } = townProgress(world.town.xp), w = 78, left = Math.round(x - w / 2);
  panel(c, 'panel_parchment_flat', { x: left, y, w, h: 24 });
  icon(c, HOME_ICON, left + 7, y + 6);
  gauge(c, left + 24, y + 7, w - 32, done / of);
}

/** What the page between two days shows of it. */
export function dayGrowth(world: World): DayGrowth | null {
  if (!world.town.growing) return null;
  const { done, of } = townProgress(world.town.xp);
  return { icon: HOME_ICON, level: townLevel(world.town.xp), amount: done / of, gained: world.town.yesterday };
}
