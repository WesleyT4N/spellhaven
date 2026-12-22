// Magic on the town's own things that nobody asked for. A water spell puts the inn's hearth out, a fireball scorches
// the washing. Whoever it belongs to has put it right by the next morning. The table is data/mischief.ts. While
// a request has a hand on a prop its own rules move it (requests.ts), and here the deed is only remembered.
import { MISCHIEF } from './data/mischief';
import { HAY } from './data/requestProps';
import { TOWN } from './defense/state';
import { eventsOf, type GameEvent } from './events';
import { remember } from './memory';
import { propBusy, propStage, setPropStage } from './requests';
import type { World } from './world';

/** Called once per step by stepWorld, before the requests read the step: this step's spells on the town's props. */
export function stepMischief(world: World, events: GameEvent[]): void {
  if (!world.memory.gossips) return;
  if (events.some(e => e.type === 'day-started')) mendAll(world);
  if (world.mage.area !== TOWN) return;
  for (const e of eventsOf(events, 'effect-landed')) {
    if (e.source !== world.mage.id || e.target.kind !== 'prop') continue;
    const id = e.target.id, stage = propStage(world, TOWN, id);
    const row = MISCHIEF.find(r => r.prop === id && r.tag === e.effect.tag && r.from.includes(stage));
    if (!row) continue;
    if (!propBusy(world, TOWN, id)) setPropStage(world, TOWN, id, row.to);
    if (row.deed) remember(world, events, row.deed, { area: TOWN, x: e.x, y: e.y });
  }
  // hay holds its fire as a state (states.ts), so its catching is what is looked for
  for (const e of eventsOf(events, 'prop-state-changed')) {
    if (e.area !== TOWN || e.to !== 'burning' || !HAY.includes(e.prop)) continue;
    if (eventsOf(events, 'effect-landed').some(l => l.source === world.mage.id && l.effect.tag === 'fire' && l.target.kind === 'prop' && l.target.id === e.prop)) {
      remember(world, events, 'lit-hay', { area: TOWN, x: e.x, y: e.y });
    }
  }
}

/** Overnight the villagers put right what the mage's magic did to their things. */
function mendAll(world: World): void {
  for (const row of MISCHIEF) {
    if (row.mended !== undefined && propStage(world, TOWN, row.prop) === row.to && !propBusy(world, TOWN, row.prop)) setPropStage(world, TOWN, row.prop, row.mended);
  }
}
