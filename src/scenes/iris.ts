// The circle that closes on the mage as he walks out of an area, and opens on him in the next one. Looks only:
// how far it has closed is read from the World's `crossing` count, and how far it has opened is the play scene's.
import type { Ctx } from '../engine/gfx';
import { CROSS_STEPS } from '../game/crossing';

/** How many steps the circle takes to open again after he arrives. */
export const IRIS_OPEN_STEPS = 38;
/** The circle stops at this radius for a moment, with only him in it, before it shuts (and after it first opens). */
const PEEK = 22;
/** Closing, as parts of the whole: shrinking to the peek until here, then holding, then shutting from here. */
const CLOSE = { shrunk: 0.58, shut: 0.8 };
/** Opening: popping out to the peek until here, holding, then growing from here. */
const OPEN = { popped: 0.16, grow: 0.36 };

const ease = (k: number): number => k * k * (3 - 2 * k);

/**
 * The circle's radius in game pixels, or null when the whole screen shows. `crossing` is the World's count of
 * steps left on the way through an exit, `opening` the steps left of the opening after it, `full` the radius
 * that just shows every corner of the screen, and `zoom` how much bigger than usual he is drawn (inside a room).
 */
export function irisRadius(crossing: number, opening: number, full: number, zoom = 1): number | null {
  const peek = PEEK * zoom;
  if (crossing > 0 && crossing <= CROSS_STEPS) { // more than that, and he is still on the exit's stairs
    const k = 1 - crossing / CROSS_STEPS;
    if (k < CLOSE.shrunk) return full + (peek - full) * ease(k / CLOSE.shrunk);
    return k < CLOSE.shut ? peek : peek * (1 - ease((k - CLOSE.shut) / (1 - CLOSE.shut)));
  }
  if (opening <= 0) return null;
  const k = 1 - opening / IRIS_OPEN_STEPS;
  if (k < OPEN.popped) return peek * ease(k / OPEN.popped);
  if (k < OPEN.grow) return peek;
  const g = (k - OPEN.grow) / (1 - OPEN.grow);
  return peek + (full - peek) * g * g;
}

/** The radius of a circle about (cx, cy) that reaches the furthest corner of a w by h screen. */
export const irisFull = (cx: number, cy: number, w: number, h: number): number => Math.hypot(Math.max(cx, w - cx), Math.max(cy, h - cy)) + 1;

/**
 * Black over the w by h screen but for a circle of radius r about (cx, cy). Drawn a row of game pixels at a
 * time, so its edge is as hard as the sprites' and not smoothed.
 */
export function drawIris(c: Ctx, cx: number, cy: number, r: number, w: number, h: number): void {
  c.fillStyle = '#000';
  if (r <= 0.5) { c.fillRect(0, 0, w, h); return; }
  const top = Math.max(0, Math.ceil(cy - r - 0.5)), bottom = Math.min(h, Math.floor(cy + r + 0.5));
  if (top >= bottom) { c.fillRect(0, 0, w, h); return; }
  if (top > 0) c.fillRect(0, 0, w, top);
  if (bottom < h) c.fillRect(0, bottom, w, h - bottom);
  for (let y = top; y < bottom; y++) {
    const dy = y + 0.5 - cy, half = Math.sqrt(Math.max(0, r * r - dy * dy));
    const x0 = Math.max(0, Math.min(w, Math.round(cx - half))), x1 = Math.max(0, Math.min(w, Math.round(cx + half)));
    if (x0 > 0) c.fillRect(0, y, x0, 1);
    if (x1 < w) c.fillRect(x1, y, w - x1, 1);
  }
}
