// The tower's slot in the World and its line in the step. Stream H (alchemy, repair and store) owns this file.
//
// It holds what the bench is brewing and the two quick-item slots, and it is where everything chosen in a menu
// (an `Act` on the intent) is checked and carried out: a trade at the store (store.ts), a repair or a brew at the
// bench (alchemy.ts), eating or drinking something (consume.ts). A menu can only ask; the rules here decide, so a
// test, a script and the screen all go through the same checks.
import type { Prop } from './area';
import { newUpgrades, order, stepUpgrades, type UpgradesState } from './upgrades';
import { collectBrew, newBrewState, startBrew, repair, stepBrew, type Brew } from './alchemy';
import { beginUse, fillQuick, setQuick } from './consume';
import type { GameEvent } from './events';
import { moveFurniture, stepFurniture, tidyFurniture, type Held, type Layout } from './furniture';
import { areaIn } from './here';
import type { Intent } from './intent';
import { learn } from './skills';
import { buy, sell } from './store';
import type { World } from './world';
import { REACH, REACH_RADIUS } from './reach';

export interface TowerState {
  /** What is on the bench: brewing, or ready and waiting to be collected. Null when the bench is empty. */
  brew: Brew | null;
  /** The two quick-item slots (the Q and F keys): an item id each, or null while empty. */
  quick: Array<string | null>;
  /** Where each piece of furniture the player has moved now stands, by prop id (furniture.ts). */
  layout: Layout;
  /** The piece of furniture floating in front of the mage, or null (furniture.ts). */
  held: Held | null;
  /** What has been built onto the tower, and what is on order (upgrades.ts). */
  upgrades: UpgradesState;
}
export const newTower = (): TowerState => ({ brew: newBrewState(), quick: [null, null], layout: {}, held: null, upgrades: newUpgrades() });

/** Game minutes since the first midnight. It only ever goes up, through nights and late wakes, so times can be compared. */
export const gameMinutes = (world: World): number => (world.time.day - 1) * 24 * 60 + world.time.minutes;

/** The prop with this `use` within the mage's reach, whichever way he faces, or null. Menus stay open while he stands there. */
export function nearUse(world: World, use: string): Prop | null {
  const m = world.mage;
  for (const p of areaIn(world, m.area).props) {
    if (p.use !== use) continue;
    const s = p.solid ?? { halfW: 0, up: 0, down: 0 };
    const dx = Math.max(p.x - s.halfW - m.x, 0, m.x - (p.x + s.halfW)), dy = Math.max(p.y - s.up - m.y, 0, m.y - (p.y + s.down));
    if (Math.hypot(dx, dy) <= REACH + REACH_RADIUS) return p;
  }
  return null;
}

/** Called once per step by stepWorld, after stepInteract and stepBag. `asked` is the intent before a floating piece took its keys (furniture.ts). */
export function stepTower(world: World, intent: Intent, events: GameEvent[], asked: Intent = intent): void {
  stepUpgrades(world, events);
  stepBrew(world, events);
  stepFurniture(world, asked, events);
  // interacting with the bench while a potion waits on it picks the potion up; anything else opens its screen (the scene does that)
  if (events.some(e => e.type === 'interact' && e.use === 'bench') && world.tower.brew?.ready) collectBrew(world, events);
  const act = intent.act;
  if (act) {
    if (act.kind === 'buy') buy(world, events, act.item);
    else if (act.kind === 'sell') sell(world, events, act.item);
    else if (act.kind === 'repair') repair(world, events, act.repair);
    else if (act.kind === 'brew') startBrew(world, events, act.recipe);
    else if (act.kind === 'collect') collectBrew(world, events);
    else if (act.kind === 'use') beginUse(world, events, act.item);
    else if (act.kind === 'order') order(world, events, act.upgrade);
    else if (act.kind === 'quick') setQuick(world, events, act.slot, act.item);
    else if (act.kind === 'move') moveFurniture(world, events, act.prop, act.x, act.y, act.face);
    else if (act.kind === 'tidy') tidyFurniture(world, events);
    else if (act.kind === 'learn') learn(world, events, act.skill);
    // 'bar' is hotbar.ts's, and 'make', 'place' and 'lift' are defense.ts's
  }
  fillQuick(world);
  if (intent.quick !== null) {
    const item = world.tower.quick[intent.quick];
    if (item) beginUse(world, events, item);
  }
}
