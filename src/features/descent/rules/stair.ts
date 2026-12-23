// The old stair down to the queen's hall, on maps that are not this feature's: the mine's fifth floor, where it lies under the last mage's
// seal, and the mountain, where a boulder lay on it. `descentStands` puts it there (see src/game/area.ts for exits and props).
import { TILE, type Area, type Exit, type Prop } from '../../../game/area';
import type { World } from '../../../game/world';
import { wayShines } from './reading';
import { SEAL, SEAL_USE } from './tables';

interface Spot { x: number; y: number }
const at = (tx: number, ty: number): Spot => ({ x: Math.round(tx * TILE), y: Math.round(ty * TILE) });

/** Where it leads: just inside the door of the queen's hall (features/queen/rules/hall.ts starts him there too). */
const TO = { area: 'hall', ...at(11, 12.3) } as const;
/** The stair on the mountain, west of the mine's mouth. Her hall lets him out in front of it (hall.ts has the place too). */
export const HATCH = at(12.1, 5);

/** Where the seal lies on its floor of the mine. */
export const sealAt = (floor: Area): Spot => ({ x: Math.round(floor.start.x + SEAL.tx * TILE), y: Math.round(floor.start.y + SEAL.ty * TILE) });
/** What the seal blocks, and the stair too until the dust has settled. */
const SHUT = { halfW: 26, up: 18, down: 18 } as const;
const picture = (id: string, p: Spot): Prop => ({ id, sprite: 'props/way-down.png', ...p, w: 60, h: 60, foot: { x: 30, y: 30 } });
/** The strip in the middle of it that goes down. */
const down = (id: string, p: Spot): Exit => ({ id, x0: p.x - 14, y0: p.y - 12, x1: p.x + 14, y1: p.y + 10, to: TO.area, at: { x: TO.x, y: TO.y }, dir: 'north' });

const standing = new WeakMap<Area, Map<string, Area>>();
function stand(area: Area, key: string, make: () => Area): Area {
  let byKey = standing.get(area);
  if (!byKey) { byKey = new Map(); standing.set(area, byKey); }
  let a = byKey.get(key);
  if (!a) byKey.set(key, a = make());
  return a;
}

/** The seal's floor and the mountain, with the way down on them: the seal to open while the light is on it, and the stair once it is open. */
export function descentStands(world: World, area: Area): Area {
  if (area.id === 'mine' && world.mine.floor === SEAL.floor) {
    const p = sealAt(area);
    if (wayShines(world)) return stand(area, 'shines', () => ({ ...area, props: [...area.props, { id: 'old-way', sprite: '', ...p, w: 0, h: 0, foot: { x: 0, y: 0 }, solid: SHUT, use: SEAL_USE }] }));
    if (world.descent.settles > 0) return stand(area, 'settles', () => ({ ...area, props: [...area.props, { ...picture('old-way', p), solid: SHUT }] }));
    if (world.descent.open) return stand(area, 'open', () => ({ ...area, props: [...area.props, picture('old-way', p)], exits: [...area.exits, down('old-way', p)] }));
  }
  if (area.id === 'mountain' && world.descent.open) {
    return stand(area, 'open', () => ({ ...area, props: [...area.props.filter(p => p.id !== 'rock-4'), picture('old-hatch', HATCH)], exits: [...area.exits, down('old-hatch', HATCH)] }));
  }
  return area;
}
