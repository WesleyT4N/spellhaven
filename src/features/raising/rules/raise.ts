// Raising the mage's tower. A new game's tower is a ruin, and its three floors go up one after the other:
//
// 1. Earn it. The home takes only the fallen rubble by the door cleared (features/growing/). The workshop and the top floor
//    take materials, brought to the plans by the door ('stock'), and requests finished (`jobs`): see tables.ts.
// 2. Raise it. That wakes the four rune stones round the tower. Each asks for one element, and a spell of it lights
//    the stone for LIT_STEPS. With all four lit at once a layer of the floor comes up. Then the elements change places,
//    and the next layer wants them all again. A layer that is up stays up.
// 3. The last layer finishes the floor, and what stands on it can be used or ordered (game/areas/floors.ts).
//
// A World made by newWorld has none of this (`ruined` false): its tower is whole, as it is in a save from before.
// What stands on the hill and in the ruined room is stands.ts, read through areaIn (game/here.ts).
import { TOWER_DOOR } from '../../../game/areas/hill';
import { removeItem } from '../../../game/bag';
import { eventsOf, type GameEvent } from '../../../game/events';
import { clearStairs } from '../../../game/furniture';
import type { Intent } from '../../../game/intent';
import { nearUse } from '../../../game/reach';
import type { World } from '../../../game/world';
import type { FeatureRules } from '../../kinds';
import { canStock } from './needs';
import { asks, awake, isLit, nextFloor, type FloorsState } from './reading';
import { stoneAt, stoneOf } from './stands';
import { FLOOR_ROWS, LIT_STEPS, PLANS_USE, STONES } from './tables';

const dark = (): number[] => STONES.map(() => 0);
export const newFloors = (): FloorsState => ({ ruined: false, up: FLOOR_ROWS.length, layers: 0, stocked: false, lit: dark(), jobs: 0 });
/** The tower falls into ruin, as a new game finds it. */
export function beginFloors(world: World): void { world.floors = { ...newFloors(), ruined: true, up: 0 }; }

/** One step, after the requests: it reads which were finished and what the step's spells landed on. */
function stepFloors(world: World, intent: Intent, events: GameEvent[]): void {
  const f = world.floors;
  if (!f.ruined) return;
  f.jobs += eventsOf(events, 'request-done').length;
  if (intent.act?.kind === 'stock') stock(world, events);
  // the home's stones wake by themselves, on the step the rubble goes
  const next = nextFloor(world);
  if (next && !next.items.length && awake(world) && events.some(e => e.type === 'patch-cleared')) events.push({ type: 'stones-woke', floor: next.id });
  STONES.forEach((_, i) => {
    if (!f.lit[i] || isLit(world, i)) return;
    f.lit[i] = 0;
    // (nobody sees it go out from elsewhere)
    if (world.mage.area === 'hill') events.push({ type: 'stone-out', stone: i, element: asks(world, i), ...stoneAt(i) });
  });
  if (!awake(world) || world.mage.area !== 'hill') return;
  // (a spell can land twice in a step, and a wide one on two stones)
  const hit = new Set<number>();
  for (const e of eventsOf(events, 'effect-landed')) {
    const i = e.target.kind === 'prop' ? stoneOf(e.target.id) : null;
    if (i !== null && !hit.has(i) && e.effect.tag === asks(world, i)) hit.add(i);
  }
  for (const i of hit) {
    f.lit[i] = world.step + LIT_STEPS;
    events.push({ type: 'stone-lit', stone: i, element: asks(world, i), lit: STONES.filter((_, k) => isLit(world, k)).length, ...stoneAt(i) });
  }
  if (hit.size && STONES.every((_, i) => isLit(world, i))) raise(world, events);
}

/** All four burn: a layer comes up, and with the last one the floor stands. */
function raise(world: World, events: GameEvent[]): void {
  const f = world.floors, next = nextFloor(world);
  if (!next) return;
  f.lit = dark();
  f.layers++;
  events.push({ type: 'layer-raised', floor: next.id, layer: f.layers, of: next.layers, x: TOWER_DOOR.x, y: TOWER_DOOR.y });
  if (f.layers < next.layers) return;
  f.up++;
  f.layers = 0;
  f.stocked = false;
  events.push({ type: 'floor-raised', floor: next.id });
  // the room inside has changed: nothing he moved may stand where the stairs or the furniture come
  clearStairs(world);
}

/** He gives what the next floor takes, at the plans. The jobs are only counted, never spent. */
function stock(world: World, events: GameEvent[]): void {
  const next = nextFloor(world), at = nearUse(world, PLANS_USE), no = !next ? 'done' : !at ? 'far' : world.floors.stocked ? 'done' : !canStock(world) ? 'items' : null;
  if (no || !next || !at) { events.push({ type: 'act-refused', act: 'stock', reason: no ?? 'unknown' }); return; }
  for (const i of next.items) removeItem(world.bag, i.item, i.count);
  world.floors.stocked = true;
  events.push({ type: 'floor-stocked', floor: next.id, x: at.x, y: at.y }, { type: 'stones-woke', floor: next.id });
}

export const raisingRules: FeatureRules = { begin: beginFloors, after: stepFloors };
