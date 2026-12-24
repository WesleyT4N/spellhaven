// The town and the tower's hill as they stand in a World whose town is still growing (town.ts): huts, building
// sites and stone houses in the places of the four homes, the load of stone, the travellers and what they build, the streets, lamps
// and market stall at the town's level, the tower at the look its
// upgrades have earned, and the hill's wild patches. Plain readers over the fixed areas (game/areas/town.ts, hill.ts): each
// state gives one Area object, kept, because the scene and the walkers compare areas by identity.
import { blob, TILE, type Area, type Exit, type Prop } from '../../../game/area';
import type { World } from '../../../game/world';
import { allBegun, begun, buildingsDue, streetLevel } from './levels';
import { HOMES, BATHE_USE, NEWCOMERS, POND, STONES_USE, STREETS, TOWER_LOOKS, TOWN_PLANS_USE, TRAVELLER_USE, WAYS, WILDS, type WildKind } from './tables';
import type { TownState } from './town';
import { floorsUp, roofShift } from '../../../game/areas/floors';
import { AreaVariants } from '../../../game/areaVariants';
import { hill } from '../../../game/areas/hill';
import { town } from '../../../game/areas/town';
import { must } from '../../../must';

const at = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, fx: number, fy: number, more: Partial<Prop> = {}): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: fx, y: fy }, ...more });

const spot = (tx: number, ty: number): { x: number; y: number } => ({ x: Math.round(tx * TILE), y: Math.round(ty * TILE) });
/** Where each newcomer builds: the baths south-east of the square by the pond, the gate below the road to the forest. */
export const SITES: Readonly<Record<string, { x: number; y: number }>> = { bathhouse: spot(34.2, 18.6), waygate: spot(43, 17) };
/** Where a load of stone is set down, and the town's plans stand until one comes: the south-east corner of the square. */
export const LOAD = spot(26.6, 17.4);
/** Where the two travellers wait on the square. */
const WAIT: Record<string, { tx: number; ty: number }> = { sela: { tx: 28.4, ty: 16.1 }, orrin: { tx: 30.8, ty: 15.8 } };

/** Is there a load of stone on the square: a level of the town's not yet spent, and a hut left to spend it on? */
export const stonesWait = (t: TownState): boolean => t.growing && buildingsDue(t) > 0 && HOMES.some(h => t.homes[h.id]?.look === 'hut');

/** Do the town's plans stand on the square: while there is something left to build, and no load of stone in their place? */
const plansStand = (t: TownState): boolean => t.growing && !stonesWait(t) && !allBegun(t);

/** The newcomers' buildings: their pictures' size, foot and blocked ground. */
const BUILT: Record<string, Pick<Prop, 'w' | 'h' | 'foot' | 'solid'>> = {
  bathhouse: { w: 174, h: 179, foot: { x: 86, y: 177 }, solid: { halfW: 75, up: 62, down: 0 } },
  waygate: { w: 112, h: 122, foot: { x: 55.5, y: 120 }, solid: { halfW: 52, up: 18, down: 2 } },
};
/** The bathhouse's pool, in front of its door and to the east. */
const POOL = { dx: 128, dy: 22 };

/** The town's own props that stand where the baths go. */
const ON_PLOT = ['bush-3', 'flowers-10'];

/** Stacks of cut stone at a site's two front corners. */
const stacks = (id: string, x: number, y: number, halfW: number): Prop[] => [-1, 1].map(side =>
  ({ id: `stack-${id}-${side}`, sprite: 'props/stone-stack.png', x: x + side * (halfW - 14), y: y + 20, w: 58, h: 40, foot: { x: 29, y: 38 } }));

/** The part of a building that shows of it at this point: its walls so far, or the whole house. */
const look = (kind: string, site: { look: string }, whole: string): string => `props/${site.look === 'stone' ? whole : `walls-${kind}`}.png`;

const DIRT = 1, COBBLE = 2, WATER = 3; // places in area.ts's TERRAINS

// --- the streets, by the town's level (tables.ts, STREETS) -----------------------------------------------------------

