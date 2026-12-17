// How the garden looks: the soil of each plot, drawn on the ground under everything that stands on it, dark while
// it is watered, and what grows on it as a prop of its own, so it is drawn in step with the props and the mage can
// walk behind it. It reads the World and holds no state.
import { cell, type Ctx } from '../engine/gfx';
import { TILE, type Prop } from '../game/area';
import { cropSprite, plotCentre, plotsIn, soilJoins } from '../game/garden';
import type { World } from '../game/world';

/**
 * The soil sheets, dry and watered: 16 cells of one tile each, one for every way a plot can have neighbours
 * (`soilJoins`). Toward a neighbour the soil runs to the edge, so plots side by side make one bed.
 */
export const PLOT_SPRITES = { dry: 'props/plot-soil.png', wet: 'props/plot-soil-wet.png' } as const;

/**
 * The soil of every plot in an area, in map pixels: the garden's, and the props painted into the ground (Tobin's
 * plots, whose soil is the same sheet), given with the sprite each shows now. Each picks the cell for the plots
 * around it, the garden's and Tobin's together.
 */
export function drawPlots(c: Ctx, world: World, area: string, ground: ReadonlyArray<{ prop: Prop; sprite: string }> = []): void {
  const soils: Array<{ tx: number; ty: number; sheet: string }> = [];
  for (const plot of plotsIn(world, area)) soils.push({ tx: plot.tx, ty: plot.ty, sheet: plot.watered ? PLOT_SPRITES.wet : PLOT_SPRITES.dry });
  for (const { prop, sprite } of ground) soils.push({ tx: Math.floor((prop.x - prop.foot.x) / TILE), ty: Math.floor((prop.y - prop.foot.y) / TILE), sheet: sprite });
  const tiles = new Set(soils.map(s => `${s.tx},${s.ty}`));
  for (const s of soils) cell(c, s.sheet, soilJoins(tiles, s.tx, s.ty) * TILE, 0, TILE, TILE, s.tx * TILE, s.ty * TILE);
}

/** What grows on the plots of an area, as props: each a 32 by 32 picture standing a little below the middle of its plot. */
export function cropProps(world: World, area: string): Prop[] {
  const out: Prop[] = [];
  for (const plot of plotsIn(world, area)) {
    const art = cropSprite(plot), at = plotCentre(plot);
    if (art) out.push({ id: `crop-${plot.tx}-${plot.ty}`, sprite: art, x: at.x, y: at.y + 7, w: 32, h: 32, foot: { x: 16, y: 27 } });
  }
  return out;
}
