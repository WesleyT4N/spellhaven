// The land of an area for the full 3D stage: its flat map given hills, banks, river beds and cave walls. Looks only:
// the rules know a flat map, so the play area stays nearly level (a few pixels of roll, none under a building), and
// everything steep is where nobody can walk: under water, inside the mine's rock, and beyond the map's edge.
// The numbers are Claude's picks.
import { landAt, type Land, type Patch } from '../engine/land';
import { areaH, areaW, cornerAt, TERRAINS, TILE, type Area, type Terrain } from '../game/area';
import { NEVER } from '../game/areas/sea';

/** How far apart the mesh's lines are on the map, and how far the land runs on beyond it. */
const STEP = 8, BEYOND = 2600;
/** How high the ground rolls, how deep a river's bed is, how high the mine's rock stands, and how many pixels a tile of the tide's height is. */
const ROLL = 7, BED = 26, ROCK = 46, TIDE_PX = 3.4;
/** How many tiles of the map's edge are carried on outside it in the picture of what the ground is made of. */
const MARGIN = 12;
/** The level of still water, in pixels. */
export const WATER_LEVEL = -7;
/** The sea's level in pixels for a tide `level` in tiles (areas/sea.ts). */
export const seaPx = (level: number): number => level * TIDE_PX - 5;

const fract = (v: number): number => v - Math.floor(v);
const hash = (x: number, y: number, n = 0): number => fract(Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453);
const smooth = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Smooth noise, 0 to 1, with a bump about every `size` pixels. */
function noise(x: number, y: number, size: number, n = 0): number {
  const u = x / size, v = y / size, i = Math.floor(u), j = Math.floor(v), f = smooth(0, 1, u - i), g = smooth(0, 1, v - j);
  return (hash(i, j, n) * (1 - f) + hash(i + 1, j, n) * f) * (1 - g) + (hash(i, j + 1, n) * (1 - f) + hash(i + 1, j + 1, n) * f) * g;
}

/** Lines `STEP` apart over the map and a little past it, then further and further apart. */
function lines(size: number): Float32Array {
  const out: number[] = [];
  for (let v = -96; v <= size + 96; v += STEP) out.push(v);
  const far: number[] = [];
  for (let d = 0, gap = STEP; d < BEYOND; gap = Math.min(110, gap * 1.18)) { d += gap; far.push(d); }
  return new Float32Array([...far.map(d => -96 - d).reverse(), ...out, ...far.map(d => (out[out.length - 1] ?? size) + d)]);
}

/** How the hills beyond the map rise on each side of an area: north, east, south, west. */
const HILLS: Record<string, readonly [number, number, number, number]> = {
  town: [210, 90, 60, 170], hill: [120, 40, 60, 130], forest: [170, 110, 90, 60], beach: [130, 120, 0, 120], mountain: [420, 260, 60, 260],
};

