// The general store. Stream H owns this file. Decided: the store sells basics (food and a couple of potion
// ingredients) and buys what the mage gathers. What it always stocks and every price are in data/items.ts: a row with a
// `buy` price is on the shelf, and every row has a `sell` price. A feature can put more on it (the growing town does, level
// by level), and show what is still to come. Placeholders: its hours, one item per trade.
import { featureShelf } from '../features/content';
import { countItem, addItem, removeItem } from './bag';
import { ITEMS, itemRow, type ItemRow } from './data/items';
import type { GameEvent } from './events';
import { grant } from './progress';
import { nearUse } from './reach';
import { sellPrice } from './skills';
import type { World } from './world';

/** The prop `use` of the store's stall. */
export const STORE_USE = 'store';
/** Placeholder hours: open from 6 AM until the evening begins at 6 PM (minutes since midnight). */
export const STORE_OPENS = 6 * 60, STORE_SHUTS = 18 * 60;

export const storeOpen = (world: World): boolean => world.time.minutes >= STORE_OPENS && world.time.minutes < STORE_SHUTS;

/** Something in the store: an item and its price. With `from` it is not for sale yet: it comes at that level (of the town, say, whose icon it names). */
export interface Good { row: ItemRow; price: number; from?: { icon: string; level: number } }

/** What is on the shelf: what the features put there, then what it always has in item-table order, then what is still to come. */
export function stock(world: World): Good[] {
  const more = featureShelf(world).flatMap((g): Good[] => { const row = itemRow(g.item); return row ? [{ ...g, row }] : []; });
  const always = ITEMS.flatMap((row): Good[] => (row.buy === null ? [] : [{ row, price: row.buy }]));
  return [...more.filter(g => !g.from), ...always, ...more.filter(g => g.from)];
}
/** What the mage has that the store will buy, in item-table order. */
export const sellable = (world: World): ItemRow[] => ITEMS.filter(i => !i.keep && countItem(world.bag, i.id) > 0);

const refuse = (events: GameEvent[], act: 'buy' | 'sell', reason: Extract<GameEvent, { type: 'act-refused' }>['reason']): false => {
  events.push({ type: 'act-refused', act, reason });
  return false;
};

/** Why a trade cannot happen at all right now, or null: he must be at the stall and it must be open. */
function shut(world: World): 'far' | 'closed' | null {
  if (!nearUse(world, STORE_USE)) return 'far';
  return storeOpen(world) ? null : 'closed';
}

/** Buy one of an item: gold for the item. */
export function buy(world: World, events: GameEvent[], id: string): boolean {
  const good = stock(world).find(g => g.row.id === id);
  if (!good || good.from) return refuse(events, 'buy', 'unknown');
  const { row, price } = good;
  const no = shut(world);
  if (no) return refuse(events, 'buy', no);
  if (world.progress.gold < price) return refuse(events, 'buy', 'gold');
  world.progress.gold -= price;
  addItem(world.bag, row.id, 1);
  events.push({ type: 'bought', item: row.id, gold: price });
  return true;
}

/** Sell one of an item: the item for gold, paid through grant() like everything else that is earned. */
export function sell(world: World, events: GameEvent[], id: string): boolean {
  const row = itemRow(id);
  if (!row || row.keep) return refuse(events, 'sell', 'unknown');
  const no = shut(world);
  if (no) return refuse(events, 'sell', no);
  if (!removeItem(world.bag, row.id, 1)) return refuse(events, 'sell', 'items');
  const gold = sellPrice(world, row.sell);
  events.push({ type: 'sold', item: row.id, gold });
  grant(world, events, { gold });
  return true;
}
