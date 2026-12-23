// The garden: growing herbs for the alchemy bench. The runes do the farm work.
//
// An earth spell makes a plot of every open tile of grass it covers on the tower's hill. A seed is sown in an empty
// plot with the interact key, a water spell waters the plots it covers, and each morning a crop that was watered
// the day before has grown a day (the garden keeps the day it last looked, so nothing has to tick while he is
// away). A day without water is a day it stands still; nothing dies. Once it has grown its row's days
// (data/crops.ts) the interact key harvests it, spilling the crop on the ground (drops.ts), and the plot is ready for the next seed.
//
// Water and earth together quicken a crop: earth on a sown plot that is already watered grows it a day there and
// then, once a day for each plot (`fed`), on top of the morning's growth.
//
// Spells reach the ground through the 'spell-cast' event, which says where a spray or a ring came down and how
// wide: this file only reads the step's events, so any spell that carries earth or water works, a wide one on
// several tiles at once.
import { cornerAt, exitAt, TILE, type Area } from './area';
import { steepIn } from './height';
import { countItem, heldItem, removeItem } from './bag';
import { CROPS, cropOfSeed, cropRow, type CropRow } from './data/crops';
import { findSpell } from './data/spells';
import type { Tag } from './effects';
import type { GameEvent } from './events';
import type { Intent } from './intent';
import { spill } from './drops';
import { rand } from './rng';
import { skillMore } from './skills';
import type { World } from './world';
import { builtArea } from './here';
import { must } from '../must';

/** What the interact key reports when it reaches a plot (the `use` of its 'interact' event). */
export const PLOT_USE = 'plot';
/** The areas where the ground can be made into plots: the tower's hill. */
export const GARDEN_AREAS: readonly string[] = ['hill'];
/** The most plots there can be at once. A placeholder. */
export const MAX_PLOTS = 12;

/** A tile of grass an earth spell has made into a plot. */
export interface Plot {
  area: string;
  tx: number; ty: number;
  /** What grows in it: a row id of data/crops.ts, or null while it is empty. */
  crop: string | null;
  /** Watered days the crop has grown. */
  growth: number;
  /** Watered today. The soil dries overnight. */
  watered: boolean;
  /** The day earth last landed on it watered and grew it a day there and then (missing: never). */
  fed?: number;
}
export interface GardenState {
  /** The plots made so far, by `area:tx,ty`. */
  plots: Record<string, Plot>;
  /** The day the plots were last brought up to: when the calendar is past it, a night has gone by. */
  day: number;
}
export const newGarden = (): GardenState => ({ plots: {}, day: 1 });

export const plotKey = (area: string, tx: number, ty: number): string => `${area}:${tx},${ty}`;
export const plotAt = (world: World, area: string, tx: number, ty: number): Plot | undefined => world.garden.plots[plotKey(area, tx, ty)];
/** The plots of one area. */
export const plotsIn = (world: World, area: string): Plot[] => Object.values(world.garden.plots).filter(p => p.area === area);
/**
 * Which sides of tile (tx, ty) touch another plot, as the soil sheet's cell: north 1, east 2, south 4, west 8.
 * `tiles` holds every plot tile of the area as `tx,ty` (the garden's and Tobin's alike), so beds side by side join.
 */
export function soilJoins(tiles: ReadonlySet<string>, tx: number, ty: number): number {
  return (tiles.has(`${tx},${ty - 1}`) ? 1 : 0) | (tiles.has(`${tx + 1},${ty}`) ? 2 : 0) | (tiles.has(`${tx},${ty + 1}`) ? 4 : 0) | (tiles.has(`${tx - 1},${ty}`) ? 8 : 0);
}
/** The middle of a plot, in map pixels. */
export const plotCentre = (p: { tx: number; ty: number }): { x: number; y: number } => ({ x: (p.tx + 0.5) * TILE, y: (p.ty + 0.5) * TILE });

/**
 * Can this tile be made into a plot? It must be open grass in a garden area: all four corners grass, nothing
 * standing on it or blocking any of it, no way out of the area across it, and no ledge's face in it.
 */
export function canPlot(area: Area, tx: number, ty: number): boolean {
  if (!GARDEN_AREAS.includes(area.id) || tx < 0 || ty < 0 || tx >= area.cols || ty >= area.rows) return false;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) if (cornerAt(area, tx + dx, ty + dy) !== 'grass') return false;
  const x0 = tx * TILE, y0 = ty * TILE, x1 = x0 + TILE, y1 = y0 + TILE;
  if (steepIn(area, x0, y0, x1, y1)) return false;
  for (const p of area.props) {
    if (p.x >= x0 && p.x < x1 && p.y >= y0 && p.y < y1) return false;
    const s = p.solid;
    if (s && p.x + s.halfW > x0 && p.x - s.halfW < x1 && p.y + s.down > y0 && p.y - s.up < y1) return false;
  }
  for (const e of area.exits) if (e.x1 >= x0 && e.x0 <= x1 && e.y1 >= y0 && e.y0 <= y1) return false;
  return !exitAt(area, x0 + TILE / 2, y0 + TILE / 2);
}

/** The crop growing in a plot, if one is. */
export const cropIn = (plot: Plot | undefined): CropRow | undefined => (plot?.crop ? cropRow(plot.crop) : undefined);
/** Can this plot be harvested? */
export const ripeCrop = (plot: Plot | undefined): boolean => { const row = cropIn(plot); return !!plot && !!row && plot.growth >= row.growDays; };

