// How the garden looks: the soil of each plot, drawn on the ground under everything that stands on it, dark while
// it is watered, and what grows on it as a prop of its own, so it is drawn in step with the props and the mage can
// walk behind it. It reads the World and holds no state.
import { sprite, type Ctx } from '../engine/gfx';
import { TILE, type Prop } from '../game/area';
import { cropSprite, plotCentre, plotsIn } from '../game/garden';
import type { World } from '../game/world';

/** The soil pictures, one tile each. */
export const PLOT_SPRITES = { dry: 'props/plot-soil.png', wet: 'props/plot-soil-wet.png' } as const;

/**
 * The soil of every plot in an area, in map pixels: the garden's, and the props painted into the ground (Tobin's
 * plots, whose soil is the same picture), given with the sprite each shows now.
 */
export function drawPlots(c: Ctx, world: World, area: string, ground: ReadonlyArray<{ prop: Prop; sprite: string }> = []): void {
  for (const plot of plotsIn(world, area)) sprite(c, plot.watered ? PLOT_SPRITES.wet : PLOT_SPRITES.dry, plot.tx * TILE, plot.ty * TILE);
  for (const { prop, sprite: path } of ground) sprite(c, path, prop.x - prop.foot.x, prop.y - prop.foot.y);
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