export function buildLand(a: Area): Land {
  const W = areaW(a), H = areaH(a), xs = lines(W), ys = lines(H), nx = xs.length, ny = ys.length;
  // past the edge the map goes on as it was at the edge
  const kind = (cx: number, cy: number): Terrain => cornerAt(a, Math.max(0, Math.min(a.cols, cx)), Math.max(0, Math.min(a.rows, cy)));
  const share = (x: number, y: number, t: Terrain): number => {
    const u = x / TILE, v = y / TILE, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const at = (cx: number, cy: number): number => (kind(cx, cy) === t ? 1 : 0);
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
  };
  const roofed = a.id === 'tower', cave = kind(0, 0) === 'rock' || a.id === 'mine', hills = HILLS[a.id] ?? [110, 110, 110, 110];
  /** The sand's height over low water, or null where the sea has no say. */
  const tide = (x: number, y: number): number | null => {
    const sea = a.sea;
    if (!sea) return null;
    const u = Math.max(0, Math.min(a.cols - 0.001, x / TILE)), v = Math.max(0, Math.min(a.rows - 0.001, y / TILE)), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j;
    const at = (cx: number, cy: number): number => Math.min(8, sea[cy * (a.cols + 1) + cx] ?? NEVER);
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
  };
  const raw = (x: number, y: number): number => {
    if (roofed) return 0;
    const out = Math.max(-x, x - W, -y, y - H, 0);
    const water = share(x, y, 'water');
    if (cave) {
      const rock = share(x, y, 'rock') + (out > 0 ? smooth(0, 40, out) : 0);
      return smooth(0.32, 0.72, rock) * (ROCK + noise(x, y, 40, 3) * 22) + smooth(20, 200, out) * 30 - smooth(0.3, 0.8, water) * BED;
    }
    const road = share(x, y, 'cobble') + share(x, y, 'planks') + 0.6 * share(x, y, 'dirt') + share(x, y, 'stone') * 0.5;
    let h = (noise(x, y, 210, 1) * 0.65 + noise(x, y, 90, 2) * 0.35 - 0.5) * 2 * ROLL * (1 - 0.75 * Math.min(1, road));
    const t = tide(x, y);
    if (t !== null) h = t < 8 ? t * TIDE_PX - 5 : 8 * TIDE_PX - 5 + h * smooth(7.5, 8, t);
    if (t !== null && t <= 0.001) h -= 16 + smooth(0, 400, Math.max(0, y - H)) * 40;
    else if (t !== null && t >= 8) h -= smooth(0.3, 0.8, water) * BED; // a pool the tide never reaches
    if (t === null) h -= smooth(0.28, 0.85, water) * (BED + h);
    if (out > 0) {
      // the hills beyond, each side as high as the area says, blended round the corners; a river or the sea runs on level
      const dn = Math.max(0, -y), ds = Math.max(0, y - H), dw = Math.max(0, -x), de = Math.max(0, x - W), sum = dn + ds + dw + de || 1;
      const top = (hills[0] * dn + hills[1] * de + hills[2] * ds + hills[3] * dw) / sum;
      const rise = smooth(70, 1100, Math.hypot(Math.max(dn, ds), Math.max(dw, de)));
      h += rise * top * (0.45 + 1.1 * noise(x, y, 340, 5)) * (1 - smooth(0.2, 0.6, water)) + smooth(30, 300, out) * (noise(x, y, 130, 6) - 0.4) * 26 * (1 - Math.min(1, water + road));
    }
    return h;
  };
  const high = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) high[j * nx + i] = raw(xs[i] ?? 0, ys[j] ?? 0);
  // level ground under everything big that stands here
  for (const p of a.props) {
    const s = p.solid;
    if (!s || s.halfW < 14 || roofed || cave) continue;
    const mid = raw(p.x, p.y - (s.up - s.down) / 2), x0 = p.x - s.halfW, x1 = p.x + s.halfW, y0 = p.y - s.up, y1 = p.y + s.down;
    for (let j = 0; j < ny; j++) {
      const y = ys[j] ?? 0;
      if (y < y0 - 30 || y > y1 + 30) continue;
      for (let i = 0; i < nx; i++) {
        const x = xs[i] ?? 0;
        if (x < x0 - 30 || x > x1 + 30) continue;
        const d = Math.hypot(Math.max(0, x0 - x, x - x1), Math.max(0, y0 - y, y - y1)), k = 1 - smooth(6, 30, d), n = j * nx + i;
        high[n] = (high[n] ?? 0) * (1 - k) + mid * k;
      }
    }
  }
  const nrm = new Float32Array(nx * ny * 3);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const i0 = Math.max(0, i - 1), i1 = Math.min(nx - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(ny - 1, j + 1);
    const dx = ((high[j * nx + i1] ?? 0) - (high[j * nx + i0] ?? 0)) / ((xs[i1] ?? 1) - (xs[i0] ?? 0)), dy = ((high[j1 * nx + i] ?? 0) - (high[j0 * nx + i] ?? 0)) / ((ys[j1] ?? 1) - (ys[j0] ?? 0));
    const l = Math.hypot(dx, 1, dy), n = (j * nx + i) * 3;
    nrm[n] = -dx / l; nrm[n + 1] = 1 / l; nrm[n + 2] = -dy / l;
  }
  // what it is made of
  const gw = a.cols + 1 + 2 * MARGIN, gh = a.rows + 1 + 2 * MARGIN, kindsA = new Uint8Array(gw * gh * 4), kindsB = new Uint8Array(gw * gh * 4);
  let wet = false;
  for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
    let t = kind(x - MARGIN, y - MARGIN);
    // under a tide the sand is sand: the water over it is drawn by its level
    if (t === 'water') { wet = true; if (a.sea) t = 'sand'; }
    const k = TERRAINS.indexOf(t), at = (y * gw + x) * 4;
    if (k < 4) kindsA[at + k] = 255; else if (k < 8) kindsB[at + k - 4] = 255;
  }
  const land: Land = { w: W, h: H, xs, ys, high, nrm, gw, gh, margin: MARGIN, kindsA, kindsB, wet, tufts: new Float32Array(0), patches: [] };
  return { ...land, ...grass(a, share, (x, y) => landAt(land, x, y)) };
}

