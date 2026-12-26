// The hotbar: the row of items the mage can take in hand. One slot is held at a time, and what the action key
// does depends on the item in it: the staff casts (runes.ts, mage.ts), a defense is set down (defense.ts), food
// or a potion is eaten or drunk (here, through consume.ts). An empty hand does nothing.
//
// The bar lives in the bag (world.bag.bar, world.bag.held). The staff and the defenses are always on it while he
// owns them; food and potions go on it only when the player puts them there from the pack screen, where any item on the bar
// can also be moved to another slot. A slot whose
// item has run out empties, and if that was the one in hand he takes his staff up again.
import { BAR_SLOTS, countItem, heldItem, type BagState } from './bag';
import { beginUse } from './consume';
import { ITEMS, itemRow, STAFF, type ItemRow } from './data/items';
import type { GameEvent } from './events';
import type { Intent } from './intent';
import type { World } from './world';
import { must } from '../must';

/** Can this item go on the hotbar? The staff, a defense, or something to eat or drink. */
export const canHold = (row: ItemRow | undefined): boolean => !!row && (!!row.hold || !!row.use);
/** Items that put themselves on the bar: the staff and the defenses. */
const always = (row: ItemRow): boolean => row.hold === 'staff' || row.hold === 'place';
/** Does this item keep a slot of the hotbar for as long as he owns it? Such an item can be moved along the bar but not taken off it. */
export const keepsSlot = always;
/** The rows of every such item: `tidyBar` goes through them each step. */
const KEPT: readonly ItemRow[] = ITEMS.filter(always);

/** What the action key would do with the item in hand, for the HUD's button and hints. */
export function heldAction(world: World): 'cast' | 'place' | 'eat' | 'drink' | null {
  const row = itemRow(heldItem(world) ?? '');
  if (!row) return null;
  if (row.hold === 'staff') return 'cast';
  if (row.hold === 'place') return 'place';
  return row.use ? (row.consume === 'drink' ? 'drink' : 'eat') : null;
}

/** Take a slot in hand. */
function hold(bag: BagState, events: GameEvent[], slot: number): void {
  if (!Number.isInteger(slot) || slot < 0 || slot >= BAR_SLOTS || slot === bag.held) return;
  bag.held = slot;
  events.push({ type: 'held', slot, item: bag.bar[slot] ?? null });
}

/**
 * Keep the bar true to the bag: a slot whose item is gone empties, the staff and any defense he owns take a slot
 * (pushing the last food off the bar if there is no room), and a hand left empty by that takes the staff up.
 */
export function tidyBar(world: World, events: GameEvent[]): void {
  const bag = world.bag, bar = bag.bar;
  const was = bar[bag.held];
  for (let i = 0; i < BAR_SLOTS; i++) { const item = bar[i]; if (item && countItem(bag, item) < 1) bar[i] = null; }
  for (const row of KEPT) {
    if (countItem(bag, row.id) < 1 || bar.includes(row.id)) continue;
    let slot = bar.indexOf(null);
    if (slot < 0) for (let i = BAR_SLOTS - 1; i >= 0 && slot < 0; i--) if (!always(must(itemRow(must(bar[i], 'a full hotbar slot')), 'the row of an item on the hotbar'))) slot = i;
    if (slot >= 0) bar[slot] = row.id;
  }
  if (was && !bar[bag.held]) {
    const staff = bar.indexOf(STAFF);
    if (staff >= 0) hold(bag, events, staff);
  }
}

/** Put an item on the hotbar, or take it off if it is there. Only food, potions and seeds can be moved: the staff and the defenses keep their place. */
export function toggleBar(world: World, events: GameEvent[], id: string): boolean {
  const bag = world.bag, row = itemRow(id);
  const refuse = (reason: 'unknown' | 'items' | 'full'): false => { events.push({ type: 'act-refused', act: 'bar', reason }); return false; };
  if (!row || !canHold(row) || always(row)) return refuse('unknown');
  const at = bag.bar.indexOf(id);
  if (at >= 0) { bag.bar[at] = null; events.push({ type: 'bar-set', slot: at, item: null }); return true; }
  if (countItem(bag, id) < 1) return refuse('items');
  const slot = bag.bar.indexOf(null);
  if (slot < 0) return refuse('full');
  bag.bar[slot] = id;
  events.push({ type: 'bar-set', slot, item: id });
  return true;
}

/**
 * Put an item in one slot of the hotbar: what dragging it there in the pack screen asks for. Anything that can be
 * held can be put anywhere. An item already on the bar changes places with what was in that slot. A new one takes
 * the slot: food that was there comes off the bar, and the staff or a defense that was there moves to a free slot
 * (with none free it is refused, since those always keep a slot). His hand stays on the item it held.
 */
export function placeOnBar(world: World, events: GameEvent[], id: string, slot: number): boolean {
  const bag = world.bag, bar = bag.bar, row = itemRow(id);
  const refuse = (reason: 'unknown' | 'items' | 'full'): false => { events.push({ type: 'act-refused', act: 'bar', reason }); return false; };
  if (!row || !canHold(row) || !Number.isInteger(slot) || slot < 0 || slot >= BAR_SLOTS) return refuse('unknown');
  if (countItem(bag, id) < 1) return refuse('items');
  const at = bar.indexOf(id), there = bar[slot] ?? null;
  if (at === slot) return true;
  if (at >= 0) {
    bar[at] = there; bar[slot] = id;
    if (bag.held === at) bag.held = slot; else if (bag.held === slot) bag.held = at;
    events.push({ type: 'bar-set', slot: at, item: there }, { type: 'bar-set', slot, item: id });
    return true;
  }
  if (there && always(must(itemRow(there), `the row of ${there}`))) {
    const free = bar.indexOf(null);
    if (free < 0) return refuse('full');
    bar[free] = there;
    if (bag.held === slot) bag.held = free;
    events.push({ type: 'bar-set', slot: free, item: there });
  }
  bar[slot] = id;
  events.push({ type: 'bar-set', slot, item: id });
  return true;
}

/** Called once per step by stepWorld, after the mage has moved: choosing a slot, and eating or drinking what is in hand.
 *  stepWorld calls tidyBar itself at the end of the step, once everything that moves items has run. */
export function stepHotbar(world: World, intent: Intent, events: GameEvent[]): void {
  const bag = world.bag;
  if (intent.act?.kind === 'bar') {
    if (intent.act.slot === undefined) toggleBar(world, events, intent.act.item);
    else placeOnBar(world, events, intent.act.item, intent.act.slot);
  }
  if (intent.hold !== undefined) hold(bag, events, intent.hold);
  else if (intent.cycle) {
    // the next filled slot that way, going round
    for (let k = 1; k < BAR_SLOTS; k++) {
      const slot = (bag.held + intent.cycle * k + BAR_SLOTS * k) % BAR_SLOTS;
      if (bag.bar[slot]) { hold(bag, events, slot); break; }
    }
    return;
  }
  if (!intent.cast || intent.hold !== undefined) return;
  const row = itemRow(heldItem(world) ?? '');
  if (row && !row.hold && row.use) beginUse(world, events, row.id);
}
