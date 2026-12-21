// Where things are in a World: the area the mage is in and its state, the actors in it, and an area as this World
// has it (the furniture of his room where the player has put it). Plain readers: nothing here changes a World.
//
// They live apart from world.ts so that a system can read the World without importing the module that steps every
// system: world.ts imports each system's step, and a system that imported world.ts back for these would close a loop.
import type { Actor } from './actors';
import { faced, type Area, type Prop } from './area';
import { areaOf } from './areas';
import { tower } from './areas/tower';
import type { Layout, Spot } from './furniture';
import { tideArea } from './areas/sea';
import { MINE, mineHere } from './areas/mine';
import { MOUNTAIN, mountainWithLift } from './areas/mountain';
import type { AreaState, World } from './world';
import { must } from '../must';

/** The area whose furniture can be moved (furniture.ts). */
export const FURNISHED = tower.id;

/** A prop moved to a spot: its base point there, turned the way the spot says. */
export const withSpot = (p: Prop, s: Spot): Prop => faced({ ...p, x: s.x, y: s.y }, s.face ?? 's');

const isSpot = (v: unknown): v is Spot => typeof v === 'object' && v !== null && 'x' in v && 'y' in v && Number.isFinite(v.x) && Number.isFinite(v.y);

/** A prop an upgrade adds that blocks the ground (the stormglass): it is not on its area at all until it is built. */
const standsLater = (p: Prop): boolean => p.upgrade !== undefined && p.solid !== undefined;
const builtOn = new WeakMap<Area, Map<string, Area>>();
/** An area without the solid pieces of upgrades that are still to be built. Kept by which of them stand. */
function withBuilt(base: Area, built: readonly string[]): Area {
  const gone = base.props.filter(p => standsLater(p) && p.upgrade !== undefined && !built.includes(p.upgrade));
  if (!gone.length) return base;
  const key = gone.map(p => p.id).join(',');
  let byKey = builtOn.get(base);
  if (!byKey) { byKey = new Map(); builtOn.set(base, byKey); }
  let area = byKey.get(key);
  if (!area) { area = { ...base, props: base.props.filter(p => !gone.includes(p)) }; byKey.set(key, area); }
  return area;
}

const laid = new WeakMap<Layout, Area>();

/**
 * An area as it is in this World: the fixed area, with the furniture where the player has put it, the sand the
 * tide covers now turned to water (tide.ts), the mine's floor the mage is on as it stands (areas/mine.ts), and the
 * mountain's lift open once he has reached a lift stop, and the hill without the stormglass until it is built. Kept per layout, which is why a move replaces `world.tower.layout`
 * rather than writing into it.
 */
export function areaIn(world: World, id: string): Area {
  const base = areaOf(id), layout = world.tower.layout;
  if (base.sea) return tideArea(world, base);
  if (id === MINE) return mineHere(world);
  if (id === MOUNTAIN) return world.mine.lift > 0 ? mountainWithLift : base;
  if (base.props.some(standsLater)) return withBuilt(base, world.tower.upgrades.built);
  if (id !== FURNISHED || !layout) return base;
  let area = laid.get(layout);
  if (!area) {
    // the piece in the air is not in the room: a change of what is held replaces the layout too, so this is worked out again
    const up = world.tower.held?.prop;
    const moved = base.props.some(p => p.movable && (p.id === up || isSpot(layout[p.id])));
    area = moved ? { ...base, props: base.props.filter(p => p.id !== up).map(p => { const s = layout[p.id]; return p.movable && isSpot(s) ? withSpot(p, s) : p; }) } : base;
    laid.set(layout, area);
  }
  return area;
}

/** The area the mage is in. Only this area is stepped. */
export const areaHere = (world: World): Area => areaIn(world, world.mage.area);
/** An area's state: its actors and props. Every area of AREAS has one. */
export const stateIn = (world: World, id: string): AreaState => must(world.areas[id], `the state of area ${id}`);
export const stateHere = (world: World): AreaState => stateIn(world, world.mage.area);
/** Every actor in the mage's area, the mage included. */
export const actorsHere = (world: World): Actor[] => [world.mage, ...stateHere(world).actors];
/** An actor in the mage's area by id. */
export const findActor = (world: World, id: string): Actor | undefined =>
  id === world.mage.id ? world.mage : stateHere(world).actors.find(a => a.id === id);

/** Per area, its props that can burn away (`catches.burnsTo`), and the area without each set of them that is gone. */
const burnable = new WeakMap<Area, Prop[]>();
const standing = new WeakMap<Area, Map<string, Area>>();

/**
 * The mage's area as spells see it: without the props whose fire has burned them away (the forest path's
 * brambles), which nothing can land on or be stopped by any more. Walking and drawing use areaHere.
 */
export function spellArea(world: World): Area {
  const base = areaHere(world);
  let list = burnable.get(base);
  if (!list) { list = base.props.filter(p => p.catches?.burnsTo !== undefined); burnable.set(base, list); }
  if (!list.length) return base;
  const props = stateHere(world).props;
  const gone = list.filter(p => (props[p.id]?.['stage'] ?? 0) === p.catches?.burnsTo);
  if (!gone.length) return base;
  const key = gone.map(p => p.id).join(',');
  let byKey = standing.get(base);
  if (!byKey) { byKey = new Map(); standing.set(base, byKey); }
  let area = byKey.get(key);
  if (!area) { area = { ...base, props: base.props.filter(p => !gone.includes(p)) }; byKey.set(key, area); }
  return area;
}
