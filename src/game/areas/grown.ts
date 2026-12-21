// The town and the tower's hill as they stand in a World whose town is still growing (growth.ts): huts, building
// sites and stone houses in the places of the four homes, the plot and the travellers, the tower at the look its
// upgrades have earned, and the hill's wild patches. Plain readers over the fixed areas (town.ts, hill.ts): each
// state gives one Area object, kept, because the scene and the walkers compare areas by identity.
import { blob, TILE, type Area, type Exit, type Prop } from '../area';
import type { World } from '../world';
import { HOMES, newcomerRow, NEWCOMERS, POND, TOWER_LOOKS, WAYS, WILDS, type WildKind } from '../data/growth';
import type { Site, TownState } from '../growth';
import { hill } from './hill';
import { town } from './town';
import { must } from '../../must';

const at = (id: string, sprite: string, tx: number, ty: number, w: number, h: number, fx: number, fy: number, more: Partial<Prop> = {}): Prop =>
  ({ id, sprite: `props/${sprite}.png`, x: Math.round(tx * TILE), y: Math.round(ty * TILE), w, h, foot: { x: fx, y: fy }, ...more });

/** The empty plot, south-east of the square by the pond: where the newcomer builds. */
export const PLOT = { x: Math.round(34.2 * TILE), y: Math.round(18.6 * TILE) };
/** Where the two travellers wait on the square, and where the one who stayed stands by their building. */
const WAIT: Record<string, { tx: number; ty: number }> = { sela: { tx: 27.2, ty: 16.4 }, orrin: { tx: 28.8, ty: 16.2 } };
/** What using a traveller, and using the hot bath, is called as a prop's `use`. */
export const TRAVELLER_USE = 'traveller', BATHE_USE = 'bathe'; // (both are names of a use hint, useHint.ts)

/** The newcomers' buildings: their pictures' size, foot and blocked ground. */
const BUILT: Record<string, Pick<Prop, 'w' | 'h' | 'foot' | 'solid'>> = {
  bathhouse: { w: 174, h: 179, foot: { x: 86, y: 177 }, solid: { halfW: 75, up: 62, down: 0 } },
  waygate: { w: 112, h: 122, foot: { x: 55.5, y: 120 }, solid: { halfW: 52, up: 18, down: 2 } },
};
/** The bathhouse's pool, in front of its door and to the east. */
const POOL = { dx: 128, dy: 22 };

/** The town's own props that stand where the newcomer builds. */
const ON_PLOT = ['bush-3', 'flowers-10'];

/** Stacks of cut stone at a site's two front corners. */
const stacks = (id: string, x: number, y: number, halfW: number): Prop[] => [-1, 1].map(side =>
  ({ id: `stack-${id}-${side}`, sprite: 'props/stone-stack.png', x: x + side * (halfW - 14), y: y + 20, w: 58, h: 40, foot: { x: 29, y: 38 } }));

/** The part of a building that shows of it at this point: its walls so far, or the whole house. */
const look = (kind: string, site: { look: string }, whole: string): string => `props/${site.look === 'stone' ? whole : `walls-${kind}`}.png`;

function townNow(t: TownState): Area {
  const props: Prop[] = [];
  const inn = t.homes['inn'];
  for (const p of town.props) {
    // (what grew on the plot is dug up once somebody builds there)
    if (t.plot.who !== null && ON_PLOT.includes(p.id)) continue;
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
  const exits: Exit[] = [...town.exits], plot = t.plot, who = newcomerRow(plot.who);
  if (plot.look === 'waiting') {
    for (const n of NEWCOMERS) { const w = must(WAIT[n.id], n.id); props.push(at(n.id, n.id, w.tx, w.ty, 48, 48, 24, 43, { solid: { halfW: 8, up: 4, down: 2 }, use: TRAVELLER_USE })); }
  } else if (who && (plot.look === 'laid' || plot.look === 'stone')) {
    const b = must(BUILT[who.building], who.building), { x, y } = PLOT, up = plot.look === 'stone';
    props.push({ id: who.building, x, y, ...b, sprite: look(who.building, plot, who.building), course: up ? undefined : plot.raised });
    if (!up) props.push(...stacks(who.building, x, y, b.solid?.halfW ?? 60));
    props.push({ id: who.id, sprite: `props/${who.id}.png`, x: x - (b.solid?.halfW ?? 60) - 26, y: y + 8, w: 48, h: 48, foot: { x: 24, y: 43 }, solid: { halfW: 8, up: 4, down: 2 }, use: TRAVELLER_USE });
    if (up && who.building === 'bathhouse') {
      const fill = t.pool === 'hot' ? 'pool-hot' : t.pool === 'full' ? 'pool-full' : 'pool';
      props.push({ id: 'pool', sprite: `props/${fill}.png`, x: x + POOL.dx, y: y + POOL.dy, w: 104, h: 66, foot: { x: 51.5, y: 38 }, solid: { halfW: 48, up: 22, down: 22 }, ...(t.pool === 'hot' ? { use: BATHE_USE } : {}) });
    }
    if (up && who.building === 'waygate' && t.way) {
      const w = WAYS[t.way];
      exits.push({ id: 'way', x0: x - 20, y0: y + 2, x1: x + 20, y1: y + 14, to: w.to, at: { x: w.x * TILE, y: w.y * TILE }, dir: 'south' });
    }
  }
  return { ...town, props, exits };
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

/** How the tower looks from outside, by how many upgrades it has. */
export const towerLook = (built: number): string => must(TOWER_LOOKS.filter(l => built >= l.from).at(-1), 'a look for the tower').sprite;

function hillNow(cleared: readonly string[], built: number): Area {
  const sprite = towerLook(built), wild = (patch: string): boolean => !cleared.includes(patch), props: Prop[] = [];
  const own = must(hill.props.find(p => p.id === 'tower'), 'the tower');
  for (const p of hill.props) {
    if (p.id === 'tower') { props.push({ ...p, sprite: `props/${sprite}.png` }); continue; }
    const hung = HUNG[sprite]?.[p.id];
    if (hung) { props.push({ ...p, foot: { x: own.foot.x - hung[0], y: own.foot.y + 1 - hung[1] } }); continue; }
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
const DIRT = 1, WATER = 3; // places in area.ts's TERRAINS

const kept = new Map<string, Area>();
const keep = (key: string, make: () => Area): Area => { let a = kept.get(key); if (!a) { a = make(); kept.set(key, a); } return a; };

/** The town as it stands in this World. */
export function townHere(world: World): Area {
  const t = world.town;
  if (!t.growing) return town;
  const s = (x: Site): string => `${x.look}${x.raised}`;
  return keep(`town ${HOMES.map(h => s(must(t.homes[h.id], h.id))).join(' ')} ${t.plot.look}${t.plot.raised} ${t.plot.who} ${t.pool} ${t.way}`, () => townNow(t));
}
/** The tower's hill as it stands in this World. */
export function hillHere(world: World): Area {
  const t = world.town, built = world.tower.upgrades.built.length;
  if (!t.growing) return hill;
  return keep(`hill ${[...t.cleared].sort().join(' ')} ${towerLook(built)}`, () => hillNow(t.cleared, built));
}
