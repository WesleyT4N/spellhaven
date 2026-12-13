// The bag: items stacked by kind. Stream D (forest and gathering) owns this file and grows it (gathering spots,
// what was picked up on this trip). Foundations only gives it the stack and a place in the step order.
import type { GameEvent } from './events';
import type { Intent } from './intent';
import type { World } from './world';

export interface BagState {
  /** Count by item id (data/items.ts). An item with none left has no key. */
  items: Record<string, number>;
}
export const newBag = (): BagState => ({ items: {} });

export const countItem = (bag: BagState, item: string): number => bag.items[item] ?? 0;

export function addItem(bag: BagState, item: string, count = 1): void {
  if (count > 0) bag.items[item] = countItem(bag, item) + count;
}

/** Take items out. Returns false, and takes nothing, when there are not enough. */
export function removeItem(bag: BagState, item: string, count = 1): boolean {
  const have = countItem(bag, item);
  if (count <= 0 || have < count) return false;
  if (have === count) delete bag.items[item];
  else bag.items[item] = have - count;
  return true;
}

/** Called once per step by stepWorld. Nothing to do yet. */
export function stepBag(_world: World, _intent: Intent, _events: GameEvent[]): void {}
