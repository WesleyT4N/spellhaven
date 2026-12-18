// The bag. Stream D (forest and gathering) owns this file.
//
// The bag is items stacked by kind, plus the hotbar. Picking gathering spots is in gather.ts.
//
// The bag also remembers what was gathered on this trip out of town, for the knockout rule (lose some of what was
// gathered) to read. Coming home clears it.
import { STAFF } from './data/items';
import type { World } from './world';

export interface BagState {
  /** Count by item id (data/items.ts). An item with none left has no key. */
  items: Record<string, number>;
  /** Of those, how many were gathered since the mage last left home. Never more than `items` holds. */
  trip: Record<string, number>;
  /** The hotbar: BAR_SLOTS slots, each an item id or null. The rules for it are in hotbar.ts. */
  bar: Array<string | null>;
  /** The hotbar slot in his hand, 0 to BAR_SLOTS - 1. What the action key does depends on the item in it. */
  held: number;
}
export const BAR_SLOTS = 6;
/** A new bag holds the staff, in the first slot of the hotbar and in his hand. */
export const newBag = (): BagState => ({ items: { [STAFF]: 1 }, trip: {}, bar: [STAFF, ...Array<null>(BAR_SLOTS - 1).fill(null)], held: 0 });

/** The item in the mage's hand: what is in the held hotbar slot, or null if that slot is empty. */
export const heldItem = (world: World): string | null => world.bag.bar[world.bag.held] ?? null;
/** Runes and casting need the staff in hand. */
export const holdingStaff = (world: World): boolean => heldItem(world) === STAFF;

/** The area where a trip ends: being here clears `trip`. */
export const HOME = 'town';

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
  // what is left of this trip's haul cannot be more than what is left in the bag
  if (bag.trip[item] !== undefined) {
    if (have === count) delete bag.trip[item];
    else bag.trip[item] = Math.min(bag.trip[item], have - count);
  }
  return true;
}

/** Called once per step by stepWorld, after stepInteract: coming home clears the trip's haul. */
export function stepBag(world: World): void {
  const bag = world.bag;
  if (world.mage.area === HOME && Object.keys(bag.trip).length) bag.trip = {};
}