/** The roads' own lamps, dark until the town has them lit. The square's two always burn. */
const ROAD_LAMPS = ['lamp-4', 'lamp-5'];
const streetLamp = (id: string, tx: number, ty: number): Prop => at(id, 'lamp', tx, ty, 16, 75, 8, 73, { solid: { halfW: 4, up: 4, down: 1 } });
const flowerBed = (id: string, tx: number, ty: number): Prop => at(id, 'flowers', tx, ty, 24, 25, 12, 23);

/** What the town's better streets stand on it. */
const STREET_PROPS: ReadonlyArray<readonly [level: number, props: readonly Prop[]]> = [
  [STREETS.west, [streetLamp('street-lamp-west', 16.6, 12.8)]],
  [STREETS.east, [streetLamp('street-lamp-east', 39.6, 13.9)]],
  [STREETS.south, [streetLamp('street-lamp-south-1', 22.6, 20.6), streetLamp('street-lamp-south-2', 26, 22.6)]],
  [STREETS.flowers, [flowerBed('street-flowers-1', 17.9, 16.6), flowerBed('street-flowers-2', 31.3, 16.9), flowerBed('street-flowers-3', 26, 19.1), flowerBed('street-flowers-4', 22.4, 18.9), flowerBed('street-flowers-5', 17.4, 12.9)]],
];

/** The stretches of road that get cobbled, in tiles, each to the last house on it: the lane to Fen's, the road to the smithy, the road south, and the farm's path off it. */
const PAVED: ReadonlyArray<{ level: number; x0: number; y0: number; x1: number; y1: number }> = [
  { level: STREETS.west, x0: 11, y0: 10, x1: 19, y1: 17 },
  { level: STREETS.east, x0: 29, y0: 10, x1: 38, y1: 17 },
  { level: STREETS.south, x0: 21, y0: 17, x1: 27, y1: 25 }, { level: STREETS.south, x0: 16, y0: 22, x1: 24, y1: 26 },
];
/**
 * The town's ground with its roads cobbled as far as they are at this level: what was dirt there is cobble, so a road keeps its shape. Beyond
 * those stretches a road stays dirt, and there is still ground to dig a ditch across before every gate.
 */
function paved(level: number): Area['corners'] {
  const done = PAVED.filter(p => level >= p.level);
  if (!done.length) return town.corners;
  const across = town.cols + 1;
  return town.corners.map((ground, i) => (ground === DIRT && done.some(p => i % across >= p.x0 && i % across <= p.x1 && i >= p.y0 * across && i < (p.y1 + 1) * across) ? COBBLE : ground));
}
/** The store's stall, by the town's level. */
const stallNow = (level: number): string => (level >= STREETS.fine ? 'stall-fine' : level >= STREETS.stall ? 'stall' : 'stall-poor');

