// The ink pass: a dark outline drawn around a sprite's outside edge, so characters and props read as inked
// cartoon shapes with a bold contour. This file is the pure part: it works on plain RGBA pixel arrays, so it
// runs in Node and is tested there. The asset registry (assets.ts) runs it once over each sprite at boot.

/** How one outline looks. */
export interface InkStyle {
  /** The outline's colour, "#rrggbb". */
  color: string;
  /** True also inks pixels that only touch the sprite at a corner: a rounder, heavier line. */
  corners: boolean;
  /**
   * How much the line takes after the art beside it, 0 to 1. 0 is the flat colour everywhere. Above that, each
   * ink pixel is mixed toward a darkened copy of the colours just inside the sprite's edge, so a blue robe gets
   * a deep blue line and a tree a deep green one.
   */
  tint: number;
}

/** assets/ink.json: which art gets the outline and what the outline looks like. */
export interface InkRule extends InkStyle {
  /** Asset folders whose images are inked ("props/"). */
  folders: string[];
  /** Paths inside those folders that are left alone. */
  skip: string[];
  /** Changes to the style for paths that start with a prefix ("props/", "props/tower.png"); the longest match wins. */
  styles?: Record<string, Partial<InkStyle>>;
}

/** Does a rule ink this asset path? */
export const inks = (rule: InkRule, path: string): boolean =>
  rule.folders.some(f => path.startsWith(f)) && !rule.skip.includes(path);

/** The style a rule gives one asset path. */
export function inkStyle(rule: InkRule, path: string): InkStyle {
  const styles = rule.styles ?? {};
  const best = Object.keys(styles).filter(k => path.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  return { color: rule.color, corners: rule.corners, tint: rule.tint, ...(best ? styles[best] : {}) };
}

/** How far inside the sprite a tinted line looks for colour, how dark a pixel is too dark to count, and how much the colour found is darkened. */
const TINT_REACH = 3, TINT_FLOOR = 40, TINT_DARKEN = 0.42;

/** A byte of an image (0 past its end, which the loops here never reach). */
const byte = (a: Uint8ClampedArray | Uint8Array, i: number): number => a[i] ?? 0;

/** "#rrggbb" as [r, g, b]. Anything else is black. */
export function inkRgb(color: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  if (!m) return [0, 0, 0];
  const [, r = '0', g = '0', b = '0'] = m;
  return [parseInt(r, 16), parseInt(g, 16), parseInt(b, 16)];
}

/**
 * Ink an image in place. `rgba` is w by h pixels, four bytes each. Every clear pixel that touches a drawn one
 * (side by side, or at a corner too when `corners`) becomes solid ink; drawn pixels are never changed. The
 * caller pads the image with a clear border first if the outline should not be cut off at its edges.
 * Returns how many pixels were inked.
 */
export function inkOutline(rgba: Uint8ClampedArray, w: number, h: number, style: InkStyle): number {
  const color = inkRgb(style.color), tint = Math.min(1, Math.max(0, style.tint || 0));
  const drawn = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) drawn[i] = byte(rgba, i * 4 + 3) > 0 ? 1 : 0;
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : byte(drawn, y * w + x));
  let n = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (drawn[y * w + x]) continue;
    const beside = at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1);
    if (!beside && !(style.corners && (at(x - 1, y - 1) || at(x + 1, y - 1) || at(x - 1, y + 1) || at(x + 1, y + 1)))) continue;
    let [r, g, b] = color;
    if (tint > 0) {
      // the art's own colour near this spot: the drawn pixels close by that are not already dark line
      let sr = 0, sg = 0, sb = 0, k = 0;
      for (let dy = -TINT_REACH; dy <= TINT_REACH; dy++) for (let dx = -TINT_REACH; dx <= TINT_REACH; dx++) {
        if (!at(x + dx, y + dy)) continue;
        const j = ((y + dy) * w + x + dx) * 4;
        const jr = byte(rgba, j), jg = byte(rgba, j + 1), jb = byte(rgba, j + 2);
        if (Math.max(jr, jg, jb) < TINT_FLOOR) continue;
        sr += jr; sg += jg; sb += jb; k++;
      }
      if (k) {
        r = Math.round(r + (sr / k * TINT_DARKEN - r) * tint);
        g = Math.round(g + (sg / k * TINT_DARKEN - g) * tint);
        b = Math.round(b + (sb / k * TINT_DARKEN - b) * tint);
      }
    }
    const i = (y * w + x) * 4;
    rgba[i] = r; rgba[i + 1] = g; rgba[i + 2] = b; rgba[i + 3] = 255;
    n++;
  }
  return n;
}

/**
 * The opposite job, for pictures worn by 3D models, whose outline the renderer draws itself: take the dark line
 * drawn round the edge of the art away. Works on RGBA pixels in place: a drawn pixel that touches a clear one (or
 * the picture's edge) and is darker than `dark` (0 to 255) becomes clear, `passes` times over, so a line up to
 * that many pixels thick goes. Lines inside the picture are left. Returns how many pixels were cleared.
 */
export function stripOutline(rgba: Uint8ClampedArray, w: number, h: number, passes = 2, dark = 78): number {
  let n = 0;
  for (let pass = 0; pass < passes; pass++) {
    const drawn = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) drawn[i] = byte(rgba, i * 4 + 3) > 0 ? 1 : 0;
    const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? 0 : byte(drawn, y * w + x));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!drawn[y * w + x] || (at(x - 1, y) && at(x + 1, y) && at(x, y - 1) && at(x, y + 1))) continue;
      if (byte(rgba, i) * 0.3 + byte(rgba, i + 1) * 0.59 + byte(rgba, i + 2) * 0.11 < dark) { rgba[i + 3] = 0; n++; }
    }
  }
  return n;
}
