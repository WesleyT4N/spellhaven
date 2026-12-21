// Drawing the ground of an area. Apart from the waves on a shore (drawn over it each frame, see `waves`), the
// ground never changes during play (src/game/ground.ts works it out from the area alone), so it is drawn once, whole, onto a picture of its own the size of the area, and every frame after
// that copies the part the camera sees: one picture drawn a frame in place of several hundred tiles, and nothing
// worked out again. Looks only; nothing here is saved.
import { cell, spriteCentred, TILE, type Ctx } from '../engine/gfx';
import { wearing } from '../engine/assets';
import { areaH, areaW, type Area } from '../game/area';
import { decalAt, groundLayers, shoreCell, stonesAt, waveLayer } from '../game/ground';

/** The ground of tiles (tx0, ty0) to (tx1, ty1) of an area, in map pixels: each tile's layers, then the details. */
export function drawGroundTiles(c: Ctx, area: Area, tx0: number, ty0: number, tx1: number, ty1: number): void {
  const x0 = Math.max(0, tx0), x1 = Math.min(area.cols - 1, tx1), y0 = Math.max(0, ty0), y1 = Math.min(area.rows - 1, ty1);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    for (const l of groundLayers(area, tx, ty)) cell(c, l.sheet, l.sx, l.sy, TILE, TILE, tx * TILE, ty * TILE);
  }
  // which paving stones are cream, a tile further out because a stone may reach into the tile before it
  for (let ty = y0; ty <= Math.min(area.rows - 1, y1 + 1); ty++) for (let tx = x0; tx <= Math.min(area.cols - 1, x1 + 1); tx++) {
    for (const s of stonesAt(area, tx, ty)) cell(c, s.sheet, s.sx, 0, s.w, s.h, s.x, s.y);
  }
  // the small details go on afterwards, because one may reach over the edge of its tile (so look a tile further out)
  for (let ty = Math.max(0, y0 - 1); ty <= Math.min(area.rows - 1, y1 + 1); ty++) for (let tx = Math.max(0, x0 - 1); tx <= Math.min(area.cols - 1, x1 + 1); tx++) {
    const d = decalAt(area, tx, ty);
    if (d) spriteCentred(c, d.sprite, d.x, d.y);
  }
}

/**
 * The part of a `fullW` by `fullH` picture that a `w` by `h` window with its top-left corner at (x, y) shows, or
 * null when it shows none of it. A window may hang over the picture's edge (the tower's room is smaller than the
 * screen); only the part inside is copied.
 */
export function windowOn(fullW: number, fullH: number, x: number, y: number, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(fullW, Math.ceil(x + w)), y1 = Math.min(fullH, Math.ceil(y + h));
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** One area's ground, kept as a picture. It holds one area at a time: walking into another draws that one afresh. */
export class GroundCache {
  private canvas: HTMLCanvasElement | null = null;
  private area: Area | null = null;
  /** The packs worn when it was drawn (engine/assets.ts). */
  private worn = wearing();
  /** The shore tiles of the area whose waves were last drawn: the only part of the ground that moves. */
  private shore: { area: Area; tiles: { tx: number; ty: number }[] } | null = null;

  /** The whole ground of an area as a picture (drawn now if it is not the one held), or null where there are no canvases. */
  of(area: Area): HTMLCanvasElement | null {
    if (this.area === area && this.canvas && this.worn === wearing()) return this.canvas;
    if (typeof document === 'undefined') return null;
    const canvas = this.canvas ??= document.createElement('canvas');
    // setting the size also wipes it
    canvas.width = areaW(area); canvas.height = areaH(area);
    const g = canvas.getContext('2d');
    if (!g) return null;
    g.imageSmoothingEnabled = false;
    drawGroundTiles(g, area, 0, 0, area.cols - 1, area.rows - 1);
    this.area = area; this.worn = wearing();
    return canvas;
  }

  /** Draw the ground under a w by h window whose top-left corner is at `cam`, onto `c`, which is drawing in map pixels. */
  draw(c: Ctx, area: Area, cam: { x: number; y: number }, w: number, h: number): void {
    const canvas = this.of(area);
    if (!canvas) { drawGroundTiles(c, area, Math.floor(cam.x / TILE), Math.floor(cam.y / TILE), Math.floor((cam.x + w) / TILE), Math.floor((cam.y + h) / TILE)); return; }
    const part = windowOn(canvas.width, canvas.height, cam.x, cam.y, w, h);
    if (part) c.drawImage(canvas, part.x, part.y, part.w, part.h, part.x, part.y, part.w, part.h);
  }

  /**
   * The waves on the shore, over the ground just drawn: one small see-through cell per shore tile in the window,
   * for the moment `t` (in steps). An area with no shore draws nothing.
   */
  waves(c: Ctx, area: Area, cam: { x: number; y: number }, w: number, h: number, t: number): void {
    if (this.shore?.area !== area) {
      const tiles: { tx: number; ty: number }[] = [];
      for (let ty = 0; ty < area.rows; ty++) for (let tx = 0; tx < area.cols; tx++) if (shoreCell(area, tx, ty) !== null) tiles.push({ tx, ty });
      this.shore = { area, tiles };
    }
    for (const { tx, ty } of this.shore.tiles) {
      const x = tx * TILE, y = ty * TILE;
      if (x + TILE <= cam.x || y + TILE <= cam.y || x >= cam.x + w || y >= cam.y + h) continue;
      const l = waveLayer(area, tx, ty, t);
      if (l) cell(c, l.sheet, l.sx, l.sy, TILE, TILE, x, y);
    }
  }
}
