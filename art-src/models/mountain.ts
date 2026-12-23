// The mountain over the mine's mouth, and the mouth itself, set into it: made with the same kit as every other model
// (models.ts) and written by the same `npm run models`.
//
// The cliff is not fitted to a picture as a house is: it is built up from the map. Its foot follows the edge of the
// rock on the mountain's own ground (rules/mountain.ts), so where the mage is stopped is where the stone stands. From
// there it goes up in walls and ledges: each column of the cliff is one spot of the foot with a run of points above it,
// each a little higher and further back, and a flat piece of rock is laid between every four of them. The pieces wear
// props/mountain.png, a sheet of cliff and ledge laid as tiles, and the picture runs on from one to the next.
import type { Face, Model, UV, V } from '../../src/engine/modelFile';
import { cornerAt, spotHash, TILE } from '../../src/game/area';
import { MOUTH_AT as MOUTH, mountain, ROCK_AT } from '../../src/features/mine/rules/mountain';
import { must } from '../../src/must';
import { Kit, T, bush, pine } from './models';

/** Where the pictures lie on props/mountain.png: a tile of each, and how much of the sheet it is laid over, so a piece that starts anywhere in a tile finds the rest of itself. */
const CLIFF = { x: 0, y: 0, tile: 104, tall: 72 } as const;
const LEDGE = { x: 0, y: 144, tile: 48, h: 96 } as const;

/** A dice roll from -1 to 1 for one point of the mountain: always the same for the same point. */
const roll = (i: number, j: number, salt: number): number => spotHash(i + 400, j + 40, salt) * 2 - 1;
/** The same, changing slowly along the cliff: a new roll every `every` columns and a smooth way between them. */
function drift(i: number, every: number, salt: number): number {
  const n = Math.floor(i / every), f = i / every - n, k = f * f * (3 - 2 * f);
  return roll(n, 0, salt) * (1 - k) + roll(n + 1, 0, salt) * k;
}
const wrap = (v: number, by: number): number => v - Math.floor(v / by) * by;

/** One spot of a cliff's foot: across the map, and down it. */
export interface Foot { x: number; y: number }

/** A stretch where something is set into the cliff: from x0 to x1 its foot stays back at row y or further. */
export interface Behind { x0: number; x1: number; y: number }

/**
 * The line a cliff's foot follows, from west to east: just behind the edge of the rock on the area's ground, so it covers no
 * spot he can stand on. The ground belongs to its nearest corner point, so its edge runs in steps half a tile off
 * the points; the line takes the lower of two steps where they meet, and bows out to the edge between.
 */
export function cliffFoot(rows: readonly number[], behind: readonly Behind[] = []): Foot[] {
  const edge = (c: number): number => (must(rows[Math.max(0, Math.min(rows.length - 1, c))], 'a column of rock') + 0.5) * TILE, out: Foot[] = [];
  for (let c = -8; c <= rows.length + 7; c++) {
    const here = edge(c), west = edge(c - 1), east = edge(c + 1), plain = here === west && here === east;
    // in the middle of a column only where the edge steps out here
    if (!plain) out.push({ x: c * TILE, y: here - 2 - 3 * spotHash(c, 1, 5) });
    const even = here === east && (c < 0 || c >= rows.length || (edge(c + 2) === east && west === here));
    out.push({ x: (c + 0.5) * TILE + (even ? 9 * roll(c, 2, 5) : 0), y: Math.min(here, east) - 1 - (even ? 9 * spotHash(c, 3, 5) : 2) });
  }
  return out.map(f => ({ x: f.x, y: behind.reduce((y, b) => (f.x >= b.x0 && f.x <= b.x1 ? Math.min(y, b.y) : y), f.y) }));
}

/** The corners of a face, with the mountain's own way of dressing it. */
const lay = (tl: V, tr: V, bl: V, br: V, uv: [UV, UV, UV, UV], shade: number, flat: boolean): Face => ({ p: [tl, tr, bl, br], uv, shade, ...(flat ? { flat: true } : {}) });

/** A step of the way up a cliff: a wall this high leaning back by `lean`, with a ledge `deep` on top of it. `rough` is how much the numbers wander along the cliff. */
interface Step { high: number; lean: number; deep: number; rough: number }
const STEPS: readonly Step[] = [
  { high: 72, lean: 13, deep: 24, rough: 14 },
  { high: 58, lean: 12, deep: 20, rough: 18 },
  { high: 70, lean: 16, deep: 26, rough: 22 },
  { high: 60, lean: 16, deep: 200, rough: 26 },
];

