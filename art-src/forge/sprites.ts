// Pixel sprites from clay figures: a small software renderer. Each frame is drawn many times too big, and every pixel
// of the sprite then takes the paint that covers most of it in one of that paint's three tones, so the result is
// clean pixel art in a small palette: no blends, no half-clear pixels. Lines are drawn where one part of the body
// passes in front of another; the outline round the outside is the game's own ink pass (src/engine/ink.ts).
import type { Figure } from '../../src/engine/figureFile';
import { boneRows, figurePose } from '../../src/scenes/figurePose';

/** How far the sprites' camera looks down, in degrees, and how many samples across a pixel. */
const LOOK = 24, FINE = 4;
/** The tones are always worked out as that camera sees them. */
const TS = Math.sin(LOOK * Math.PI / 180), TC = Math.cos(LOOK * Math.PI / 180);
/** Where the light comes from, in the camera's own space (right, up, toward the viewer): high on the left, in front. */
const KEY = [-0.52, 0.66, 0.54] as const;

export interface Shot { w: number; h: number; /** Where the feet stand. */ fx: number; fy: number; /** Bigger or smaller than life. */ scale?: number; fine?: number; /** How far the camera looks down, in degrees: 24 unless given. */ look?: number }

/** A figure in a pose, as RGBA pixels. With `plain` every sample is a pixel of its own (a smooth picture, for looking at). */
export function drawFigure(f: Figure, clip: string, k: number, yaw: number, s: Shot, plain = false): Uint8ClampedArray {
  const look = (s.look ?? LOOK) * Math.PI / 180, SL = Math.sin(look), CL = Math.cos(look);
  const S = plain ? 1 : s.fine ?? FINE, W = s.w * S, H = s.h * S, z = new Float32Array(W * H).fill(-1e9), part = new Int16Array(W * H).fill(-1), paint = new Uint8Array(W * H), tone = new Float32Array(W * H), open = new Float32Array(W * H).fill(1);
  const rows = new Float32Array(f.bones.length * 12); boneRows(f.bones, figurePose(f.name, clip, k), yaw, rows);
  const n = f.pos.length / 3, sc = (s.scale ?? 1) * S, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n), L = new Float32Array(n);
  const num = (a: ArrayLike<number>, i: number): number => a[i] ?? 0;
  for (let i = 0; i < n; i++) {
    const b = num(f.part, i * 3) * 12, x = num(f.pos, i * 3), y = num(f.pos, i * 3 + 1), q = num(f.pos, i * 3 + 2), nx = num(f.nrm, i * 3), ny = num(f.nrm, i * 3 + 1), nz = num(f.nrm, i * 3 + 2);
    const at = (r: number, a: number, c: number, d: number, w: number): number => num(rows, b + r * 4) * a + num(rows, b + r * 4 + 1) * c + num(rows, b + r * 4 + 2) * d + num(rows, b + r * 4 + 3) * w;
    const wx = at(0, x, y, q, 1), wy = at(1, x, y, q, 1), wz = at(2, x, y, q, 1), ax = at(0, nx, ny, nz, 0), ay = at(1, nx, ny, nz, 0), az = at(2, nx, ny, nz, 0), l = Math.hypot(ax, ay, az) || 1;
    X[i] = s.fx * S + wx * sc; Y[i] = s.fy * S - (wy * CL - wz * SL) * sc; Z[i] = (wy * SL + wz * CL) * sc;
    L[i] = (ax * KEY[0] + (ay * TC - az * TS) * KEY[1] + (ay * TS + az * TC) * KEY[2]) / l;
  }
  for (let t = 0; t < f.index.length; t += 3) {
    const a = num(f.index, t), b = num(f.index, t + 1), c = num(f.index, t + 2), x0 = num(X, a), y0 = num(Y, a), x1 = num(X, b), y1 = num(Y, b), x2 = num(X, c), y2 = num(Y, c);
    const D = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (D >= 0) continue; // turned away
    for (let py = Math.max(0, Math.ceil(Math.min(y0, y1, y2) - 0.5)); py < Math.min(H, Math.max(y0, y1, y2) + 0.5); py++) for (let px = Math.max(0, Math.ceil(Math.min(x0, x1, x2) - 0.5)); px < Math.min(W, Math.max(x0, x1, x2) + 0.5); px++) {
      const qx = px + 0.5, qy = py + 0.5, u = ((qx - x0) * (y2 - y0) - (x2 - x0) * (qy - y0)) / D, v = ((x1 - x0) * (qy - y0) - (qx - x0) * (y1 - y0)) / D;
      if (u < -1e-4 || v < -1e-4 || u + v > 1.0001) continue;
      const d = num(Z, a) * (1 - u - v) + num(Z, b) * u + num(Z, c) * v, i = py * W + px;
      if (d <= num(z, i)) continue;
      z[i] = d; part[i] = num(f.part, a * 3 + 2); paint[i] = num(f.part, a * 3 + 1); tone[i] = num(L, a) * (1 - u - v) + num(L, b) * u + num(L, c) * v;
      if (f.shade) open[i] = (num(f.shade, a) * (1 - u - v) + num(f.shade, b) * u + num(f.shade, c) * v) / 255;
    }
  }
  const out = new Uint8ClampedArray(s.w * s.h * 4), P = new Int16Array(s.w * s.h).fill(-1), D2 = new Float32Array(s.w * s.h);
  // eyes and glints are smaller than a pixel in places: they count for more than what they lie on
  const heavy = f.paints.map(p => (/^(eye|pupil|glint|glass)$/.test(p.name) ? 2.1 : p.name === 'blush' ? 1.2 : 1));
  for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const count = new Map<number, { n: number; t: number; z: number; part: number; o: number }>(); let filled = 0;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const q = (y * S + j) * W + x * S + i, pt = num(part, q); if (pt < 0) continue;
      filled++; const c = num(paint, q), e = count.get(c) ?? { n: 0, t: 0, z: -1e9, part: pt, o: 0 };
      e.n += heavy[c] ?? 1; e.t += num(tone, q) * (heavy[c] ?? 1); e.o += num(open, q) * (heavy[c] ?? 1); e.z = Math.max(e.z, num(z, q)); count.set(c, e);
    }
    if (filled < S * S * 0.45) continue;
    const [c, e] = [...count].sort((a, b) => b[1].n - a[1].n)[0] ?? [0, { n: 1, t: 0, z: 0, part: 0, o: 1 }], p = f.paints[c]; if (!p) continue;
    const t = e.t / e.n, o = e.o / e.n, i = y * s.w + x, col = p.glow > 0.5 ? (t > 0.35 ? p.light : p.base) : t > 0.66 && o > 0.62 ? p.light : t > 0.06 && o > 0.4 ? p.base : p.dark, w = plain ? Math.min(1, Math.max(0, (o - 0.1) / 0.7)) : o < 0.22 ? 0.6 : 1;
    out.set([col[0] * (0.5 + 0.5 * w), col[1] * (0.44 + 0.56 * w), col[2] * (0.62 + 0.38 * w), 255], i * 4); P[i] = e.part; D2[i] = e.z / S;
  }
  // the line where a nearer part of the body passes in front of a farther one
  if (!plain) for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
    const i = y * s.w + x; if (num(P, i) < 0) continue;
    const nearer = ([[1, 0], [-1, 0], [0, 1], [0, -1]] as const).some(([a, b]) => { const j = i + a + b * s.w; return x + a >= 0 && x + a < s.w && num(P, j) >= 0 && num(P, j) !== num(P, i) && num(D2, j) - num(D2, i) > 2.2; });
    if (nearer) for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(num(out, i * 4 + c) * 0.52 + (c === 2 ? 14 : 5));
  }
  return out;
}
