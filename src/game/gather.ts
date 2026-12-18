// Gathering. Stream D (forest and gathering) owns this file.
//
// A gathering spot is a Prop with a `plant` (a row of data/plants.ts): when the interact key reaches one that is ripe,
// it spills its item on the ground (drops.ts) and remembers the day it was picked in the area's prop state. It is ripe
// again once its row's regrowDays have passed, so nothing has to tick: the calendar (time.ts) moving on is what grows
// it back.
import type { Prop } from './area';
import { areaOf } from './areas';
import { plantRow } from './data/plants';
import type { GameEvent } from './events';
import { spill } from './drops';
import { stateIn } from './here';
import { rand } from './rng';
import { gatherBonus } from './upgrades';
import type { World } from './world';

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

/** Called once per step by stepWorld, after stepBag: picks the spot the interact key reached, if it is ripe. */
export function stepGather(world: World, events: GameEvent[]): void {
  const here = world.mage.area;
  // read only what was reported before this line: spill() below adds to the same list
  const reached = events.filter(e => e.type === 'interact');
  for (const e of reached) {
    if (e.type !== 'interact' || e.target.kind !== 'prop') continue;
    const id = e.target.id;
    const prop = areaOf(here).props.find(p => p.id === id);
    if (!prop?.plant || !ripe(world, here, prop)) continue;
    const row = plantRow(prop.plant);
    const count = row.min + Math.floor(rand(world.rng) * (row.max - row.min + 1)) + gatherBonus(world);
    stateIn(world, here).props[prop.id] = { ...stateIn(world, here).props[prop.id], [PICKED]: world.time.day };
    spill(world, events, row.item, count, prop.x, prop.y, world.mage);
    events.push({ type: 'gathered', prop: prop.id, plant: row.id, item: row.item, count, x: prop.x, y: prop.y });
  }
}
