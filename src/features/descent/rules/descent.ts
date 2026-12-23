// The way down to the mage queen. Once the light burns on the tower's spire it reaches the last mage's seal in the mine, and the mage
// opens it when he likes: the old stair lies open from then on, in the mine and on the mountain, and leads straight into the
// queen's hall (stair.ts).
import { SEAL_USE, SETTLES } from './tables';
import { wayShines } from './reading';
import { eventsOf, type GameEvent } from '../../../game/events';
import { areaHere } from '../../../game/here';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';

function openSeal(world: World, events: GameEvent[]): void {
  for (const e of eventsOf(events, 'interact')) {
    if (e.use !== SEAL_USE || e.target.kind !== 'prop' || !wayShines(world)) continue;
    const id = e.target.id, p = areaHere(world).props.find(q => q.id === id);
    if (!p) continue;
    world.descent.open = true; world.descent.settles = SETTLES;
    events.push({ type: 'way-opened', x: p.x, y: p.y });
  }
}

function stepDescent(world: World, events: GameEvent[]): void {
  const d = world.descent;
  if (d.settles > 0) d.settles--;
  if (!d.told && world.mage.area !== 'hill' && wayShines(world)) { d.told = true; events.push({ type: 'way-shines' }); }
  if (world.mage.area === 'mine') openSeal(world, events);
}

export const descentRules: FeatureRules = { step: stepDescent };
