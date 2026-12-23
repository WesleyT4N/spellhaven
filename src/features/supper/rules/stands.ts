// What supper stands on the square: the long table, and round it the four stones that fed the shield, now lanterns. What else
// waits on the square is moved aside while they are there. A plain reader over whatever town it is given: the same state on the
// same area gives the same Area.
import type { Area, Prop } from '../../../game/area';
import type { World } from '../../../game/world';
import { SQUARE } from './reading';
import { ASIDE, LAMPS, PIECES, SUPPER_USE, TABLE, TABLE_SIZE, TABLE_SPRITE } from './tables';

export const TABLE_ID = 'supper-table';
const LAMP = 'supper-lamp-';
export const lampId = (i: number): string => `${LAMP}${i}`;
/** Which lantern a prop is, or null. */
export const lampOf = (prop: string): number | null => { const n = prop.startsWith(LAMP) ? Number(prop.slice(LAMP.length)) : NaN; return LAMPS[n] ? n : null; };

/** The pieces in the order they come (PIECES of them). The table can be sat down at while they wait for him. */
export const piecesOf = (lit: readonly boolean[], sits: boolean): Prop[] => [
  { id: TABLE_ID, sprite: TABLE_SPRITE, ...TABLE, ...TABLE_SIZE, ...(sits ? { use: SUPPER_USE } : {}) },
  ...LAMPS.map((l, i): Prop => ({
    id: lampId(i), sprite: `props/tower-stone-${l.element}${lit[i] ? '-lit' : ''}.png`, x: l.x, y: l.y, w: 44, h: 58, foot: { x: 22, y: 54 },
    solid: { halfW: 15, up: 10, down: 2 }, hit: { halfW: 20, up: 20, down: 8 },
  })),
];

const kept = new WeakMap<Area, Map<string, Area>>();
export function supperStands(world: World, area: Area): Area {
  const s = world.supper;
  if (area.id !== SQUARE || !s.pieces) return area;
  const sits = s.phase === 'on' && s.pieces >= PIECES, key = `${s.pieces} ${sits} ${s.lit.map(Number).join('')}`;
  let byKey = kept.get(area);
  if (!byKey) { byKey = new Map(); kept.set(area, byKey); }
  let out = byKey.get(key);
  if (!out) {
    out = { ...area, props: [...area.props.map(p => { const to = ASIDE[p.id]; return to ? { ...p, ...to } : p; }), ...piecesOf(s.lit, sits).slice(0, s.pieces)] };
    byKey.set(key, out);
  }
  return out;
}
