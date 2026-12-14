// Low-level drawing helpers shared by the world and the HUD.
import { assetImage, drawable } from './assets';

/** The game screen in game pixels: 20 by 12 tiles of 32px, the size the art and the UI kit are drawn for. */
export const W = 640;
export const H = 384;
export const TILE = 32;

/**
 * The visible screen in game pixels. The height is always H; screens wider or narrower than 5:3 show more or
 * less of the world sideways (between 4:3 and 21:9) instead of black bars.
 */
export const view = { w: W, h: H };
export const MIN_ASPECT = 4 / 3, MAX_ASPECT = 21 / 9;
/** Size the view for a window shape. Returns true when it changed. */
export function setView(aspect: number): boolean {
  const a = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect));
  const w = 2 * Math.round((H * a) / 2);
  if (w === view.w) return false;
  view.w = w;
  return true;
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

/** Draw one cell of a sheet asset. An inked sheet's outlines stay inside each cell. */
export function cell(c: Ctx, path: string, sx: number, sy: number, w: number, h: number, x: number, y: number): void {
  const d = drawable(path);
  if (d) c.drawImage(d.img, sx + d.pad, sy + d.pad, w, h, Math.round(x), Math.round(y), w, h);
}

export interface Slice { left: number; top: number; right: number; bottom: number }

/** Draw a 9-slice image stretched to w by h: corners keep their size, edges and the middle stretch. */
export function nineSlice(c: Ctx, path: string, s: Slice, x: number, y: number, w: number, h: number): void {
  const img = assetImage(path);
  if (!img) return;
  const iw = img.width, ih = img.height;
  const xs = [0, s.left, iw - s.right, iw], ys = [0, s.top, ih - s.bottom, ih];
  const dx = [x, x + s.left, x + w - s.right, x + w], dy = [y, y + s.top, y + h - s.bottom, y + h];
  for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) {
    const sw = xs[q + 1] - xs[q], sh = ys[r + 1] - ys[r], dw = dx[q + 1] - dx[q], dh = dy[r + 1] - dy[r];
    if (sw > 0 && sh > 0 && dw > 0 && dh > 0) c.drawImage(img, xs[q], ys[r], sw, sh, dx[q], dy[r], dw, dh);
  }
}
