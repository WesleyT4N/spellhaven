// Which floors of the mage's tower are open. The stairs to a floor and the way out up them (`floor` on a Prop and an
// Exit in area.ts) are not in the tower at all until it is (here.ts), and an upgrade that stands on a floor cannot be
// ordered before (`floor` in data/upgrades.ts).
import { TOWER_TOP } from './towerTop';
import type { World } from '../world';

/** A stand-in for earning a floor: the upgrades (data/upgrades.ts) that must all be built before it is open. */
const OPENS_AFTER: Readonly<Record<string, readonly string[]>> = {
  [TOWER_TOP]: ['pot', 'crystal', 'rack', 'still', 'door'],
};

/** Whether a floor of the tower, by its area's id, is open. Any area not listed always is. */
export const floorOpen = (world: World, area: string): boolean =>
  (OPENS_AFTER[area] ?? []).every(id => world.tower.upgrades.built.includes(id));
