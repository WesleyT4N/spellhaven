// The land of the full 3D stage (full3d.ts): what a scene hands it for an area's ground, as plain numbers. A scene
// builds one from its map (src/scenes/landBuild.ts); the stage only draws it and asks how high it is.

/** A run of grass tufts that stand near each other, so the ones out of sight are skipped together. */
export interface Patch { x: number; y: number; r: number; from: number; count: number }

export interface Land {
  /** The map's size, in map pixels. */
  w: number; h: number;
  /** Corners of the ground's mesh: the lines they stand on across and down the map, and how high each is, row by row. */
  xs: Float32Array; ys: Float32Array; high: Float32Array;
  /** Which way the ground faces at each corner: three numbers, up being the second. */
  nrm: Float32Array;
  /**
   * What the ground is made of: a grid of `gw` by `gh` points a tile apart, starting `margin` tiles off the map's top left, with how
   * much of each of eight kinds there is (0 to 255), four to a picture. What is left over is a ninth.
   */
  gw: number; gh: number; margin: number; kindsA: Uint8Array<ArrayBuffer>; kindsB: Uint8Array<ArrayBuffer>;
  /** There is water here; its level is said each frame. */
  wet: boolean;
  /** The grass: five numbers a tuft (x, height, y, size, a number from 0 to 1 of its own), in runs. */
  tufts: Float32Array; patches: Patch[];
}

/** The place in a rising list where `v` falls: the line at or before it, never the last. */
function lineOf(list: Float32Array, v: number): number {
  let lo = 0, hi = list.length - 2;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if ((list[mid] ?? 0) <= v) lo = mid; else hi = mid - 1; }
  return lo;
}

/** How high the land is at a point of the map. */
export function landAt(l: Land, x: number, y: number): number {
  const i = lineOf(l.xs, x), j = lineOf(l.ys, y), n = l.xs.length;
  const x0 = l.xs[i] ?? 0, x1 = l.xs[i + 1] ?? 1, y0 = l.ys[j] ?? 0, y1 = l.ys[j + 1] ?? 1;
  const fx = Math.max(0, Math.min(1, (x - x0) / (x1 - x0))), fy = Math.max(0, Math.min(1, (y - y0) / (y1 - y0)));
  const a = l.high[j * n + i] ?? 0, b = l.high[j * n + i + 1] ?? 0, c = l.high[(j + 1) * n + i] ?? 0, d = l.high[(j + 1) * n + i + 1] ?? 0;
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}

/** The light and the air of a moment, for the full 3D stage: colours are 0 to 1 and may go over. */
export interface Air {
  /** Toward the sun or the moon: across the map, up, down the map. */
  sun: readonly [number, number, number];
  /** What the light brings where it falls, and what is left in its shade. */
  lit: readonly [number, number, number]; shade: readonly [number, number, number];
  /** The sky overhead and at the horizon (which is also the haze's colour), and the clouds. */
  zenith: readonly [number, number, number]; horizon: readonly [number, number, number]; cloud: readonly [number, number, number];
  /** How far off the haze begins and where it hides everything. */
  haze: readonly [number, number];
  /** 0 by day to 1 in the dead of night: stars, and how strongly lights bloom. */
  night: number;
  /** There is a sky over this place; without one, what lies beyond is `horizon`. */
  open: boolean;
  /** The light throws shadows here. */
  shadows: boolean;
  /** How high the water stands, in map pixels. */
  sea: number;
}

/** Where the full 3D stage's camera looks and from where: angles in radians. A yaw of 0 looks north, up the map. */
export interface View3d { x: number; y: number; h: number; yaw: number; pitch: number; dist: number; fov: number }
