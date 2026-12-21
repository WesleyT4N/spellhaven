// What the interact key would do right now, in one word, without doing it. The HUD shows it so the player knows
// what a press will do, and the touch screen's main button turns into it (scenes/touch.ts). It reads the same
// reach the key itself uses (reachTarget, liftable), and only names things that would really happen: a monster
// in reach, a dead villager, a patch that has been picked or a prop nothing answers give nothing.
import { liftablePiece } from './furniture';
import { areaIn } from './here';
import { ripe } from './gather';
import { villagerRow } from './data/villagers';
import { liftable } from './defense/placing';
import { PLOT_USE, plotAt, plotUse } from './garden';
import { BED_USE } from './time';
import type { World } from './world';
import { reachTarget } from './reach';
import { STONE_USE, stoneReady } from './lessons';
import { BATHE_USE, STONES_USE, TRAVELLER_USE } from './areas/grown';

export type UseHint = 'talk' | 'gather' | 'board' | 'bed' | 'store' | 'bench' | 'orders' | 'lift' | 'sow' | 'harvest' | 'arrange' | 'setdown' | 'stone' | 'traveller' | 'stones' | 'bathe';
/** The props that do something when used. A prop marked usable that nothing answers yet (the well) gives no hint. */
const ANSWERED: readonly UseHint[] = [BED_USE, 'board', 'store', 'bench', 'orders', 'arrange', TRAVELLER_USE, STONES_USE, BATHE_USE];
const answered = (use: string): use is UseHint => ANSWERED.some(u => u === use);

export function useHint(world: World): UseHint | null {
  const m = world.mage;
  if (m.hp <= 0 || m.state === 'cast') return null;
  // with a piece of furniture in the air the key sets it down
  if (world.tower.held) return 'setdown';
  const reached = reachTarget(world);
  if (reached?.target.kind === 'actor') {
    const id = reached.target.id;
    // only a living villager talks; anyone else in reach hides whatever is behind them, as the key itself does
    return villagerRow(id) && !world.villagers.byId[id]?.dead ? 'talk' : null;
  }
  if (reached?.target.kind === 'prop') {
    const id = reached.target.id;
    const prop = areaIn(world, m.area).props.find(p => p.id === id);
    if (prop?.plant) return ripe(world, m.area, prop) ? 'gather' : null;
    if (reached.use === 'arrange') return liftablePiece(world) ? 'arrange' : null;
    // the rune stone, once its brambles are gone and while it has Wall to teach
    if (reached.use === STONE_USE) return stoneReady(world) ? 'stone' : null;
    return answered(reached.use) ? reached.use : null;
  }
  if (reached?.target.kind === 'tile' && reached.use === PLOT_USE) {
    const plot = plotAt(world, m.area, reached.target.tx, reached.target.ty), use = plot ? plotUse(world, plot) : null;
    return use === 'sow' || use === 'harvest' ? use : null;
  }
  // nothing in front of him: a defense beside him is picked up
  return liftable(world) ? 'lift' : null;
}
