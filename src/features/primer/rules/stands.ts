// What the casting lessons stand in the town: the boulder before the smithy and Old Fen's targets on the lawn. A plain reader
// over whatever town it is given: the same state on the same area gives the same Area.
import type { Area, Prop } from '../../../game/area';
import type { World } from '../../../game/world';
import { boulderHits, practiceOut } from './reading';
import { BOULDER_CRACKED, BOULDER_LOOK, BOULDER_PROP, TARGET_LOOKS, TARGETS, TOWN, type TargetRow } from './tables';

const boulder = (hits: number): Prop => ({ ...BOULDER_PROP, sprite: hits ? BOULDER_CRACKED : BOULDER_LOOK });

/** A target as it stands, or knocked down. */
export function targetProp(row: TargetRow, down: boolean): Prop {
  const look = row.shape === 'bolt' ? TARGET_LOOKS.bolt : TARGET_LOOKS.spray;
  const at = { id: row.id, x: row.x, y: row.y, w: look.w, h: look.h, foot: look.foot };
  // (down it has no `hit`, so no aim bends to it and no bolt meets it)
  return down ? { ...at, sprite: look.down } : { ...at, sprite: look.up, solid: look.solid, hit: look.hit };
}

const kept = new WeakMap<Area, Map<string, Area>>();
export function primerStands(world: World, area: Area): Area {
  if (area.id !== TOWN) return area;
  const hits = boulderHits(world), out = practiceOut(world);
  if (hits === null && !out) return area;
  const key = `${hits ?? '-'} ${out ? world.primer.down.map(d => (d ? 1 : 0)).join('') : ''}`;
  let byKey = kept.get(area);
  if (!byKey) { byKey = new Map(); kept.set(area, byKey); }
  let now = byKey.get(key);
  if (!now) {
    now = { ...area, props: [...area.props, ...(hits === null ? [] : [boulder(hits)]), ...(out ? TARGETS.map((t, i) => targetProp(t, (world.primer.down[i] ?? 0) !== 0)) : [])] };
    byKey.set(key, now);
  }
  return now;
}
