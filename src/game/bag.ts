// The bag and gathering. Stream D (forest and gathering) owns this file.
//
// The bag is items stacked by kind. A gathering spot is a Prop with a `plant` (a row of data/plants.ts): when the
// interact key reaches one that is ripe, it pays its item out through grant() and remembers the day it was picked
// in the area's prop state. It is ripe again once its row's regrowDays have passed, so nothing has to tick: the
// calendar (time.ts) moving on is what grows it back.
//
// The bag also remembers what was gathered on this trip out of town, for the knockout rule (lose some of what was
// gathered) to read. Coming home clears it.
import type { Prop } from './area';
import { areaOf } from './areas';
import { STAFF } from './data/items';
import { plantRow } from './data/plants';
import type { GameEvent } from './events';
import type { Intent } from './intent';
import { grant } from './progress';
import { rand } from './rng';
import { gatherBonus } from './upgrades';
import { stateIn, type World } from './world';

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

/** The prop-state key holding the day a spot was last picked. */
const PICKED = 'pickedDay';

/** Can this gathering spot be picked today? False for a prop that is not a gathering spot. */
export function ripe(world: World, area: string, prop: Prop): boolean {
  if (!prop.plant) return false;
  const picked = stateIn(world, area).props[prop.id]?.[PICKED];
  return picked === undefined || world.time.day >= picked + plantRow(prop.plant).regrowDays;
}

/** The day a picked spot can be picked again, or null if it is ripe now (or is not a gathering spot). */
export function ripeOn(world: World, area: string, prop: Prop): number | null {
  if (!prop.plant) return null;
  const picked = stateIn(world, area).props[prop.id]?.[PICKED];
  if (picked === undefined || ripe(world, area, prop)) return null;
  return picked + plantRow(prop.plant).regrowDays;
}

/** Called once per step by stepWorld, after stepInteract: picks the spot the interact key reached, if it is ripe. */
export function stepBag(world: World, _intent: Intent, events: GameEvent[]): void {
  const bag = world.bag, here = world.mage.area;
  if (here === HOME) {
    if (Object.keys(bag.trip).length) bag.trip = {};
  }
  // read only what was reported before this line: grant() below adds to the same list
  const reached = events.filter(e => e.type === 'interact');
  for (const e of reached) {
    if (e.type !== 'interact' || e.target.kind !== 'prop') continue;
    const id = e.target.id;
    const prop = areaOf(here).props.find(p => p.id === id);
    if (!prop?.plant || !ripe(world, here, prop)) continue;
    const row = plantRow(prop.plant);
    const count = row.min + Math.floor(rand(world.rng) * (row.max - row.min + 1)) + gatherBonus(world);
    stateIn(world, here).props[prop.id] = { ...stateIn(world, here).props[prop.id], [PICKED]: world.time.day };
    grant(world, events, { items: [{ item: row.item, count }] });
    if (here !== HOME) bag.trip[row.item] = (bag.trip[row.item] ?? 0) + count;
    events.push({ type: 'gathered', prop: prop.id, plant: row.id, item: row.item, count, x: prop.x, y: prop.y });
  }
}
