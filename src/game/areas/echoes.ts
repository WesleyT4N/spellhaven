// The last mage's old spells as they stand on the maps (data/trail.ts, ../trail.ts): `echoArea` is an area with a prop
// for each one standing there. The prop has no picture of its own (the scene draws it out of toon particles,
// scenes/trailView.ts); it is what blocks the way and what a spell lands on. This sits among the maps because here.ts's
// `areaIn` hands out the area with them on it, and here.ts imports only maps and tables (tests/layers.ts).
import { TILE, type Area, type Prop } from '../area';
import { ECHOES, type EchoRow } from '../data/trail';
import type { World } from '../world';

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

/** The old spells standing in an area: the ones still running, and a mended seal. */
export const echoesIn = (world: World, area: string): EchoRow[] =>
  ECHOES.filter(e => e.area === area && (e.floor === undefined || e.floor === world.mine.floor) && (e.seal || !echoDone(world, e.id)));

const withEchoes = new WeakMap<Area, Map<string, Area>>();
/** The area with its old spells standing on it. Kept per set of them, so the same ones give the same Area. */
export function echoArea(world: World, base: Area): Area {
  const here = echoesIn(world, base.id);
  if (!here.length) return base;
  const key = here.map(e => e.id).join(',');
  let byKey = withEchoes.get(base);
  if (!byKey) { byKey = new Map(); withEchoes.set(base, byKey); }
  let area = byKey.get(key);
  if (!area) {
    const props = here.map((e): Prop => ({ id: echoKey(e.id), sprite: '', ...echoAt(e, base), w: 0, h: 0, foot: { x: 0, y: 0 }, solid: e.box, hit: e.box }));
    area = { ...base, props: [...base.props, ...props] };
    byKey.set(key, area);
  }
  return area;
}
