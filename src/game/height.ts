// The lie of the land: how high the ground of an area stands. An area that has any is not flat to look at: the stage
// (engine/stageRise.ts) lifts its ground, and all that stands on it, by what `heightAt` says. In the rules everything is still
// at a flat (x, y): walking, shots and reach do not know of height, but for one thing. Ground as steep as a wall (`steepAt`: the
// face of a ledge) is not walked over, so he goes round by the slope.
//
// Heights are map pixels above the lowest ground, which is 0, kept on a grid finer than the tiles (RISE pixels), so a ledge
// can be a sharp step. A map shapes them with the tools of areas/shaping.ts. Two things hold on every map (tests/height.ts):
// water lies at 0, because the stage draws it flat with what stands round it upside down in it, and ground never falls away
// from the viewer so fast that he could not be seen behind it.
import type { Area } from './area';

/** How far apart the points of the grid are, in map pixels. */
export const RISE = 8;
/** Rising this much for each pixel across the map is a wall: nobody walks over it. */
export const STEEP = 1.3;

/** How many of the grid's squares a tile is across. */
const PER_TILE = 4;
/** How many points the grid of an area has across and down. */
export const pointsAcross = (a: Area): number => a.cols * PER_TILE + 1;
export const pointsDown = (a: Area): number => a.rows * PER_TILE + 1;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** How high the ground stands at a point of the map, in pixels (0 on an area with no heights). Off the map it goes on as it is at the edge. */
export function heightAt(a: Area, x: number, y: number): number {
  const h = a.heights;
  if (!h) return 0;
  const w = pointsAcross(a), u = clamp(x / RISE, 0, w - 1), v = clamp(y / RISE, 0, pointsDown(a) - 1);
  const i = Math.min(w - 2, Math.floor(u)), j = Math.min(pointsDown(a) - 2, Math.floor(v)), p = u - i, q = v - j, k = j * w + i;
  const top = (h[k] ?? 0) * (1 - p) + (h[k + 1] ?? 0) * p, foot = (h[k + w] ?? 0) * (1 - p) + (h[k + w + 1] ?? 0) * p;
  return top * (1 - q) + foot * q;
}

/** Which squares of an area's grid are too steep to walk on, worked out once for each set of heights (a map standing differently keeps the same ones). */
const walls = new WeakMap<Float32Array, Uint8Array>();
function wallsOf(a: Area, h: Float32Array): Uint8Array {
  let out = walls.get(h);
  if (!out) {
    const w = pointsAcross(a), n = pointsDown(a);
    out = new Uint8Array(w * n);
    for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < w; i++) {
      const k = j * w + i, nw = h[k] ?? 0, ne = h[k + 1] ?? 0, sw = h[k + w] ?? 0, se = h[k + w + 1] ?? 0;
      if (Math.hypot(ne + se - nw - sw, sw + se - nw - ne) / 2 / RISE > STEEP) out[k] = 1;
    }
    walls.set(h, out);
  }
  return out;
}

/** Is the ground at a point the face of a ledge, which nobody walks over? */
export function steepAt(a: Area, x: number, y: number): boolean {
  const h = a.heights;
  if (!h) return false;
  return wallsOf(a, h)[clamp(Math.floor(y / RISE), 0, pointsDown(a) - 2) * pointsAcross(a) + clamp(Math.floor(x / RISE), 0, pointsAcross(a) - 2)] === 1;
}

/** Is any of the ground in a box the face of a ledge? Nothing is dug, planted or built there. */
export function steepIn(a: Area, x0: number, y0: number, x1: number, y1: number): boolean {
  if (!a.heights) return false;
  for (let y = y0 + RISE / 2; y < y1; y += RISE) for (let x = x0 + RISE / 2; x < x1; x += RISE) if (steepAt(a, x, y)) return true;
  return false;
}
