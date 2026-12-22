// What the next floor of the tower takes, against what the mage has.
import { countItem } from '../../../game/bag';
import type { World } from '../../../game/world';
import { nextFloor } from './reading';

/** Each thing the next floor takes with how much of it he has: `item` is null for the jobs done. */
export function needs(world: World): Array<{ item: string | null; have: number; want: number }> {
  const next = nextFloor(world);
  if (!next) return [];
  return [
    ...next.items.map(i => ({ item: i.item, have: countItem(world.bag, i.item), want: i.count })),
    ...(next.jobs ? [{ item: null, have: world.floors.jobs, want: next.jobs }] : []),
  ];
}
/** Can he give the next floor all it takes now? */
export const canStock = (world: World): boolean => {
  const all = needs(world);
  return all.length > 0 && !world.floors.stocked && all.every(n => n.have >= n.want);
};