/** A tree of the woods beyond the map's edge. */
export interface Far { sprite: string; x: number; y: number; size: number }
/** The woods on the hills round an area: trees in clumps, thick round the forest, none on a road, in water or on a shore. */
export function woodsRound(a: Area, l: Land): Far[] {
  const out: Far[] = [], W = l.w, H = l.h;
  if (a.id === 'tower' || a.id === 'mine') return out;
  const at = (x: number, y: number): Terrain => cornerAt(a, Math.max(0, Math.min(a.cols, Math.round(x / TILE))), Math.max(0, Math.min(a.rows, Math.round(y / TILE))));
  for (let y = -760; y < H + 760; y += 52) for (let x = -760; x < W + 760; x += 52) {
    const px = x + hash(x, y, 21) * 44, py = y + hash(x, y, 22) * 44, off = Math.max(-px, px - W, -py, py - H);
    if (off < 30 || off > 740) continue;
    const near = [at(px, py), at(px - 60, py), at(px + 60, py), at(px, py - 60), at(px, py + 60)];
    if (near.some(t => t !== 'grass' && t !== 'forest')) continue;
    const deep = near[0] === 'forest', clump = noise(px, py, 190, 23);
    if (hash(x, y, 24) > (deep ? 0.72 : 0.85 * smooth(0.46, 0.66, clump)) * (1 - 0.55 * smooth(200, 740, off))) continue;
    if (landAt(l, px, py) < WATER_LEVEL + 4) continue;
    out.push({ sprite: noise(px, py, 120, 25) + hash(x, y, 26) * 0.4 > 0.62 ? 'props/pine.png' : 'props/tree.png', x: px, y: py, size: 0.95 + 0.45 * hash(x, y, 27) });
  }
  return out;
}

/** Tufts of grass over the lawns, in square runs, thicker in some places than others. */
function grass(a: Area, share: (x: number, y: number, t: Terrain) => number, at: (x: number, y: number) => number): { tufts: Float32Array; patches: Patch[] } {
  const GAP = 9.5, RUN = 160, EDGE = 88, W = areaW(a), H = areaH(a), out: number[] = [], patches: Patch[] = [];
  if (a.id === 'tower' || a.id === 'mine') return { tufts: new Float32Array(0), patches };
  const blocks = a.props.filter(p => p.solid);
  for (let by = -EDGE; by < H + EDGE; by += RUN) for (let bx = -EDGE; bx < W + EDGE; bx += RUN) {
    const from = out.length / 5, near = blocks.filter(p => p.x > bx - 150 && p.x < bx + RUN + 150 && p.y > by - 150 && p.y < by + RUN + 150);
    for (let y = by; y < Math.min(by + RUN, H + EDGE); y += GAP) for (let x = bx; x < Math.min(bx + RUN, W + EDGE); x += GAP) {
      const px = x + hash(x, y, 1) * GAP, py = y + hash(x, y, 2) * GAP, lawn = share(px, py, 'grass'), floor = share(px, py, 'forest');
      const thick = noise(px, py, 95, 9), keep = lawn > 0.62 ? 0.3 + 0.75 * smooth(0.3, 0.62, thick) : floor > 0.7 ? 0.16 * smooth(0.4, 0.7, thick) : 0;
      if (hash(x, y, 3) > keep) continue;
      if (near.some(p => p.solid && Math.abs(px - p.x) < p.solid.halfW + 1 && py > p.y - p.solid.up - 1 && py < p.y + p.solid.down + 1)) continue;
      out.push(px, at(px, py), py, (0.65 + 0.55 * hash(x, y, 4)) * (0.75 + 0.5 * thick) * (lawn > 0.62 ? 1 : 0.8), hash(x, y, 5));
    }
    const count = out.length / 5 - from;
    if (count) patches.push({ x: bx + RUN / 2, y: by + RUN / 2, r: RUN * 0.75, from, count });
  }
  return { tufts: new Float32Array(out), patches };
}
