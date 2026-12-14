// The ink pass: a dark outline drawn around a sprite's outside edge, so characters and props read as inked
// cartoon shapes with a bold contour. This file is the pure part: it works on plain RGBA pixel arrays, so it
// runs in Node and is tested there. The asset registry (assets.ts) runs it once over each sprite at boot.

/** assets/ink.json: which art gets the outline and what the outline looks like. */
export interface InkRule {
  /** The outline's colour, "#rrggbb". */
  color: string;
  /** True also inks pixels that only touch the sprite at a corner: a rounder, heavier line. */
  corners: boolean;
  /** Asset folders whose images are inked ("props/"). */
  folders: string[];
  /** Paths inside those folders that are left alone. */
  skip: string[];
}

/** Does a rule ink this asset path? */
export const inks = (rule: InkRule, path: string): boolean =>
  rule.folders.some(f => path.startsWith(f)) && !rule.skip.includes(path);

/** "#rrggbb" as [r, g, b]. Anything else is black. */
export function inkRgb(color: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [0, 0, 0];
}

/**
 * Ink an image in place. `rgba` is w by h pixels, four bytes each. Every clear pixel that touches a drawn one
 * (side by side, or at a corner too when `corners`) becomes solid ink; drawn pixels are never changed. The
 * caller pads the image with a clear border first if the outline should not be cut off at its edges.
 * Returns how many pixels were inked.
 */
export function inkOutline(rgba: Uint8ClampedArray, w: number, h: number, color: [number, number, number], corners: boolean): number {
  const drawn = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) drawn[i] = rgba[i * 4 + 3] > 0 ? 1 : 0;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : drawn[y * w + x]);
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (drawn[y * w + x]) continue;
    const beside = at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1);
    if (!beside && !(corners && (at(x - 1, y - 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x + 1, y + 1)))) continue;
    const i = (y * w + x) * 4;
    rgba[i] = color[0]; rgba[i + 1] = color[1]; rgba[i + 2] = color[2]; rgba[i + 3] = 255;
    n++;
  }
  return n;
}
