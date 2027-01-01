// The tools a map's hills are shaped with (../height.ts says what heights are), as `stroke`, `blob` and `patch` in ../area.ts lay its
// ground: `swell` is a round hill, `terrace` high ground with a ledge or a slope for its rim, `level` a flat place for a building,
// and `sinkWater` brings the banks down to the water. Places and sizes are in tiles, heights in map pixels.
import { TERRAINS, TILE, type Area } from '../area';
import { pointsAcross, pointsDown, RISE } from '../height';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

/** The heights of an area being drawn up, flat at first. */
function heightsOf(a: Area): Float32Array { return a.heights ??= new Float32Array(pointsAcross(a) * pointsDown(a)); }

/** Change every point of the grid: `f` is given the point in tiles and how high it is, and gives how high it is to be. */
export function shape(a: Area, f: (tx: number, ty: number, h: number) => number): void {
  const h = heightsOf(a), w = pointsAcross(a);
  for (let k = 0; k < h.length; k++) h[k] = f((k % w) * RISE / TILE, Math.floor(k / w) * RISE / TILE, h[k] ?? 0);
}

/** From 0 to 1 as v goes from 0 to 1, starting and stopping gently. */
export const ease = (v: number): number => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };

/** A round hill `h` pixels high at (cx, cy), falling away to nothing at rx and ry from it (tiles). */
export function swell(a: Area, cx: number, cy: number, rx: number, ry: number, h: number): void {
  shape(a, (x, y, had) => had + h * ease(1 - Math.hypot((x - cx) / rx, (y - cy) / ry)));
}

/** A way up onto a terrace: within `r` tiles of (x, y) its rim is a slope `run` tiles long, not a ledge. */
export interface Ramp { x: number; y: number; r: number; run: number }

/** How long the face of a ledge is across the map, in tiles: short enough to be a wall. */
const LEDGE_RUN = 0.6;

/**
 * High ground: `inside` says how far inside its rim a point is (tiles, below 0 outside), and there the ground is raised by
 * `h` pixels. The rim is a ledge, but where a ramp makes it a slope; with `run` it is a slope that long all round.
 */
export function terrace(a: Area, inside: (tx: number, ty: number) => number, h: number, ramps: readonly Ramp[] = [], run = LEDGE_RUN): void {
  shape(a, (x, y, had) => {
    let long = run;
    for (const r of ramps) long = Math.max(long, run + (r.run - run) * ease((1 - Math.hypot(x - r.x, y - r.y) / r.r) * 2));
    return had + h * ease(inside(x, y) / long + 0.5);
  });
}

/** Level the ground round (cx, cy) to `h` pixels: flat out to rx and ry (tiles), and `run` tiles more to meet the ground as it was. */
export function level(a: Area, cx: number, cy: number, rx: number, ry: number, h: number, run = 1): void {
  shape(a, (x, y, had) => {
    const far = Math.hypot(Math.max(0, Math.abs(x - cx) - rx), Math.max(0, Math.abs(y - cy) - ry));
    return h + (had - h) * ease(far / run);
  });
}

/** Lay the ground under an area's water, and `run` tiles of its banks, down at 0. `more` names corner points that are water only at times (what the tide covers). */
export function sinkWater(a: Area, run = 1.5, more: readonly number[] = []): void {
  const water = TERRAINS.indexOf('water'), across = a.cols + 1, wet = new Uint8Array(across * (a.rows + 1));
  a.corners.forEach((t, k) => { if (t === water) wet[k] = 1; });
  for (const k of more) wet[k] = 1;
  if (!wet.includes(1)) return;
  // ground further than this from every wet corner stays as it is, so only the corners that near a point are asked: this runs as the page opens
  const reach = run + 0.8;
  shape(a, (x, y, had) => {
    if (!had) return had;
    let near = Infinity;
    for (let wy = Math.max(0, Math.ceil(y - reach)); wy <= Math.min(a.rows, y + reach); wy++) {
      for (let wx = Math.max(0, Math.ceil(x - reach)); wx <= Math.min(a.cols, x + reach); wx++) if (wet[wy * across + wx]) near = Math.min(near, Math.hypot(x - wx, y - wy));
    }
    return had * ease((near - 0.8) / run);
  });
}