function townNow(t: TownState): Area {
  const level = streetLevel(t), props: Prop[] = STREET_PROPS.flatMap(([from, more]) => (level >= from ? more : []));
  const inn = t.homes['inn'];
  for (const p of town.props) {
    // (what grew there is dug up once the baths are begun)
    if (begun(t.newcomers['sela']) && ON_PLOT.includes(p.id)) continue;
    if (p.id === 'stall') { props.push({ ...p, sprite: `props/${stallNow(level)}.png` }); continue; }
    if (ROAD_LAMPS.includes(p.id) && level < STREETS.lamps) { props.push({ ...p, sprite: 'props/lamp-dark.png' }); continue; }
    const site = t.homes[p.id];
    if (site) {
      if (site.look === 'hut') props.push({ ...p, sprite: `props/hut-${p.id}.png`, w: 120, h: 166, foot: { x: 60, y: 164 }, solid: { halfW: 57, up: 52, down: 0 } });
      else {
        props.push({ ...p, sprite: look(p.id, site, `stone-${p.id}`), course: site.look === 'stone' ? undefined : site.raised });
        if (site.look === 'laid') props.push(...stacks(p.id, p.x, p.y, p.solid?.halfW ?? 60));
      }
    } else if (p.id === 'cat-roof' && inn && inn.look !== 'stone') {
      // the inn cat gets stuck on the hut's roof, or on what walls there are
      const up = inn.look === 'hut' ? 88 : must([9, 40, 65, 90][inn.raised], 'how high the walls stand');
      props.push({ ...p, x: must(town.props.find(q => q.id === 'inn'), 'the inn').x + 22, foot: { x: p.foot.x, y: 29 + up } });
    } else props.push(p);
  }
  if (stonesWait(t)) props.push({ id: 'stone-load', sprite: 'props/stone-stack.png', ...LOAD, w: 58, h: 40, foot: { x: 29, y: 38 }, solid: { halfW: 26, up: 14, down: 1 }, use: STONES_USE });
  else if (plansStand(t)) props.push({ id: 'town-plans', sprite: 'props/town-plans.png', ...LOAD, w: 44, h: 50, foot: { x: 22, y: 47 }, solid: { halfW: 17, up: 5, down: 1 }, use: TOWN_PLANS_USE });
  const exits: Exit[] = [...town.exits];
  for (const n of NEWCOMERS) {
    const site = must(t.newcomers[n.id], n.id), stands = { solid: { halfW: 8, up: 4, down: 2 }, use: TRAVELLER_USE };
    if (site.look === 'waiting') { const w = must(WAIT[n.id], n.id); props.push(at(n.id, n.id, w.tx, w.ty, 48, 48, 24, 43, stands)); }
    if (!begun(site)) continue;
    const b = must(BUILT[n.building], n.building), { x, y } = must(SITES[n.building], n.building), up = site.look === 'stone', halfW = b.solid?.halfW ?? 60;
    props.push({ id: n.building, x, y, ...b, sprite: look(n.building, site, n.building), course: up ? undefined : site.raised });
    if (!up) props.push(...stacks(n.building, x, y, halfW));
    props.push({ id: n.id, sprite: `props/${n.id}.png`, x: x - halfW - 26, y: y + 8, w: 48, h: 48, foot: { x: 24, y: 43 }, ...stands });
    if (up && n.building === 'bathhouse') {
      const fill = t.pool === 'hot' ? 'pool-hot' : t.pool === 'full' ? 'pool-full' : 'pool';
      props.push({ id: 'pool', sprite: `props/${fill}.png`, x: x + POOL.dx, y: y + POOL.dy, w: 104, h: 66, foot: { x: 51.5, y: 38 }, solid: { halfW: 48, up: 22, down: 22 }, ...(t.pool === 'hot' ? { use: BATHE_USE } : {}) });
    }
    if (up && n.building === 'waygate' && t.way) {
      const w = WAYS[t.way];
      exits.push({ id: 'way', x0: x - 20, y0: y + 2, x1: x + 20, y1: y + 14, to: w.to, at: { x: w.x * TILE, y: w.y * TILE }, dir: 'south' });
    }
  }
  return { ...town, corners: paved(level), props, exits };
}

/** How each wild thing stands: its picture, and the ground it blocks if it is something to walk round. Each has a box for spells bigger than itself. */
const WILD: Record<WildKind, (id: string, tx: number, ty: number, n: number) => Prop> = {
  brambles: (id, tx, ty) => at(id, 'brambles', tx, ty, 32, 34, 16, 31, { solid: { halfW: 13, up: 9, down: 1 }, hit: { halfW: 18, up: 16, down: 8 } }),
  weeds: (id, tx, ty, n) => at(id, `weeds-${n % 2 + 1}`, tx, ty, 48, 40, 24, 38, { hit: { halfW: 18, up: 14, down: 8 } }),
  rubble: (id, tx, ty) => at(id, 'rubble', tx, ty, 60, 44, 30, 41, { solid: { halfW: 26, up: 14, down: 1 }, hit: { halfW: 28, up: 18, down: 8 } }),
  spring: (id, tx, ty) => at(id, 'rock', tx, ty, 32, 32, 16, 27, { solid: { halfW: 13, up: 10, down: 1 }, hit: { halfW: 26, up: 22, down: 14 } }),
};
/** A wild piece's prop id, and the patch it is part of (null for a prop that is none). */
const wildId = (patch: string, i: number): string => `wild:${patch}:${i}`;
export const patchOf = (prop: string): string | null => /^wild:(.+):\d+$/.exec(prop)?.[1] ?? null;

