// The models of the growing town: the huts, the stone houses and the walls they are raised from, the newcomers'
// buildings, and the looks of the tower as it is rebuilt. Fitted to their pictures (scripts/growthart.py) with the
// same kit as every other model (models.ts), and written by the same `npm run models`. The stone houses keep the
// outline of the houses they were painted from, so they are those houses' models in another picture.
import type { Face, Model, UV, V } from '../../src/engine/modelFile';
import { must } from '../../src/must';
import { cottage, farmhouse, gableFront, inn, Kit, smithy, T } from './models';

/** How many courses a building goes up in: its laid stones, then one more look for each earth spell until its walls are up. */
const SHARES = [0, 0.4, 0.72, 1] as const;
/** How high the laid stones stand before the first spell. */
const LAID = 9;

const lerp = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const lerpUv = (a: UV, b: UV, k: number): UV => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

/** A face with everything above height `h` cut off, or null if nothing is left. Every wall face is upright, so each of its two sides is cut where it passes `h`. */
function below(f: Face, h: number): Face | null {
  const [tl, tr, bl, br] = f.p, [a, b, c, d] = f.uv;
  if (Math.min(bl[2], br[2]) >= h) return null;
  const cut = (top: V, foot: V): number => top[2] <= h ? 0 : Math.min(1, (top[2] - h) / Math.max(0.001, top[2] - foot[2]));
  const l = cut(tl, bl), r = cut(tr, br);
  return { ...f, p: [lerp(tl, bl, l), lerp(tr, br, r), bl, br], uv: [lerpUv(a, c, l), lerpUv(b, d, r), c, d] };
}

/** How far below the top of the walls the boards inside lie. */
const SUNK = 26;

/** A building's walls at each course: cut off level and open at the top, so the far wall's inside shows over a boarded floor. */
function courses(walls: Model, halfW: number, deep: number, eave: number): Model[] {
  const top = Math.max(...walls.faces.flatMap(f => f.p.map(q => q[2])));
  return SHARES.map(share => {
    const h = LAID + (top - LAID) * share, rim = Math.min(h, eave) - 1.5, lid = Math.max(1, rim - SUNK);
    const k = new Kit(must(walls.foot, 'where the walls stand')[0], must(walls.foot, 'where the walls stand')[1]);
    const w = halfW - 2, thick = 7;
    // (the first stones are only an outline on the ground)
    if (share > 0) k.tiled([-w, deep, lid], [w, deep, lid], [-w, 5, lid], [w, 5, lid], T(0, 0, 32, 32), 0.62, 1);
    const floor = k.m.faces.length, cut = T(3, 26, 48, 11);
    k.tiled([-w, deep, rim], [w, deep, rim], [-w, deep, share > 0 ? lid : 0], [w, deep, share > 0 ? lid : 0], cut, 0.86, 1);
    // the tops of the walls at the back and the two sides
    k.tiled([-w, deep + thick, rim], [w, deep + thick, rim], [-w, deep, rim], [w, deep, rim], cut, 1.1, 1);
    for (const x of [-w, w - thick]) k.tiled([x, deep, rim], [x + thick, deep, rim], [x, 3, rim], [x + thick, 3, rim], cut, 1.1, 1);
    k.m.faces.forEach((f, i) => { f.tex = i < floor ? BOARDS : STONES; });
    return { faces: [...walls.faces.flatMap(f => { const g = below(f, h); return g ? [g] : []; }), ...k.m.faces], windows: [], foot: walls.foot };
  });
}
/** The boards inside a building being raised, and the cut stone of its walls seen from there: pictures of their own. */
const BOARDS = 'props/boards.png', STONES = 'props/stone-stack.png';

function hut(): Model {
  // the farmhouse's gable cut down to 120 wide, its roof's far end 16 rows lower (growthart.py, `hut`)
  const k = new Kit(60, 166);
  gableFront(k, 120, 46, 98, 2, 0);
  // the side walls stand in under the eaves and stop short of the roof's far end, so neither shows past it
  k.wrap(-1, 9, 92, 166, 2, 47, 10, 25).wrap(1, 111, 92, 166, 2, 47, 110, 95);
  return k.m;
}

/** The pool before the bathhouse: a low round wall and its level top, as the well's ring. */
function pool(): Model {
  const k = new Kit(51.5, 38), H = 10;
  k.drum(51, 27, 0, 0, H, 16).lid(0, 0, 104, 55, H);
  return k.m;
}

