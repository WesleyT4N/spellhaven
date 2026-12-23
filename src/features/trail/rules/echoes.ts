// The last mage's old spells as they stand on the maps (tables.ts, trail.ts): `echoArea` is an area with a prop for each
// one standing there. The prop has no picture of its own (it is drawn out of toon particles, ../look/view.ts); it is
// what blocks the way and what a spell lands on. here.ts's `areaIn` puts them on every area it hands out, through the
// feature's content.ts, so this imports only maps and tables.
import { TILE, type Area, type Prop } from '../../../game/area';
import { ECHOES, type EchoRow } from './tables';
import type { World } from '../../../game/world';

/** What an old spell is called in the story's list of things over and done with (`world.story.done`), and as a prop. */
export const echoKey = (id: string): string => `echo:${id}`;
/** The old spell a prop is, or null. */
export const echoOf = (prop: string): EchoRow | null => ECHOES.find(e => echoKey(e.id) === prop) ?? null;
/** The mage has cast this one back: a lesson is undone, a seal mended. */
export const echoDone = (world: World, id: string): boolean => world.story.done.includes(echoKey(id));

/** Where an old spell stands in its area, in map pixels. */
export function echoAt(e: EchoRow, area: Area): { x: number; y: number } {
  const from = e.floor === undefined ? { x: 0, y: 0 } : area.start;
  return { x: Math.round(from.x + e.tx * TILE), y: Math.round(from.y + e.ty * TILE) };
}

/** It stands in this area: still running, or a mended seal that nobody has opened (features/descent/). */
const stands = (world: World, e: EchoRow, area: string): boolean =>
  e.area === area && (e.floor === undefined || e.floor === world.mine.floor) && (e.seal ? !world.descent.open : !echoDone(world, e.id));
/** The old spells standing in an area. */
export const echoesIn = (world: World, area: string): EchoRow[] => ECHOES.filter(e => stands(world, e, area));

const withEchoes = new WeakMap<Area, Map<number, Area>>();
/**
 * The area with its old spells standing on it. Kept per set of them, so the same ones give the same Area. The rules ask
 * for the area many times a step, so which ones stand is a number, a bit for each, and a list is made only for a new set.
 */
export function echoArea(world: World, base: Area): Area {
  let set = 0;
  for (let i = 0; i < ECHOES.length; i++) { const e = ECHOES[i]; if (e && stands(world, e, base.id)) set |= 1 << i; }
  if (!set) return base;
  let bySet = withEchoes.get(base);
  if (!bySet) { bySet = new Map(); withEchoes.set(base, bySet); }
  let area = bySet.get(set);
  if (!area) {
    const props = echoesIn(world, base.id).map((e): Prop => ({ id: echoKey(e.id), sprite: '', ...echoAt(e, base), w: 0, h: 0, foot: { x: 0, y: 0 }, solid: e.box, hit: e.box }));
    area = { ...base, props: [...base.props, ...props] };
    bySet.set(set, area);
  }
  return area;
}
