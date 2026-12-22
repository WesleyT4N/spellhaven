// Tower upgrades: ordering one from Isolde and having it built overnight. The table is data/upgrades.ts.
//
// An order is placed at the smithy's order book (the prop whose `use` is ORDERS_USE) while Isolde is alive and at
// work. It takes the gold and the materials at once and is kept in world.tower.upgrades.order with the day it was
// placed; the first step of any later day builds it. One order at a time.
import { countItem, removeItem } from './bag';
import { UPGRADE, upgradeRow, type UpgradeRow } from './data/upgrades';
import type { GameEvent } from './events';
import { floorOpen } from './areas/floors';
import { unlocked } from './progress';
import { nearUse } from './reach';
import { villagerAlive } from './villagers';
import type { World } from './world';

export interface UpgradesState {
  /** Ids of the upgrades the tower has, in the order they were built. */
  built: string[];
  /** The one Isolde is making, and the day it was ordered; null when nothing is on order. */
  order: { id: string; day: number } | null;
}
export const newUpgrades = (): UpgradesState => ({ built: [], order: null });

/** The prop `use` of the order book at the smithy, and the villager who takes the orders. */
export const ORDERS_USE = 'orders';
export const SMITH = 'isolde';
/** Placeholder hours: she takes orders from 6 AM until the evening begins at 6 PM (minutes since midnight). */
export const ORDERS_OPEN = 6 * 60, ORDERS_SHUT = 18 * 60;

export const hasUpgrade = (world: World, id: string): boolean => world.tower.upgrades.built.includes(id);
/** Isolde is dead: nobody takes orders any more (an order already placed is still built). */
export const smithGone = (world: World): boolean => !villagerAlive(world, SMITH);
export const ordersOpen = (world: World): boolean =>
  villagerAlive(world, SMITH) && world.time.minutes >= ORDERS_OPEN && world.time.minutes < ORDERS_SHUT;

/** Steps between points of mana coming back, given what the tower has. `base` is the mage's own rate. */
export const regenSteps = (world: World, base: number): number => hasUpgrade(world, 'door') ? Math.min(base, UPGRADE.regenSteps) : base;
/** How long a brew of `minutes` takes, given what the tower has. */
export const brewTime = (world: World, minutes: number): number => hasUpgrade(world, 'still') ? Math.ceil(minutes * UPGRADE.brew) : minutes;
/** How many more a gathering spot gives, given what the tower has. */
export const gatherBonus = (world: World): number => hasUpgrade(world, 'rack') ? UPGRADE.gather : 0;

/** Whether an upgrade stands on a floor of the tower that is not open yet. */
export const floorShut = (world: World, row: UpgradeRow): boolean => row.floor !== undefined && !floorOpen(world, row.floor);

/** Why an upgrade cannot be ordered right now, or null. Being at the book is checked by `order`, not here. */
export function orderBlock(world: World, row: UpgradeRow): 'done' | 'busy' | 'locked' | 'closed' | 'gold' | 'items' | null {
  const up = world.tower.upgrades;
  if (up.built.includes(row.id)) return 'done';
  if (up.order) return 'busy';
  if ((row.needs && !unlocked(world, row.needs)) || floorShut(world, row)) return 'locked';
  if (!ordersOpen(world)) return 'closed';
  if (world.progress.gold < row.gold) return 'gold';
  if (!row.items.every(i => countItem(world.bag, i.item) >= i.count)) return 'items';
  return null;
}

/** Order an upgrade: the gold and the materials go now, and it is built by the next morning. */
export function order(world: World, events: GameEvent[], id: string): boolean {
  const refuse = (reason: Extract<GameEvent, { type: 'act-refused' }>['reason']): false => { events.push({ type: 'act-refused', act: 'order', reason }); return false; };
  const row = upgradeRow(id);
  if (!row) return refuse('unknown');
  if (!nearUse(world, ORDERS_USE)) return refuse('far');
  const no = orderBlock(world, row);
  if (no) return refuse(no);
  world.progress.gold -= row.gold;
  for (const i of row.items) removeItem(world.bag, i.item, i.count);
  world.tower.upgrades.order = { id: row.id, day: world.time.day };
  events.push({ type: 'upgrade-ordered', upgrade: row.id, gold: row.gold });
  return true;
}

/** Called each step: an order placed on an earlier day is built, and what it gives the mage is his from now on. */
export function stepUpgrades(world: World, events: GameEvent[]): void {
  const up = world.tower.upgrades, o = up.order;
  if (!o || world.time.day <= o.day) return;
  up.order = null;
  build(world, o.id, events);
}

/** An upgrade stands, and gives what it gives. Nothing happens if the tower has it already. */
export function build(world: World, id: string, events: GameEvent[]): void {
  const up = world.tower.upgrades;
  if (up.built.includes(id)) return;
  up.built.push(id);
  const m = world.mage;
  if (id === 'crystal') { m.maxMana += UPGRADE.mana; m.mana = Math.min(m.maxMana, m.mana + UPGRADE.mana); }
  if (id === 'pot') { m.maxHp += UPGRADE.hp; if (m.hp > 0) m.hp = Math.min(m.maxHp, m.hp + UPGRADE.hp); }
  events.push({ type: 'upgrade-built', upgrade: id });
}
