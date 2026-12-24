// What raising the tower stands on the game's areas: the four rune stones and the plans round the tower on its hill,
// and the ruin the room inside is until the home is raised. Plain readers over whatever area they are given: the same
// state on the same area gives the same Area.
import { TILE, type Area, type Prop } from '../../../game/area';
import { HOME_FLOOR } from '../../../game/areas/floors';
import { ROOM } from '../../../game/areas/room';
import { AreaVariants } from '../../../game/areaVariants';
import type { World } from '../../../game/world';
import { must } from '../../../must';
import { asks, awake, isLit, lightReady, nextFloor } from './reading';
import { PLANS, PLANS_USE, STONES } from './tables';

const PREFIX = 'tower-stone-';
export const stoneId = (i: number): string => `${PREFIX}${i}`;
/** Which stone a prop is, or null. */
export const stoneOf = (prop: string): number | null => { const n = prop.startsWith(PREFIX) ? Number(prop.slice(PREFIX.length)) : NaN; return STONES[n] ? n : null; };
/** Where a stone stands, in map pixels. */
export const stoneAt = (i: number): { x: number; y: number } => { const s = must(STONES[i], 'a rune stone'); return { x: Math.round(s.tx * TILE), y: Math.round(s.ty * TILE) }; };

/** A stone's picture: grown over while it sleeps, its rune showing once it wakes, and burning while it is lit. */
function stoneSprite(world: World, i: number): string {
  if (!awake(world)) return 'props/tower-stone.png';
  const el = asks(world, i);
  return `props/tower-stone-${el}${isLit(world, i) ? '-lit' : ''}.png`;
}

function onHill(world: World, area: Area): Area {
  const next = nextFloor(world), props: Prop[] = STONES.map((_, i) => ({
    id: stoneId(i), sprite: stoneSprite(world, i), ...stoneAt(i), w: 44, h: 58, foot: { x: 22, y: 54 },
    solid: { halfW: 15, up: 10, down: 2 }, hit: { halfW: 20, up: 20, down: 8 },
  }));
  // (the home is raised from what lies about: no plans are drawn up for it)
  if (next && next.items.length) {
    const stocked = world.floors.stocked, at = { x: Math.round(PLANS.tx * TILE), y: Math.round(PLANS.ty * TILE) };
    props.push(stocked
      ? { id: 'plans', sprite: 'props/stone-stack.png', ...at, w: 58, h: 40, foot: { x: 29, y: 38 }, solid: { halfW: 24, up: 12, down: 1 } }
      : { id: 'plans', sprite: 'props/tower-plans.png', ...at, w: 44, h: 50, foot: { x: 22, y: 47 }, solid: { halfW: 17, up: 5, down: 1 }, use: PLANS_USE });
  }
  return { ...area, props: [...area.props, ...props] };
}

/** What of the room is left in the ruin. The rest of its furniture comes with the home. */
const LEFT = new Set(['bed', 'bench', 'mat']);
const fallen = (n: number, sprite: string, x: number, y: number, w: number, h: number, solid?: Prop['solid']): Prop =>
  ({ id: `ruin-${n}`, sprite: `props/${sprite}.png`, x, y, w, h, foot: { x: w / 2, y: h - 3 }, solid });
/** What has come down into the room, and what has grown up in it: clear of the door, the bed and the bench. */
const FALLEN: readonly Prop[] = [
  fallen(1, 'rubble', ROOM.x0 + 56, ROOM.y0 + 24, 60, 44, { halfW: 26, up: 12, down: 1 }),
  fallen(2, 'rubble', ROOM.x1 - 34, ROOM.y0 + 46, 60, 44, { halfW: 26, up: 14, down: 1 }),
  fallen(3, 'weeds-1', ROOM.x0 + 30, ROOM.y1 - 14, 48, 40),
  fallen(4, 'weeds-2', ROOM.x1 - 86, ROOM.y0 + 36, 48, 40),
];

function ruin(area: Area): Area {
  const props: Prop[] = [];
  for (const p of area.props) {
    if (p.id === 'room') props.push({ ...p, sprite: 'props/tower-room-ruin.png' });
    // (nobody lights the hearth of a ruin, and its fire goes by its name)
    else if (p.id === 'fireplace') props.push({ ...p, id: 'cold-hearth' });
    else if (LEFT.has(p.id) || p.id.startsWith('edge-')) props.push(p);
  }
  return { ...area, props: [...props, ...FALLEN] };
}

const hills = new AreaVariants(), ruins = new AreaVariants();

/** An area with what raising the tower stands on it in this World. */
export function raisingStands(world: World, area: Area): Area {
  const f = world.floors;
  if (area.id === HOME_FLOOR) return f.ruined && f.up === 0 ? ruins.on(area).known() ?? ruins.keep(ruin(area)) : area;
  if (area.id !== 'hill') return area;
  // (a tower that never was a ruin gets its stones once the spire can be lit)
  if (!f.ruined && !f.light && !lightReady(world)) return area;
  // (with the attacks over the stones have done their work, and are carried down to the square: features/supper/)
  if (f.light && world.defense.over) return area;
  hills.on(area).by(f.up).by(f.layers).by(f.stocked).by(awake(world)).by(f.light);
  for (let i = 0; i < STONES.length; i++) hills.by(asks(world, i)).by(isLit(world, i));
  return hills.known() ?? hills.keep(onHill(world, area));
}
