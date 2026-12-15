// How the garden looks: the soil of each plot, drawn on the ground under everything that stands on it, dark while
// it is watered, and what grows on it as a prop of its own, so it is drawn in step with the props and the mage can
// walk behind it. It reads the World and holds no state.
import { sprite, type Ctx } from '../engine/gfx';
import { TILE, type Prop } from '../game/area';
import { cropSprite, plotCentre, plotsIn } from '../game/garden';
import type { World } from '../game/world';

/** The soil pictures, one tile each. */
export const PLOT_SPRITES = { dry: 'props/plot-soil.png', wet: 'props/plot-soil-wet.png' } as const;

/** The soil of every plot in an area, in map pixels. */
export function drawPlots(c: Ctx, world: World, area: string): void {
  for (const plot of plotsIn(world, area)) sprite(c, plot.watered ? PLOT_SPRITES.wet : PLOT_SPRITES.dry, plot.tx * TILE, plot.ty * TILE);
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
