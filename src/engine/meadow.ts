// The meadow: tufts of grass standing on the stage's lawns. Where they stand is read off the picture of the ground
// itself (a tuft grows where its foot and the ground round it are painted as grass), so they keep to the painted edge of
// every lawn and no map has to say where its grass is. They are planted once for an area and stay on the graphics card;
// the wind, the feet that part them and the light on them are the shader's (VERT_MEADOW in shaders/meadow.ts).

/** Numbers for each corner of a tuft: where its foot is (x, y, and how high the ground stands there), and the pixel of the ground it takes its colour from. */
export const TUFT_FLOATS = 5;
/** Bytes for each corner: side, top, which picture, how tall (sixteenths of a pixel). */
export const TUFT_BYTES = 4;
/** How many tufts there are to choose from in the picture (assets/stage/tufts.png), and how big each is. */
export const TUFT_KINDS = 8, TUFT_W = 16, TUFT_H = 14;
/** How far beyond the edge of the map the grass goes on (the ground repeats its last tile there). */
const BEYOND = 224;
/** One tuft at most grows in each patch of the map this big, somewhere in it. */
const STEP_X = 7, STEP_Y = 6;
/** The patches are laid out afresh in each band of the map this deep. */
const BAND = 32;
/** How big the squares of the noise are that says where it is thick. */
const THICK_X = 74, THICK_Y = 58;
/** How likely a patch on the edge of a lawn is to have its tuft. */
const EDGE = 0.85;

export interface Planted {
  places: Float32Array; tufts: Uint8Array;
  count: number;
}

function hash(x: number, y: number, n: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(n, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** Smooth noise over a part of the map, 0 to 1: where the grass grows tall and where it is short. Its dice are thrown once for each of its squares, not again for every patch in one. */
function thickness(x0: number, y0: number, x1: number, y1: number): (x: number, y: number) => number {
  const left = Math.floor(x0 / THICK_X), top = Math.floor(y0 / THICK_Y), across = Math.floor(x1 / THICK_X) - left + 2, down = Math.floor(y1 / THICK_Y) - top + 2;
  const dice = Float64Array.from({ length: across * down }, (_, i) => hash(left + i % across, top + Math.floor(i / across), 9));
  return (mx, my) => {
    const x = mx / THICK_X, y = my / THICK_Y, cx = Math.floor(x), cy = Math.floor(y), fx = x - cx, fy = y - cy, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const i = (cy - top) * across + cx - left, a = dice[i] ?? 0, b = dice[i + 1] ?? 0, c = dice[i + across] ?? 0, d = dice[i + across + 1] ?? 0;
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

/** How the ground is painted at a pixel: 0 not grass, 1 the forest's dark floor, 2 a lawn. */
export function grassAt(px: Uint8ClampedArray, i: number): 0 | 1 | 2 {
  const r = px[i] ?? 0, g = px[i + 1] ?? 0, b = px[i + 2] ?? 0;
  if (g < r * 1.3 || g < b * 1.12) return 0;
  return g > 100 ? 2 : 1;
}

/** Where grass is planted on raised ground: how high it stands at a point, and whether it is too steep there for any to grow. */
export interface Lie { at: (x: number, y: number) => number; steep: (x: number, y: number) => boolean }

/** Plant an area whose ground is `px` (RGBA, w by h), flat unless it is given its `lie`. */
export function plant(px: Uint8ClampedArray, w: number, h: number, lie?: Lie): Planted {
  // a pixel of the ground, on the map or beyond it (diorama.ts's ground shader repeats the edge tile the same way)
  const wrap = (v: number, max: number): number => (v < 0 ? v & 31 : v >= max ? max - 32 + (v & 31) : v);
  const kind = (x: number, y: number): 0 | 1 | 2 => grassAt(px, (wrap(y, h) * w + wrap(x, w)) * 4);
  const x0 = -BEYOND, x1 = w + BEYOND, y0 = -BEYOND, y1 = h + BEYOND;
  const thick = thickness(x0, y0, x1 + STEP_X, y1 + BAND), found: number[] = [];
  for (let ry = y0; ry < y1; ry += BAND) {
    for (let gy = ry; gy < ry + BAND && gy < y1; gy += STEP_Y) for (let gx = x0; gx < x1; gx += STEP_X) {
      const x = gx + Math.floor(hash(gx, gy, 1) * STEP_X), y = gy + Math.floor(hash(gx, gy, 2) * STEP_Y);
      const k = kind(x, y);
      // the whole foot of the tuft on grass, and none on a flower's or a stone's own pixels
      if (!k || !kind(x - 3, y) || !kind(x + 3, y) || !kind(x, y - 3) || !kind(x, y + 1)) continue;
      // a dark speck painted on a lawn is not the forest's floor
      if (k === 1 && (kind(x - 5, y) === 2 || kind(x + 5, y) === 2 || kind(x, y - 5) === 2)) continue;
      // thick in patches and along the lawn's edge, thin between them; little grows on the forest's floor
      const t = thick(x, y), inner = t < 0.42 ? 0.08 : 0.3 + 1.7 * (t - 0.42), few = k === 1 ? 0.45 : 1, luck = hash(gx, gy, 3);
      if (luck > Math.max(EDGE, inner) * few) continue;
      const north = !kind(x, y - 9), edge = north || !kind(x, y + 9) || !kind(x - 9, y) || !kind(x + 9, y);
      if (luck > (edge ? EDGE : inner) * few) continue;
      // asked last, because it is the dearest to answer
      if (lie?.steep(x, y)) continue;
      // along the lawn's far edge it stands up over the painted border, and hides that it is painted
      const tall = Math.min(TUFT_H, (north ? 11 : edge ? 7 : 4 + 8.5 * t) * (0.7 + 0.5 * hash(gx, gy, 4)));
      found.push(x, y, wrap(x, w), wrap(y, h), Math.floor(hash(gx, gy, 5) * TUFT_KINDS), tall);
    }
  }
  const count = found.length / 6, places = new Float32Array(count * 4 * TUFT_FLOATS), tufts = new Uint8Array(count * 4 * TUFT_BYTES);
  for (let i = 0; i < count; i++) {
    const n = i * 6, x = found[n] ?? 0, y = found[n + 1] ?? 0, up = lie ? lie.at(x, y) : 0;
    const fromX = found[n + 2] ?? 0, fromY = found[n + 3] ?? 0, which = found[n + 4] ?? 0, tall = Math.round((found[n + 5] ?? 0) * 16);
    for (let c = 0; c < 4; c++) {
      const p = (i * 4 + c) * TUFT_FLOATS, b = (i * 4 + c) * TUFT_BYTES;
      places[p] = x; places[p + 1] = y; places[p + 2] = up; places[p + 3] = fromX; places[p + 4] = fromY;
      tufts[b] = c % 2; tufts[b + 1] = c < 2 ? 1 : 0; tufts[b + 2] = which; tufts[b + 3] = tall;
    }
  }
  return { places, tufts, count };
}
