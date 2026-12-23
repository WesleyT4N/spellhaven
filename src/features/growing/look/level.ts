// The town's level as the screens show it: a house, the level, and a bar of the town XP toward the next. The list of homes
// (homes.ts) has it along its foot, and the page between two days shows what the day added (scenes/overlays/daySummary.ts,
// through `grew`).
import type { World } from '../../../game/world';
import type { DayGrowth } from '../../kinds';
import { HOME_ICON, townLevel, townProgress } from '../rules/levels';

/** What the page between two days shows of it. */
export function dayGrowth(world: World): DayGrowth | null {
  if (!world.town.growing) return null;
  const { done, of } = townProgress(world.town.xp);
  return { icon: HOME_ICON, level: townLevel(world.town.xp), amount: done / of, gained: world.town.yesterday };
}
