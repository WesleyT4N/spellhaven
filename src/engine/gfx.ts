// Low-level drawing helpers shared by the world and the HUD.
import { assetImage, drawable } from './assets';

/** The game screen in game pixels: 20 by 12 tiles of 32px, the size the art and the UI kit are drawn for. */
export const W = 640;
export const H = 384;
export const TILE = 32;

/**
 * The visible screen in game pixels. The height is always H; screens wider or narrower than 5:3 show more or
 * less of the world sideways (between 4:3 and 21:9) instead of black bars. `x` is where its left edge is on the
 * window's own screen: 0, but for as long as the asset lab gives the test ground a part of the screen (`within`).
 */
export const view = { x: 0, w: W, h: H };
export const MIN_ASPECT = 4 / 3, MAX_ASPECT = 21 / 9;
/** Size the view for a window shape. Returns true when it changed. */
export function setView(aspect: number): boolean {
  const a = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect));
  const w = 2 * Math.round((H * a) / 2);
  if (w === view.w) return false;
  view.w = w;
  return true;
}

/** Run something with only a part of the screen as the whole of it: what it lays out, draws and reads of the pointer is measured from that part's left edge. */
export function within(part: { x: number; w: number }, run: () => void): void {
  const { x, w } = view;
  view.x = part.x; view.w = part.w;
  try { run(); } finally { view.x = x; view.w = w; }
}

export type Ctx = CanvasRenderingContext2D;

/**
 * Draw a whole image asset with the art's top-left corner at (x, y). Missing assets draw nothing. An inked
 * sprite's outline lands one pixel outside that box.
 */
export function sprite(c: Ctx, path: string, x: number, y: number): void {
  const d = drawable(path);
  if (d) c.drawImage(d.img, Math.round(x) - d.pad, Math.round(y) - d.pad);
}

/** Draw a whole image asset with its middle at (x, y). */
export function spriteCentred(c: Ctx, path: string, x: number, y: number): void {
  const d = drawable(path);
  if (d) c.drawImage(d.img, Math.round(x - d.width / 2) - d.pad, Math.round(y - d.height / 2) - d.pad);
}

/**
 * Draw one cell of a sheet asset. An inked sheet's outlines stay inside each cell. `k` draws it larger or smaller
 * (nearest pixel, so at a size that is not a whole multiple some rows and columns of pixels come out a pixel wider, and
 * which ones can change from cell to cell with the graphics card: never for something that is animated).
 */
export function cell(c: Ctx, path: string, sx: number, sy: number, w: number, h: number, x: number, y: number, k = 1): void {
  const d = drawable(path);
  if (d) c.drawImage(d.img, sx + d.pad, sy + d.pad, w, h, Math.round(x), Math.round(y), Math.round(w * k), Math.round(h * k));
}

export interface Slice { left: number; top: number; right: number; bottom: number }

/** Draw a 9-slice image stretched to w by h: corners keep their size, edges and the middle stretch. */
export function nineSlice(c: Ctx, path: string, s: Slice, x: number, y: number, w: number, h: number): void {
  const img = assetImage(path);
  if (!img) return;
  const iw = img.width, ih = img.height;
  // a piece asked for at its own size (a slot, a ring at rest) is the picture as it is: one call, not nine
  if (w === iw && h === ih) { c.drawImage(img, x, y); return; }
  // three columns and three rows, with no lists made: this runs for every panel on screen, every frame
  for (let r = 0; r < 3; r++) {
    const sy = r === 0 ? 0 : r === 1 ? s.top : ih - s.bottom, sh = (r === 0 ? s.top : r === 1 ? ih - s.bottom : ih) - sy;
    const dy = r === 0 ? y : r === 1 ? y + s.top : y + h - s.bottom, dh = (r === 0 ? y + s.top : r === 1 ? y + h - s.bottom : y + h) - dy;
    if (sh <= 0 || dh <= 0) continue;
    for (let q = 0; q < 3; q++) {
      const sx = q === 0 ? 0 : q === 1 ? s.left : iw - s.right, sw = (q === 0 ? s.left : q === 1 ? iw - s.right : iw) - sx;
      const dx = q === 0 ? x : q === 1 ? x + s.left : x + w - s.right, dw = (q === 0 ? x + s.left : q === 1 ? x + w - s.right : x + w) - dx;
      if (sw > 0 && dw > 0) c.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
    }
  }
}