/** The way gate: its ring standing on a stepped base, thick enough to throw a shadow. Up to height `h` only, for a ring still being raised. */
function gate(h = Infinity): Model {
  const k = new Kit(55.5, 120), D = 14, n = 14;
  // the ring's middle is 57 up and its mid line 43 out: where that line passes `h`, both of its sides stop
  const stop = h >= 100 ? null : Math.asin(Math.max(-1, Math.min(1, (57 - h) / 43))), turn = Math.PI * 2;
  const up = (a: number): boolean => stop !== null && Math.sin(a) < Math.sin(stop) - 1e-6;
  const at = (r: number, a: number): [number, number] => [55.5 + r * Math.cos(a), 58 + r * Math.sin(a)];
  k.block(12, 100, 100, 110, 2, 20, 0, 6, T(14, 102, 60, 7)).block(4, 109, 108, 121, -3, 30, 0, 6, T(14, 111, 60, 7));
  for (let i = 0; i < n; i++) {
    let a0 = turn * i / n, a1 = turn * (i + 1) / n;
    if (stop !== null && up(a0) && up(a1)) continue;
    if (stop !== null && up(a1)) a1 = Math.PI - stop;
    if (stop !== null && up(a0)) a0 = stop < 0 ? turn + stop : stop;
    const [ax, ay] = at(52.5, a0), [bx, by] = at(52.5, a1), [cx, cy] = at(33, a0), [dx, dy] = at(33, a1);
    k.face([ax, ay, 5], [bx, by, 5], [cx, cy, 5], [dx, dy, 5]);
    // the outside of the ring over its top and sides, and the inside seen through it at the foot
    const P = (x: number, y: number, back: number): V => [x - 55.5, back, 120 - y - 5];
    if (by < 104 && ay < 104) k.quad(P(ax, ay, 5 + D), P(bx, by, 5 + D), P(ax, ay, 5), P(bx, by, 5), T(38, 8, 14, 10), ay < 58 ? 0.94 : 0.7);
    if (cy > 40) k.quad(P(cx, cy, 5 + D), P(dx, dy, 5 + D), P(cx, cy, 5), P(dx, dy, 5), T(38, 8, 14, 10), 0.8);
  }
  return k.m;
}
/** The ring at each course: up both sides, with the crown left for the wind to set. */
const ringCourses = (): Model[] => SHARES.map(share => gate(LAID + 72 * share));

// How high the ruin's wall still stands at each edge between its pieces, left to right: the near half and the far
// one. scripts/growthart.py paints the picture to the same numbers.
const RUIN_NEAR = [150, 158, 140, 146, 124, 128, 112, 116, 104, 92, 98, 80, 86, 70, 78] as const;
const RUIN_FAR = [150, 172, 166, 182, 170, 176, 152, 160, 138, 144, 120, 126, 104, 96, 78] as const;

/** One half of a round wall of uneven height: the near half, or the far one seen from inside. */
function broken(k: Kit, heights: readonly number[], far: boolean, foot = 0): void {
  const n = heights.length - 1, at = (i: number, h: number): V => { const a = Math.PI * i / n; return [-70 * Math.cos(a), 27 + (far ? 27 : -27) * Math.sin(a), h]; };
  for (let i = 0; i < n; i++) k.same(at(i, must(heights[i], 'the ruin')), at(i + 1, must(heights[i + 1], 'the ruin')), at(i, foot), at(i + 1, foot), far ? 0.9 : 1);
}
const steps = (k: Kit): Kit => k.quad([-25, 0, 0.5], [25, 0, 0.5], [-25, -12, 0.5], [25, -12, 0.5], T(60, 334, 50, 12));

function towerRuin(): Model {
  const k = new Kit(85, 334);
  broken(k, RUIN_FAR, true, 60);
  broken(k, RUIN_NEAR, false);
  return steps(k).m;
}
function towerMended(): Model {
  const k = new Kit(85, 334);
  k.drum(70, 27, 27, 0, 130, 14).cone(77, 29, 27, 124, 200, T(70, 170, 30, 24), 12);
  return steps(k).window(79, 229, 93, 253, -0.5).m;
}
function towerOpen(): Model {
  const k = new Kit(85, 334), n = 14;
  k.drum(70, 27, 27, 0, 182, 14).drum(82, 31, 27, 178, 224, 14);
  // the floor the roof will stand on, and the far side's battlements seen from inside
  const at = (i: number, h: number): V => { const a = Math.PI * i / n; return [-79 * Math.cos(a), 27 + 29 * Math.sin(a), h]; };
  k.level(-74, 74, 0, 54, 205);
  for (let i = 0; i < n; i++) k.same(at(i, 230), at(i + 1, 230), at(i, 205), at(i + 1, 205));
  return steps(k).window(79, 183, 93, 205, -0.5).window(79, 229, 93, 253, -0.5).m;
}

/** The hand-made models of the growing town, by the sprite each one wears. The `walls-` ones hold a shape for each course. */
export const GROWTH_SOURCES: Readonly<Record<string, Model[]>> = {
  'props/hut-inn.png': [hut()], 'props/hut-cottage.png': [hut()], 'props/hut-smithy.png': [hut()], 'props/hut-farmhouse.png': [hut()],
  'props/stone-inn.png': [inn()], 'props/stone-cottage.png': [cottage()], 'props/stone-smithy.png': [smithy()], 'props/stone-farmhouse.png': [farmhouse()],
  'props/walls-inn.png': courses(inn(false), 101, 72, 86), 'props/walls-cottage.png': courses(cottage(false), 78, 61, 57),
  'props/walls-smithy.png': courses(smithy(false), 98, 72, 66), 'props/walls-farmhouse.png': courses(farmhouse(false), 87, 63, 58),
  'props/bathhouse.png': [cottage()], 'props/walls-bathhouse.png': courses(cottage(false), 78, 61, 57),
  'props/waygate.png': [gate()], 'props/walls-waygate.png': ringCourses(),
  'props/pool.png': [pool()], 'props/pool-full.png': [pool()], 'props/pool-hot.png': [pool()],
  'props/tower-ruin.png': [towerRuin()], 'props/tower-mended.png': [towerMended()], 'props/tower-open.png': [towerOpen()],
};
