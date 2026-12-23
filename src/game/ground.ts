// What the ground of an area looks like: which tile pictures each tile is drawn with, and the small details
// (flowers, pebbles, moss, leaves) scattered over it. Pure: it turns an Area's corner points into file names and
// positions, and the play scene draws them. Nothing here changes during play and nothing here affects the rules.
//
// The art (assets/tiles/, built by scripts/tiles.py) has, for each terrain T that is not grass:
//   T.png       a 4x4 atlas blending T with grass. Tile index = NW*1 + NE*2 + SW*4 + SE*8 over the corners that
//               count as T.
//   T-over.png  the same tiles with the grass cut away, to lay over another terrain (sand, dirt, cobble, water).
//   T-fill.png  a strip of plain tiles of T. They all join each other, and one is picked per tile by `spotHash`,
//               so open ground does not repeat. grass-fill.png is the same for grass.
// stone has a plain tile and an atlas with grass but no cut-out sheet. cave.png is the mine's walls: cave rock
// meeting the stone floor, its index counting the corners that are ROCK; rock is drawn nowhere else.
// shore.png is one more atlas: the sea meeting the beach's sand with no grass between. Its tile index counts the
// corners that are WATER. shore-waves.png holds the waves that move on it: twelve see-through atlases laid out the
// same way, one under the other, and `waveLayer` picks the cell for a tile and a moment.
// The cobbles have one plain tile, all grey, and cobble-stones.png holds each of its stones in cream: which stones
// of which tile are cream is picked here (`stonesAt`), so the paving has no repeating pattern of cream stones.
import stoneData from '../../assets/tiles/cobble-stones.json';
import { cornerAt, spotHash, TERRAINS, TILE, type Area, type Terrain } from './area';
import { must } from '../must';

/** One picture to draw for a tile: a 32px cell of a sheet under assets/. Layers are drawn in order. */
export interface GroundLayer { sheet: string; sx: number; sy: number }

/** How many plain tiles each terrain's fill strip holds (scripts/tiles.py makes them). */
export const FILLS: Readonly<Record<Terrain, number>> = { grass: 8, dirt: 5, cobble: 1, water: 4, forest: 6, planks: 0, sand: 6, stone: 1, rock: 0, gap: 0 };

/**
 * Which terrain lies on top where two meet in one tile: a later one is laid over an earlier one. Only the lowest
 * terrain in a tile is drawn blended with grass; the others go over it with their grass cut away. Forest floor,
 * planks and stone have no cut-out sheet, which is why they are lowest. The mine's cave rock is not here: it only
 * ever meets stone, and such a tile has its own picture (`caveCell`).
 */
export const LAYER_ORDER: readonly Terrain[] = ['grass', 'planks', 'forest', 'stone', 'sand', 'dirt', 'cobble', 'water'];
/** The terrains with a cut-out sheet. */
const OVER: readonly Terrain[] = ['sand', 'dirt', 'cobble', 'water'];
const rank = (t: Terrain): number => LAYER_ORDER.indexOf(t);

const fill = (t: Terrain, tx: number, ty: number): GroundLayer =>
  FILLS[t] > 0
    ? { sheet: `tiles/${t}-fill.png`, sx: Math.floor(spotHash(tx, ty, 3) * FILLS[t]) * TILE, sy: 0 }
    : { sheet: `tiles/${t}.png`, sx: 3 * TILE, sy: 3 * TILE };
const cell = (sheet: string, index: number): GroundLayer => ({ sheet, sx: (index % 4) * TILE, sy: Math.floor(index / 4) * TILE });

/** What a corner is drawn as: a gap has a picture of its own laid over it (features/descent/), on the stone it is a hole in. */
const drawnAt = (a: Area, cx: number, cy: number): Terrain => { const t = cornerAt(a, cx, cy); return t === 'gap' ? 'stone' : t; };
/** The four corner terrains of a tile as they are drawn: NW, NE, SW, SE. */
export const tileCorners = (a: Area, tx: number, ty: number): [Terrain, Terrain, Terrain, Terrain] =>
  [drawnAt(a, tx, ty), drawnAt(a, tx + 1, ty), drawnAt(a, tx, ty + 1), drawnAt(a, tx + 1, ty + 1)];

/**
 * The shore: a tile whose corners are only sand and water, with both. Its cell in shore.png (and in each frame of
 * shore-waves.png) counts the corners that are WATER. Null for every other tile.
 */
export function shoreCell(a: Area, tx: number, ty: number): number | null {
  const c = tileCorners(a, tx, ty);
  if (!c.every(t => t === 'sand' || t === 'water') || !c.includes('sand') || !c.includes('water')) return null;
  let wet = 0;
  c.forEach((k, n) => { if (k === 'water') wet |= 1 << n; });
  return wet;
}

/**
 * The mine's walls: a tile whose corners are only stone floor and cave rock, with some rock. Its cell in cave.png
 * counts the corners that are ROCK (15 is solid rock). Null for every other tile.
 */
export function caveCell(a: Area, tx: number, ty: number): number | null {
  const c = tileCorners(a, tx, ty);
  if (!c.every(t => t === 'stone' || t === 'rock') || !c.includes('rock')) return null;
  let rock = 0;
  c.forEach((k, n) => { if (k === 'rock') rock |= 1 << n; });
  return rock;
}

