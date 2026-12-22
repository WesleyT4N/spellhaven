// Which floors of the mage's tower stand. A new game's tower is a ruin (`world.floors`, kept by features/raising/): its
// home, its workshop and its top floor are raised one after the other. The stairs to a floor and the way out up them
// (`floor` on a Prop and an Exit in area.ts) are not in the tower at all until that floor stands (here.ts), and an
// upgrade cannot be ordered before its floor does (`floor` in data/upgrades.ts).
import { TOWER_TOP } from './towerTop';
import { WORKBENCH, WORKSHOP } from './workshop';
import type { World } from '../world';

/** The tower's floors, from the ground up. Each is an area of its own. */
export const HOME_FLOOR = 'tower';
export const FLOORS: readonly string[] = [HOME_FLOOR, WORKSHOP, TOWER_TOP];

/** A game whose tower never was a ruin (a save from before, a plain World) has its top floor once these upgrades are built. */
const TOP_AFTER = ['pot', 'crystal', 'rack', 'still', 'door'];

/** How many of the tower's floors stand. */
export function floorsUp(world: World): number {
  if (world.floors.ruined) return world.floors.up;
  return TOP_AFTER.every(id => world.tower.upgrades.built.includes(id)) ? FLOORS.length : FLOORS.length - 1;
}

/** Whether a floor of the tower stands, by its id. Anything that is no floor always does. */
export const floorOpen = (world: World, floor: string): boolean => FLOORS.indexOf(floor) < floorsUp(world);

/** Where the alchemy bench stands: in the home until there is a workshop for it. */
export const benchAt = (world: World): { area: string; prop: string } =>
  floorOpen(world, WORKSHOP) ? { area: WORKSHOP, prop: WORKBENCH } : { area: HOME_FLOOR, prop: 'bench' };

/**
 * What a floor half raised has done to the tower from outside, in pixels up. While the workshop's walls rise, the
 * ruin's mended roof rides up on them by this much a layer; while the top floor rises, its spire comes up out of the
 * battlements from this far down.
 */
export const ROOF_RIDE = 26, SPIRE_DOWN = 110;
const SPIRE_LAYERS = 3;
/** How much higher or lower than where it belongs the tower's roof stands, with `up` floors and `layers` done of the next. */
export const roofShift = (up: number, layers: number): number =>
  up === 1 ? ROOF_RIDE * layers : up === 2 && layers > 0 ? -Math.round(SPIRE_DOWN * (1 - layers / SPIRE_LAYERS)) : 0;
