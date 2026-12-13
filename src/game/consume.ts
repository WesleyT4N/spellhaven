// Eating and drinking. Stream H owns this file. Decided: food and potions restore HP and mana (mana comes back no
// other way but sleep). Using one takes a moment: the mage stops to eat or drink for USE_STEPS, walking only
// slowly, and what it restores lands as he finishes. A dodge cuts it short and the item is kept, so a potion in
// a fight is a risk, like a cast. The two quick slots (Q and F) use what is in them without opening the bag.
import { countItem, removeItem } from './bag';
import { STEP_HZ } from './clock';
import { ITEMS, itemRow, type ItemRow } from './data/items';
import { landEffect } from './effects';
import { WALK_SPEED } from './mage';
import type { GameEvent } from './events';
import type { World } from './world';

/** How long eating or drinking takes, and how fast he can walk meanwhile, as a share of his walking speed. Placeholders. */
export const USE_STEPS = Math.round(0.6 * STEP_HZ), USE_WALK = 0.4;
export const QUICK_SLOTS = 2;

/** Would using this item restore anything right now? Not at full health and mana. */
export function wouldHelp(world: World, row: ItemRow): boolean {
  const m = world.mage;
  return (row.use ?? []).some(fx => (fx.heal && m.hp < m.maxHp) || (fx.mana && m.mana < m.maxMana));
}

/**
 * Start eating or drinking an item from the bag. Nothing is used up yet: that happens when he finishes
 * (finishUse). Refused if he has none, it is not something to eat or drink, it would restore nothing, or he is
 * casting, dodging, knocked out or already at it.
 */
export function beginUse(world: World, events: GameEvent[], id: string): boolean {
  const m = world.mage, row = itemRow(id);
  const refuse = (reason: Extract<GameEvent, { type: 'act-refused' }>['reason']): false => { events.push({ type: 'act-refused', act: 'use', reason }); return false; };
  if (!row?.use) return refuse('unknown');
  if (countItem(world.bag, id) < 1) return refuse('items');
  if (m.hp <= 0 || (m.state !== 'idle' && m.state !== 'walk')) return refuse('busy');
  if (!wouldHelp(world, row)) return refuse('full');
  m.state = 'use'; m.t = 0; m.using = id;
  // like a cast, it slows him at once
  const most = WALK_SPEED * USE_WALK / STEP_HZ, v = Math.hypot(m.vx, m.vy);
  if (v > most) { m.vx *= most / v; m.vy *= most / v; }
  events.push({ type: 'use-start', actor: m.id, item: id, steps: USE_STEPS, x: m.x, y: m.y });
  return true;
}

/** He has finished eating or drinking: the item leaves the bag and what it restores lands on him. Called by stepMage. */
export function finishUse(world: World, events: GameEvent[]): void {
  const m = world.mage, id = m.using, row = id ? itemRow(id) : undefined;
  m.using = null;
  if (!id || !row?.use || !removeItem(world.bag, id, 1)) return;
  events.push({ type: 'item-used', actor: m.id, item: id, x: m.x, y: m.y });
  for (const fx of row.use) landEffect(world, events, fx, { id: m.id, team: m.team }, { kind: 'actor', id: m.id }, m.x, m.y);
}

/** Put an item in a quick slot. It must be something to eat or drink; the same item cannot sit in both slots. */
export function setQuick(world: World, events: GameEvent[], slot: number, id: string): boolean {
  const q = world.tower.quick;
  if (!Number.isInteger(slot) || slot < 0 || slot >= QUICK_SLOTS || !itemRow(id)?.use) {
    events.push({ type: 'act-refused', act: 'quick', reason: 'unknown' });
    return false;
  }
  // moving an item from the other slot swaps the two
  const other = q.indexOf(id);
  if (other >= 0 && other !== slot) q[other] = q[slot];
  q[slot] = id;
  events.push({ type: 'quick-set', slot, item: id });
  return true;
}

/** An empty quick slot takes the first thing in the bag that can be eaten or drunk and is not in the other slot. */
export function fillQuick(world: World): void {
  const q = world.tower.quick;
  for (let s = 0; s < QUICK_SLOTS; s++) {
    if (q[s]) continue;
    const row = ITEMS.find(i => i.use && countItem(world.bag, i.id) > 0 && !q.includes(i.id));
    if (row) q[s] = row.id;
  }
}