/** How many frames the waves on the shore have (scripts/tiles.py draws them, one atlas under the other), and how fast they play. */
export const WAVES = { sheet: 'tiles/shore-waves.png', frames: 12, fps: 5 };
/** The waves' picture for a shore tile `t` steps in (60 steps are a second): a cell to lay over the tile, or null if it is not a shore tile. */
export function waveLayer(a: Area, tx: number, ty: number, t: number): GroundLayer | null {
  const wet = shoreCell(a, tx, ty);
  if (wet === null) return null;
  const f = Math.floor(t * WAVES.fps / 60) % WAVES.frames;
  return { sheet: WAVES.sheet, sx: (wet % 4) * TILE, sy: (f * 4 + Math.floor(wet / 4)) * TILE };
}

/** The pictures a tile is drawn with, bottom first. */
export function groundLayers(a: Area, tx: number, ty: number): GroundLayer[] {
  const c = tileCorners(a, tx, ty);
  // the shore: a tile that is only sand and water has its own picture, with foam along the line
  const wet = shoreCell(a, tx, ty);
  if (wet !== null) return [cell('tiles/shore.png', wet)];
  // the mine's walls: stone floor and cave rock have their own sheet, with no grass between
  const rock = caveCell(a, tx, ty);
  if (rock !== null) return [cell('tiles/cave.png', rock)];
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

const SAND = TERRAINS.indexOf('sand'), ROCK = TERRAINS.indexOf('rock');

/** A small detail lying on the ground. (x, y) is where its middle goes, in map pixels. */
export interface Decal { sprite: string; x: number; y: number }

/** What may lie on each terrain, and on what share of its plain tiles. */
const DECALS: Readonly<Partial<Record<Terrain, ReadonlyArray<readonly [string, number]>>>> = {
  grass: [['tuft', 0.06], ['daisies', 0.035], ['buttercups', 0.03], ['pebbles', 0.02]],
  dirt: [['pebbles', 0.06], ['twigs', 0.03], ['tuft', 0.03]],
  cobble: [['moss', 0.05]],
  forest: [['leaves', 0.035], ['mushrooms', 0.03], ['twigs', 0.04]],
  water: [['lilypad', 0.05]],
  sand: [['pebbles', 0.03], ['starfish', 0.015], ['seaweed', 0.02]],  // no loose shells: they would look like something to pick up
};

/**
 * The detail on a tile, if it has one. Only tiles of a single terrain get one, so nothing sits across a border,
 * and it is always the same one in the same place for the same area.
 */
export function decalAt(a: Area, tx: number, ty: number): Decal | null {
  const c = tileCorners(a, tx, ty);
  if (c.some(t => t !== c[0])) return null;
  if (c[0] === 'water' && (a.corners.includes(SAND) || a.corners.includes(ROCK))) return null; // lily pads grow on ponds, not on the sea nor in a cave: an area with a beach or with cave rock has none
  let roll = spotHash(tx, ty, 41 + a.cols);
  for (const [name, share] of DECALS[c[0]] ?? []) {
    if (roll < share) {
      return { sprite: `decals/${name}.png`, x: tx * TILE + 6 + Math.floor(spotHash(tx, ty, 43) * 20), y: ty * TILE + 6 + Math.floor(spotHash(tx, ty, 47) * 20) };
    }
    roll -= share;
  }
  return null;
}

/** A piece of a sheet to draw at a spot: `sx`, `w`, `h` cut it from the sheet's top row, (x, y) is its top-left corner in map pixels. */
export interface GroundPiece { sheet: string; sx: number; w: number; h: number; x: number; y: number }

interface Stone { sx: number; w: number; h: number; dx: number; dy: number; over: Array<[number, number]> }
const STONES: readonly Stone[] = stoneData.stones.map(s => ({
  ...s, over: s.over.map(([ox, oy]): [number, number] => [must(ox, 'a stone tile x (cobble-stones.json)'), must(oy, 'a stone tile y (cobble-stones.json)')]),
}));
/** The share of paving stones that are cream. */
export const CREAM_SHARE = 0.17;

const allCobble = (a: Area, tx: number, ty: number): boolean => tileCorners(a, tx, ty).every(t => t === 'cobble');

/**
 * The cream stones of a tile: none unless it is plain cobble. Each stone of the tile is cream or not by the hash
 * of its tile and number. A stone that reaches into a neighbouring tile is only coloured when that tile is plain
 * cobble too, so no cream stone is cut off at the paving's edge or painted over the grass.
 */
export function stonesAt(a: Area, tx: number, ty: number): GroundPiece[] {
  if (!allCobble(a, tx, ty)) return [];
  const out: GroundPiece[] = [];
  STONES.forEach((s, i) => {
    if (spotHash(tx, ty, 61 + i) >= CREAM_SHARE || !s.over.every(([ox, oy]) => allCobble(a, tx + ox, ty + oy))) return;
    out.push({ sheet: 'tiles/cobble-stones.png', sx: s.sx, w: s.w, h: s.h, x: tx * TILE + s.dx, y: ty * TILE + s.dy });
  });
  return out;
}
