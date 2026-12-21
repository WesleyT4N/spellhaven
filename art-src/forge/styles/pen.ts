// Drawing with a pen on a figure: flat shapes laid on its skin like ink on a cel, for faces. And fat locks of hair.
import type { P3 } from '../../../src/engine/figureFile';
import { rope, type Shape } from '../sdf';

export type Pen = (x: number, y: number) => number;
export const oval = (cx: number, cy: number, rx: number, ry: number, turn = 0): Pen => {
  const c = Math.cos(turn * Math.PI / 180), s = Math.sin(turn * Math.PI / 180);
  return (x, y) => { const X = (x - cx) * c + (y - cy) * s, Y = (y - cy) * c - (x - cx) * s, a = Math.hypot(X / rx, Y / ry), b = Math.hypot(X / rx ** 2, Y / ry ** 2); return b < 1e-6 ? -Math.min(rx, ry) : a * (a - 1) / b; };
};
/** A stroke through points, each with its own half width. */
export const stroke = (...p: ReadonlyArray<readonly [number, number, number]>): Pen => (x, y) => {
  let v = 1e9;
  for (const [i, b] of p.slice(1).entries()) {
    const a = p[i] ?? b, vx = b[0] - a[0], vy = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)));
    v = Math.min(v, Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t) - a[2] - (b[2] - a[2]) * t);
  }
  return v;
};
export const within = (a: Pen, b: Pen): Pen => (x, y) => Math.max(a(x, y), b(x, y));
/** What a pen draws on the front of `s`, standing `up` pixels off it. */
export const drawn = (s: Shape, up: number, pen: Pen, lo: readonly [number, number], hi: readonly [number, number], back = 0): Shape =>
  ({ d: (x, y, z) => { const d = s.d(x, y, z); return Math.max(d - up, -d - 0.6, pen(x, y), back - z); }, lo: [lo[0], lo[1], back], hi: [hi[0], hi[1], s.hi[2] + up] });

/** A fat lock of hair, drawn to a point and bent through `by`. */
export const lock = (a: P3, by: P3, b: P3, r: number): Shape[] => rope(([[0, 0.8], [0.3, 1], [0.6, 0.78], [0.85, 0.4], [1, 0.1]] as const).map(([t, w]) => {
  const q = (i: 0 | 1 | 2): number => a[i] * (1 - t) ** 2 + by[i] * 2 * t * (1 - t) + b[i] * t * t;
  return [q(0), q(1), q(2), r * w] as const;
}));
