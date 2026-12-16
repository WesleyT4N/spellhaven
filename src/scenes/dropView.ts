// Drops on the stage: every piece lying on the ground or flying to the mage (drops.ts), drawn as its item's icon,
// twice its size, standing up as a small card with a soft round shadow on the ground under it. A piece at rest hovers a little,
// up and down, so it reads as something to pick up; a piece in the air is drawn at the height the rules give it.
// Looks only: where the pieces are and how high is the World's.
import { assetImage } from '../engine/assets';
import { itemRow } from '../game/data/items';
import { dropsIn, type Drop } from '../game/drops';
import type { World } from '../game/world';
import type { HdView } from './hdView';
import { kitSprite } from './ui';

/** How far a resting piece hovers up and down (pixels), how high it floats at the middle of that, and the steps of one hover. */
export const HOVER = 1.5, HOVER_MID = 2.5, HOVER_STEPS = 56;
/** A piece is its item's icon at this many times its size (the kit's item icons are about 9 pixels across, too small to see on the ground; the hotbar shows them at the same size). */
export const DROP_SCALE = 2;
/** The half width of a piece's shadow on the ground. */
const SHADOW_HALF_W = 7;

/** How high a piece is drawn above the ground this step. */
export function dropLift(d: Drop, step: number): number {
  if (d.flying > 0 || d.h > 0 || d.vh !== 0) return d.h;
  // pieces at rest hover out of step with each other, and ease up into their hover from the ground
  const into = Math.min(1, (d.t - d.bounces * 4) / 20);
  const k = Math.sin((step + d.id * 17) / HOVER_STEPS * Math.PI * 2);
  return Math.max(0, into) * (HOVER_MID + HOVER * k);
}

/** Each piece in the mage's area, as a card on the stage. */
export function drawDropsHd(v: HdView, world: World): void {
  for (const d of dropsIn(world, world.mage.area)) {
    if (d.t < 0) continue; // not out yet
    const row = itemRow(d.item);
    if (!row) continue;
    const img = assetImage(kitSprite(row.icon));
    if (!img) continue;
    const w = img.width * DROP_SCALE, h = img.height * DROP_SCALE, x = Math.round(d.x - w / 2), y = Math.round(d.y - h);
    v.drawn({ x, y, w, h }, d.y, g => { g.imageSmoothingEnabled = false; g.drawImage(img, x, y, w, h); }, { lift: dropLift(d, world.step), blob: d.flying > 0 ? undefined : SHADOW_HALF_W });
  }
}