/** The seed an empty plot would be sown with: the one in his hand if he holds a seed, or else the first kind in the crop table he carries. */
export function seedToSow(world: World): CropRow | undefined {
  const held = cropOfSeed(heldItem(world) ?? '');
  if (held && countItem(world.bag, held.seed) > 0) return held;
  return CROPS.find(c => countItem(world.bag, c.seed) > 0);
}

/** What the interact key would do at a plot: sow it, harvest it, or nothing ('seeds', 'dry' and 'growing' say why not). */
export type PlotUse = 'sow' | 'harvest' | 'seeds' | 'dry' | 'growing';
export function plotUse(world: World, plot: Plot): PlotUse {
  if (!plot.crop) return seedToSow(world) ? 'sow' : 'seeds';
  if (ripeCrop(plot)) return 'harvest';
  return plot.watered ? 'growing' : 'dry';
}

/** The picture of what grows on a plot now, a path under assets/, or '' for none. The soil under it is the scene's to draw. */
export function cropSprite(plot: Plot): string {
  const row = cropIn(plot);
  return row ? row.sprites[Math.min(plot.growth, row.sprites.length - 1)] ?? '' : '';
}

/** Does this spell carry this tag? */
const carries = (spell: string, tag: Tag): boolean => !!findSpell(spell)?.effects.some(e => e.tag === tag);

/** The tiles a spell that came down at (x, y) covers: the one under its middle, and every tile whose middle is inside its circle. */
function tilesUnder(x: number, y: number, radius: number): Array<{ tx: number; ty: number }> {
  const centre = { tx: Math.floor(x / TILE), ty: Math.floor(y / TILE) }, out = [centre];
  for (let ty = Math.floor((y - radius) / TILE); ty <= Math.floor((y + radius) / TILE); ty++) {
    for (let tx = Math.floor((x - radius) / TILE); tx <= Math.floor((x + radius) / TILE); tx++) {
      if (tx === centre.tx && ty === centre.ty) continue;
      if (Math.hypot((tx + 0.5) * TILE - x, (ty + 0.5) * TILE - y) <= radius) out.push({ tx, ty });
    }
  }
  return out;
}

/** Called once per step by stepWorld, after stepGather: the morning's growth, spells coming down on the ground, and the interact key at a plot. */
export function stepGarden(world: World, _intent: Intent, events: GameEvent[]): void {
  const garden = world.garden, plots = garden.plots, here = world.mage.area;
  // a new morning: what was watered yesterday has grown a day, and every plot is dry again
  if (world.time.day > garden.day) {
    garden.day = world.time.day;
    for (const plot of Object.values(plots)) {
      const row = cropIn(plot);
      if (row && plot.watered && plot.growth < row.growDays) plot.growth++;
      plot.watered = false;
    }
  }
  // read only what was reported before this line: spill() below adds to the same list
  for (const e of events.slice()) {
    if (e.type === 'spell-cast' && e.at) {
      const earth = carries(e.spell, 'earth'), water = carries(e.spell, 'water');
      if (!earth && !water) continue;
      let full = false;
      for (const t of tilesUnder(e.at.x, e.at.y, e.at.radius)) {
        const key = plotKey(here, t.tx, t.ty), plot = plots[key], at = plotCentre(t);
        if (earth && !plot && canPlot(builtArea(world, here), t.tx, t.ty)) {
          if (Object.keys(plots).length >= MAX_PLOTS) { full = true; continue; }
          plots[key] = { area: here, tx: t.tx, ty: t.ty, crop: null, growth: 0, watered: water };
          events.push({ type: 'plot-made', tx: t.tx, ty: t.ty, ...at });
        } else if (water && plot && !plot.watered) {
          plot.watered = true;
          events.push({ type: 'plot-watered', tx: t.tx, ty: t.ty, ...at });
        }
        if (earth && plot && plot.watered && plot.fed !== world.time.day) {
          // earth on watered soil: the crop comes on a day now (a spell that carries both waters first, then feeds)
          const row = cropIn(plot);
          if (row && plot.growth < row.growDays) {
            plot.growth++;
            plot.fed = world.time.day;
            events.push({ type: 'plot-fed', tx: t.tx, ty: t.ty, crop: row.id, growth: plot.growth, ...at });
          }
        }
      }
      if (full) events.push({ type: 'plot-refused', reason: 'full' });
    } else if (e.type === 'interact' && e.use === PLOT_USE && e.target.kind === 'tile') {
      const plot = plots[plotKey(here, e.target.tx, e.target.ty)];
      if (!plot) continue;
      const use = plotUse(world, plot), at = plotCentre(plot);
      if (use === 'sow') {
        const row = must(seedToSow(world), 'a seed to sow');
        removeItem(world.bag, row.seed, 1);
        plot.crop = row.id; plot.growth = 0;
        events.push({ type: 'sown', tx: plot.tx, ty: plot.ty, crop: row.id, ...at });
      } else if (use === 'harvest') {
        const row = must(cropIn(plot), 'a crop to harvest');
        const count = row.min + Math.floor(rand(world.rng) * (row.max - row.min + 1)) + skillMore(world, 'harvest');
        plot.crop = null; plot.growth = 0;
        spill(world, events, row.item, count, at.x, at.y, world.mage);
        events.push({ type: 'harvested', tx: plot.tx, ty: plot.ty, crop: row.id, item: row.item, count, ...at });
      } else {
        events.push({ type: 'plot-refused', reason: use });
      }
    }
  }
}
