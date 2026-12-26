// Where things are in a World: the area the mage is in and its state, the actors in it, and an area as this World
// has it (the furniture of his room where the player has put it). Plain readers: nothing here changes a World.
//
// They live apart from world.ts so that a system can read the World without importing the module that steps every
// system: world.ts imports each system's step, and a system that imported world.ts back for these would close a loop.
import { FEATURE_AREA_IN, withStanding } from '../features/content';
import type { Actor } from './actors';
import { faced, type Area, type Exit, type Prop } from './area';
import { AreaVariants } from './areaVariants';
import { areaOf } from './areas';
import { tower } from './areas/tower';
import { floorOpen } from './areas/floors';
import { workshop } from './areas/workshop';
import type { Layout, Spot } from './furniture';
import { tideArea } from './areas/sea';
import type { AreaState, World } from './world';
import { missing } from '../must';

/** The areas whose furniture can be moved (furniture.ts): two floors of the mage's tower. A piece's id is in only one of them. */
export const FURNISHED: readonly string[] = [tower.id, workshop.id];

/** A prop moved to a spot: its base point there, turned the way the spot says. */
export const withSpot = (p: Prop, s: Spot): Prop => faced({ ...p, x: s.x, y: s.y }, s.face ?? 's');

const isSpot = (v: unknown): v is Spot => typeof v === 'object' && v !== null && 'x' in v && 'y' in v && Number.isFinite(v.x) && Number.isFinite(v.y);

/** What of an area may be missing from it (`withBuilt`), picked out once: most areas have nothing, and this is asked many times a step. */
const waiting = new WeakMap<Area, { props: Prop[]; exits: Exit[] }>();
const builtOn = new AreaVariants();
/**
 * An area without what is still to come and would change where he can walk: the solid pieces of upgrades not built yet
 * (the stormglass), the stairs and ways out to floors of the tower that are not open, and what has left for a floor that
 * is (floors.ts). Kept by which of them are missing; with none missing it is the area itself.
 */
function withBuilt(world: World, base: Area): Area {
  let may = waiting.get(base);
  if (!may) {
    may = { props: base.props.filter(p => p.floor !== undefined || p.until !== undefined || (p.upgrade !== undefined && p.solid !== undefined)), exits: base.exits.filter(e => e.floor !== undefined) };
    waiting.set(base, may);
  }
  if (!may.props.length && !may.exits.length) return base;
  builtOn.on(base);
  for (const p of may.props) builtOn.by(propMissing(world, p));
  for (const e of may.exits) builtOn.by(shutOff(world, e.floor));
  const known = builtOn.known();
  if (known) return known;
  const gone = may.props.filter(p => propMissing(world, p)), shut = may.exits.filter(e => shutOff(world, e.floor));
  return builtOn.keep(gone.length || shut.length ? { ...base, props: base.props.filter(p => !gone.includes(p)), exits: base.exits.filter(e => !shut.includes(e)) } : base);
}
/** Is this the way to a floor that is not open yet? */
const shutOff = (world: World, floor: string | undefined): boolean => floor !== undefined && !floorOpen(world, floor);
const propMissing = (world: World, p: Prop): boolean =>
  shutOff(world, p.floor) || (p.until !== undefined && floorOpen(world, p.until)) || (p.upgrade !== undefined && p.solid !== undefined && !world.tower.upgrades.built.includes(p.upgrade));

/** The furnished rooms by layout, each with the room it was laid out in: that changes when the stairs come. */
const laid = new WeakMap<Layout, Map<string, { base: Area; area: Area }>>();

/** A furnished room of this World with every piece where the room first has it. */
export const roomAsBuilt = (world: World, id: string = tower.id): Area => withBuilt(world, areaOf(id));

/**
 * An area as it is built in this World: the fixed area, or as a feature says it stands (the mine's floor the mage is on,
 * the mountain's lift open once he has reached a lift stop, the town and the tower's hill as far as they have grown), and the tower's
 * rooms without their stairs until the floor they lead to is open (`withBuilt`, for the areas no feature stands).
 */
export const builtArea = (world: World, id: string): Area => FEATURE_AREA_IN[id]?.(world) ?? withBuilt(world, areaOf(id));

/**
 * An area as it is in this World: as it is built (`builtArea`), with the furniture where the player has put it, and the
 * sand the tide covers now turned to water (tide.ts). Kept per layout, which is why a move replaces `world.tower.layout`
 * rather than writing into it. On top of all that goes what a feature stands on it (the last mage's old spells).
 */
export const areaIn = (world: World, id: string): Area => withStanding(world, groundIn(world, id));

function groundIn(world: World, id: string): Area {
  const base = builtArea(world, id), layout = world.tower.layout;
  if (base.sea) return tideArea(world, base);
  if (!FURNISHED.includes(id) || !layout) return base;
  let rooms = laid.get(layout);
  if (!rooms) { rooms = new Map(); laid.set(layout, rooms); }
  const kept = rooms.get(id);
  let area = kept?.base === base ? kept.area : undefined;
  if (!area) {
    // the piece in the air is not in the room: a change of what is held replaces the layout too, so this is worked out again
    const up = world.tower.held?.prop;
    const moved = base.props.some(p => p.movable && (p.id === up || isSpot(layout[p.id])));
    area = moved ? { ...base, props: base.props.filter(p => p.id !== up).map(p => { const s = layout[p.id]; return p.movable && isSpot(s) ? withSpot(p, s) : p; }) } : base;
    rooms.set(id, { base, area });
  }
  return area;
}

/** The area the mage is in. Only this area is stepped. */
export const areaHere = (world: World): Area => areaIn(world, world.mage.area);
/** An area's state: its actors and props. Every area of AREAS has one. */
export const stateIn = (world: World, id: string): AreaState => world.areas[id] ?? missing(`the state of area ${id}`);
export const stateHere = (world: World): AreaState => stateIn(world, world.mage.area);
/** Every actor in the mage's area, the mage included. */
export const actorsHere = (world: World): Actor[] => [world.mage, ...stateHere(world).actors];
/** An actor in the mage's area by id. */
export const findActor = (world: World, id: string): Actor | undefined =>
  id === world.mage.id ? world.mage : stateHere(world).actors.find(a => a.id === id);

/** Per area, its props that can burn away (`catches.burnsTo`), and the area without each set of them that is gone. */
const burnable = new WeakMap<Area, Prop[]>();
const unburnt = new AreaVariants();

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
  const burned = (p: Prop): boolean => (props[p.id]?.['stage'] ?? 0) === p.catches?.burnsTo;
  unburnt.on(base);
  for (const p of list) unburnt.by(burned(p));
  return unburnt.known() ?? unburnt.keep(list.some(burned) ? { ...base, props: base.props.filter(p => !(list.includes(p) && burned(p))) } : base);
}
