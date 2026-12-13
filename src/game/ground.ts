// What the ground of an area looks like: which tile pictures each tile is drawn with, and the small details
// (flowers, pebbles, moss, leaves) scattered over it. Pure: it turns an Area's corner points into file names and
// positions, and the play scene draws them. Nothing here changes during play and nothing here affects the rules.
//
// The art (assets/tiles/, built by scripts/tiles.py) has, for each terrain T that is not grass:
//   T.png       a 4x4 atlas blending T with grass. Tile index = NW*1 + NE*2 + SW*4 + SE*8 over the corners that
//               count as T.
//   T-over.png  the same tiles with the grass cut away, to lay over another terrain (dirt, cobble, water).
//   T-fill.png  a strip of plain tiles of T. They all join each other, and one is picked per tile by `spotHash`,
//               so open ground does not repeat. grass-fill.png is the same for grass.
import { cornerAt, spotHash, TILE, type Area, type Terrain } from './area';

/** One picture to draw for a tile: a 32px cell of a sheet under assets/. Layers are drawn in order. */
export interface GroundLayer { sheet: string; sx: number; sy: number }

/** How many plain tiles each terrain's fill strip holds (scripts/tiles.py makes them). */
export const FILLS: Readonly<Record<Terrain, number>> = { grass: 8, dirt: 5, cobble: 5, water: 4, forest: 6, planks: 0 };

/**
 * Which terrain lies on top where two meet in one tile: a later one is laid over an earlier one. Only the lowest
 * terrain in a tile is drawn blended with grass; the others go over it with their grass cut away. Forest floor
 * and planks have no cut-out sheet, which is why they are lowest.
 */
export const LAYER_ORDER: readonly Terrain[] = ['grass', 'planks', 'forest', 'dirt', 'cobble', 'water'];
/** The terrains with a cut-out sheet. */
const OVER: readonly Terrain[] = ['dirt', 'cobble', 'water'];
const rank = (t: Terrain): number => LAYER_ORDER.indexOf(t);

const fill = (t: Terrain, tx: number, ty: number): GroundLayer =>
  FILLS[t] > 0
    ? { sheet: `tiles/${t}-fill.png`, sx: Math.floor(spotHash(tx, ty, 3) * FILLS[t]) * TILE, sy: 0 }
    : { sheet: `tiles/${t}.png`, sx: 3 * TILE, sy: 3 * TILE };
const cell = (sheet: string, index: number): GroundLayer => ({ sheet, sx: (index % 4) * TILE, sy: Math.floor(index / 4) * TILE });

/** The four corner terrains of a tile: NW, NE, SW, SE. */
export const tileCorners = (a: Area, tx: number, ty: number): Terrain[] =>
  [cornerAt(a, tx, ty), cornerAt(a, tx + 1, ty), cornerAt(a, tx, ty + 1), cornerAt(a, tx + 1, ty + 1)];

/** The pictures a tile is drawn with, bottom first. */
export function groundLayers(a: Area, tx: number, ty: number): GroundLayer[] {
  const c = tileCorners(a, tx, ty);
  const present = LAYER_ORDER.filter(t => t !== 'grass' && c.includes(t));
  const out: GroundLayer[] = [];
  present.forEach((t, i) => {
    // the corners this layer covers: its own terrain and everything laid over it
    let mask = 0;
    c.forEach((k, n) => { if (rank(k) >= rank(t)) mask |= 1 << n; });
    if (mask === 15) { out.length = 0; out.push(fill(t, tx, ty)); }
    else if (i === 0) out.push(cell(`tiles/${t}.png`, mask));
    else if (OVER.includes(t)) out.push(cell(`tiles/${t}-over.png`, mask));
    else { out.length = 0; out.push(cell(`tiles/${t}.png`, mask)); } // forest floor over planks: no map does this, and it draws as forest in grass
  });
  if (!out.length) out.push(fill('grass', tx, ty));
  return out;
}

/** A small detail lying on the ground. (x, y) is where its middle goes, in map pixels. */
export interface Decal { sprite: string; x: number; y: number }

/** What may lie on each terrain, and on what share of its plain tiles. */
const DECALS: Readonly<Partial<Record<Terrain, ReadonlyArray<readonly [string, number]>>>> = {
  grass: [['tuft', 0.05], ['daisies', 0.035], ['pebbles', 0.02]],
  dirt: [['pebbles', 0.06], ['twigs', 0.03], ['tuft', 0.03]],
  cobble: [['moss', 0.05]],
  forest: [['leaves', 0.035], ['mushrooms', 0.03], ['twigs', 0.04]],
  water: [['lilypad', 0.05]],
};

/**
 * The detail on a tile, if it has one. Only tiles of a single terrain get one, so nothing sits across a border,
 * and it is always the same one in the same place for the same area.
 */
export function decalAt(a: Area, tx: number, ty: number): Decal | null {
  const c = tileCorners(a, tx, ty);
  if (c.some(t => t !== c[0])) return null;
  let roll = spotHash(tx, ty, 41 + a.cols);
  for (const [name, share] of DECALS[c[0]] ?? []) {
    if (roll < share) {
      return { sprite: `decals/${name}.png`, x: tx * TILE + 6 + Math.floor(spotHash(tx, ty, 43) * 20), y: ty * TILE + 6 + Math.floor(spotHash(tx, ty, 47) * 20) };
    }
    roll -= share;
  }
  return null;
}