/** Builds the cliff over a foot line. Places are the map's; `at` is the prop's own, which the model is written from. Gives the ledges too, for what grows on them. */
export function cliff(foot: readonly Foot[], at: Foot, steps: readonly Step[] = STEPS): { faces: Face[]; ledges: V[][] } {
  const faces: Face[] = [], ledges: V[][] = [];
  let line: V[] = foot.map(f => [f.x - at.x, at.y - f.y, 0]);
  steps.forEach((s, n) => {
    // the wall: two rows of pieces, the points between them pushed in and out
    const rise = line.map((_, i) => s.high + s.rough * drift(i, 3, 20 + n) + 5 * roll(i, n, 21)), ROWS = 2;
    const rowsOf: V[][] = [line];
    for (let j = 1; j <= ROWS; j++) rowsOf.push(line.map((p, i): V => {
      const f = j / ROWS, up = must(rise[i], 'a height'), in_ = j < ROWS ? 1 : 0.4;
      return [p[0] + 7 * in_ * roll(i, j + n * 7, 31), p[1] + s.lean * f + 5 * in_ * roll(i, j + n * 7, 32), p[2] + up * f + 9 * in_ * roll(i, j + n * 7, 33)];
    }));
    // how far along the cliff each column is, measured on its foot, so the picture is not squeezed where it turns
    const along: number[] = [];
    line.forEach((p, i) => { const q = line[i - 1]; along.push(q ? must(along[i - 1], 'the column before') + Math.hypot(p[0] - q[0], (p[1] - q[1]) * 0.8) : n * 23); });
    for (let j = 0; j < ROWS; j++) for (let i = 0; i + 1 < line.length; i++) {
      const lo = must(rowsOf[j], 'a row'), hi = must(rowsOf[j + 1], 'a row');
      const tl = must(hi[i], 'a point'), tr = must(hi[i + 1], 'a point'), bl = must(lo[i], 'a point'), br = must(lo[i + 1], 'a point');
      const ul = must(along[i], 'a column'), ur = must(along[i + 1], 'a column'), u0 = CLIFF.x + wrap(ul, CLIFF.tile) - ul;
      const v = (q: V): number => -(q[1] + q[2]), top = Math.min(v(tl), v(tr)), v0 = CLIFF.y + wrap(top, CLIFF.tall) - top;
      const uv = (q: V, u: number): UV => [u + u0, v(q) + v0];
      faces.push(lay(tl, tr, bl, br, [uv(tl, ul), uv(tr, ur), uv(bl, ul), uv(br, ur)], 0.93 + 0.07 * roll(i, j + n * 5, 41), n > 0 || j > 0));
    }
    // the ledge on top, back to the foot of the next wall
    const rim = must(rowsOf[ROWS], 'the top row'), last = n === steps.length - 1;
    const back = rim.map((p, i): V => [p[0], p[1] + (last ? s.deep : Math.max(7, s.deep + s.rough * drift(i, 4, 50 + n))), p[2] + 2]);
    for (let i = 0; i + 1 < rim.length; i++) {
      const tl = must(back[i], 'a point'), tr = must(back[i + 1], 'a point'), bl = must(rim[i], 'a point'), br = must(rim[i + 1], 'a point');
      const u = Math.min(tl[0], bl[0]), v = Math.min(-tl[1], -tr[1]), u0 = LEDGE.x + wrap(u, LEDGE.tile) - u, v0 = LEDGE.y + wrap(v, LEDGE.tile) - v;
      const uv = (q: V): UV => [q[0] + u0, Math.min(LEDGE.y + LEDGE.h, -q[1] + v0)];
      faces.push(lay(tl, tr, bl, br, [uv(tl), uv(tr), uv(bl), uv(br)], 0.8, true));
    }
    ledges.push(rim.map((p, i): V => { const q = must(back[i], 'a point'); return [p[0], (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]; }));
    line = back;
  });
  return { faces, ledges };
}

/** A copy of another model standing at `at`, `size` times as big, wearing its own picture. */
const planted = (m: Model, path: string, at: V, size: number): Face[] => m.faces.map(f => {
  const [a, b, c, d] = f.p, put = (q: V): V => [q[0] * size + at[0], q[1] * size + at[1], q[2] * size + at[2]];
  return { ...f, p: [put(a), put(b), put(c), put(d)], tex: f.tex ?? path, flat: true };
});

/** What grows on the ledges: small, so the mountain reads as tall. */
function growth(ledges: readonly V[][]): Face[] {
  const out: Face[] = [];
  ledges.slice(0, 3).forEach((ledge, n) => ledge.forEach((at, i) => {
    const r = spotHash(i + 7, n, 61);
    if (r < 0.2) out.push(...planted(pine(i % 4), 'props/pine.png', at, 0.42 + 0.16 * spotHash(i, n, 62)));
    else if (r < 0.34) out.push(...planted(bush(), 'props/bush.png', at, 0.6 + 0.2 * spotHash(i, n, 62)));
  }));
  return out;
}

function rockface(): Model {
  const rows: number[] = [];
  for (let c = 0; c <= mountain.cols; c++) { let r = 0; while (cornerAt(mountain, c, r + 1) === 'rock') r++; rows.push(r); }
  const { faces, ledges } = cliff(cliffFoot(rows, [{ x0: MOUTH.x - 34, x1: MOUTH.x + 34, y: MOUTH.y - 24 }]), ROCK_AT);
  return { faces: [...faces, ...spur([MOUTH.x - ROCK_AT.x, ROCK_AT.y - MOUTH.y, 0]), ...growth(ledges)], windows: [], foot: [0, 0] };
}

/** The spur of rock the mine's mouth is cut into: it stands out from the cliff over and beside the mouth's timbers, uneven, and runs back into the cliff. `at` is the mouth's foot from the model's own. */
function spur(at: V): Face[] {
  const faces: Face[] = [], rows: V[][] = [ // from the brow over the timbers back to the cliff; at either end it comes down to the ground
    [[-31, 1, 0], [-29, 1, 47], [-17, 0.5, 58], [-3, 0.5, 57], [11, 0.5, 58], [28, 1, 49], [31, 1, 0]],
    [[-37, 5, 0], [-32, 6, 55], [-18, 5, 69], [-2, 7, 65], [13, 4, 71], [31, 6, 58], [36, 5, 0]],
    [[-46, 15, 0], [-41, 17, 59], [-21, 19, 73], [-1, 20, 69], [15, 18, 75], [40, 17, 61], [45, 15, 0]],
    [[-47.5, 40, 0], [-47, 41, 60], [-24, 38, 73], [-1, 38, 70], [18, 38, 74], [47, 41, 62], [47.5, 40, 0]],
  ];
  rows.forEach((near, j) => {
    const far = rows[j + 1];
    if (!far) return;
    for (let i = 0; i + 1 < near.length; i++) {
      const p = [must(far[i], 'a point'), must(far[i + 1], 'a point'), must(near[i], 'a point'), must(near[i + 1], 'a point')] as const, put = (q: V): V => [q[0] + at[0], q[1] + at[1], q[2] + at[2]];
      // round the ends the picture is carried by how far back it goes
      const uv = (q: V): UV => [CLIFF.x + 104 + q[0] * 1.05, CLIFF.y + 140 - q[1] - q[2]];
      faces.push(lay(put(p[0]), put(p[1]), put(p[2]), put(p[3]), [uv(p[0]), uv(p[1]), uv(p[2]), uv(p[3])], 0.9 + 0.05 * roll(i, j, 71), j > 0));
    }
  });
  return faces;
}

/**
 * The mine's mouth: the rock round it, the timbers a little in front of the rock, and the
 * way in, a real hole with its floor running back into the dark. The spur it is cut into is the mountain's (`spur`).
 */
function mouth(): Model {
  const k = new Kit(33, 60), IN = 15.5;
  // the rock as drawn, round an arched opening
  k.wall(0, 0, 20, 60, 0).wall(47, 0, 66, 60, 0).wall(20, 0, 47, 17, 0);
  k.fit3([20, 17, 0], [20, 28, 0], [28, 17, 0]).fit3([47, 17, 0], [39, 17, 0], [47, 28, 0]);
  // the way in: the floor as drawn, and the dark behind it
  k.lid(19, 44, 48, 60, 0.5).wall(19, 17, 48, 44, IN);
  const dark = T(24, 30, 8, 10);
  k.side(1, -13, 0, IN, 0, 43, dark).side(-1, 14, 0, IN, 0, 43, dark);
  k.quad([-13, IN, 43], [14, IN, 43], [-13, 0, 43], [14, 0, 43], dark); // (its roof is never seen, but without it the sun shines through)
  // the timbers, the lantern hanging from them, and the boulders at their feet
  k.face([13, 14, -2], [18, 14, -2], [17, 51, -2], [20, 51, -2]).face([48, 14, -2], [53, 14, -2], [47, 57, -2], [51, 57, -2]);
  k.wall(9, 10, 58, 14, -4).tiled([-24, 0, 54], [25, 0, 54], [-24, -4, 54], [25, -4, 54], T(12, 10, 40, 1.5));
  k.wall(49, 16, 58, 28, -5);
  k.puff(1, 46, 21, 60, -2, 5, 4).puff(48, 48, 65, 58, -2, 5, 4);
  return k.m;
}

export const MOUNTAIN_SOURCES: Readonly<Record<string, Model[]>> = {
  'props/mountain.png': [rockface()],
  'props/mine-mouth.png': [mouth()],
};