/** What of the hill's own is not there, or is broken, until the patch beside it is cleared. */
const LOST: Record<string, { patch: string; sprite?: string }> = {
  'flowers-1': { patch: 'fallen' }, 'flowers-3': { patch: 'fallen' }, 'flowers-2': { patch: 'door-weeds' }, 'flowers-4': { patch: 'briars' },
  'flowers-5': { patch: POND }, 'flowers-6': { patch: 'garden-briars' },
  'lamp-1': { patch: 'fallen', sprite: 'lamp-dark' }, 'lamp-2': { patch: 'door-weeds', sprite: 'lamp-dark' },
  'fence-1': { patch: 'briars', sprite: 'fence-broken' }, 'fence-2': { patch: 'briars', sprite: 'fence-broken' }, 'fence-3': { patch: 'briars', sprite: 'fence-broken' },
};
/** Where an upgrade's piece hangs on the tower's lower looks (the sprite's top left corner on the tower's own), when that is not where it hangs on the finished one. */
const HUNG: Partial<Record<string, Record<string, readonly [number, number]>>> = {
  'tower-mended': { 'up-crystal': [80, 95], 'up-pot': [106, 131] },
  'tower-open': { 'up-crystal': [80, 92], 'up-pot': [112, 74] },
};
/** Where the crystal sits on the point of the finished spire, which is also where it rides up with one half raised. */
const SPIRE_CRYSTAL = [80, -3] as const;

/** How the tower looks from outside, by how many of its floors stand. */
export const towerLook = (up: number): string => must(TOWER_LOOKS[up], 'a look for the tower');

/** `shift` is how far its roof stands above (or below) its finished place while a floor is half raised. */
function hillNow(cleared: readonly string[], up: number, shift: number): Area {
  const sprite = towerLook(up), wild = (patch: string): boolean => !cleared.includes(patch), props: Prop[] = [];
  const own = must(hill.props.find(p => p.id === 'tower'), 'the tower');
  for (const p of hill.props) {
    if (p.id === 'tower') { props.push({ ...p, sprite: `props/${sprite}.png` }); continue; }
    const spire = up === 2 && shift !== 0, onRoof = up === 1 || (spire && p.id === 'up-crystal');
    const hung = spire && p.id === 'up-crystal' ? SPIRE_CRYSTAL : HUNG[sprite]?.[p.id];
    if (hung) { props.push({ ...p, foot: { x: own.foot.x - hung[0], y: own.foot.y + 1 - hung[1] + (onRoof ? shift : 0) } }); continue; }
    const lost = LOST[p.id];
    if (lost && wild(lost.patch)) { if (lost.sprite) props.push({ ...p, sprite: `props/${lost.sprite}.png` }); continue; }
    props.push(p);
  }
  let n = 0;
  for (const w of WILDS) if (wild(w.id)) w.pieces.forEach(([kind, tx, ty], i) => props.push(WILD[kind](wildId(w.id, i), tx, ty, n++)));
  if (!wild(POND)) return { ...hill, props };
  const dry: Area = { ...hill, corners: hill.corners.slice(), props };
  blob(dry, 'dirt', 8.6, 15.5, 2.1, 2.1);
  // (the blob's rim is uneven by its ground's kind, so whatever water it left goes too)
  for (let i = 0; i < dry.corners.length; i++) if (dry.corners[i] === WATER) dry.corners[i] = DIRT;
  return dry;
}

const towns = new AreaVariants(), hills = new AreaVariants();

/** The town as it stands in this World. */
export function townHere(world: World): Area {
  const t = world.town;
  if (!t.growing) return town;
  towns.on(town);
  for (const h of HOMES) { const s = must(t.homes[h.id], h.id); towns.by(s.look).by(s.raised); }
  for (const n of NEWCOMERS) { const s = must(t.newcomers[n.id], n.id); towns.by(s.look).by(s.raised); }
  const load = stonesWait(t);
  towns.by(load).by(!load && plansStand(t)).by(streetLevel(t)).by(t.pool).by(t.way);
  return towns.known() ?? towns.keep(townNow(t));
}
/** The tower's hill as it stands in this World. */
export function hillHere(world: World): Area {
  const t = world.town, f = world.floors;
  if (!t.growing) return hill;
  const up = f.ruined ? floorsUp(world) : TOWER_LOOKS.length - 1, shift = f.ruined ? roofShift(up, f.layers) : 0;
  hills.on(hill).by(up).by(shift);
  for (const patch of t.cleared) hills.by(patch);
  return hills.known() ?? hills.keep(hillNow(t.cleared, up, shift));
}
