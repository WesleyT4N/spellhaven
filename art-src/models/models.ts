// The source of the HD stage's models: the code that shapes each one, fitted to its sprite. This is art source,
// like a painting file: the game never runs it. `npm run models` (scripts/models.ts) runs it and writes each model
// to a glTF file under assets/models/ (see src/engine/modelFile.ts for the layout), and the game reads those.
// After changing a model here, run `npm run models`; tests/models.ts fails while a file differs from its source.
//
// The models are FITTED TO THE SPRITE'S DRAWN LINES. The stage is set up so that, in the middle of the screen, a
// point Y pixels back and H pixels up is drawn Y + H rows above its foot. So a corner the sprite draws at pixel
// (sx, sy) can stand at any depth Y, at height H = footY - sy - Y, and it still lands on its own pixel. Every face
// the sprite shows is given by such corners (`S` = [sx, sy, Y]): a roof's edges are the roof's edges as drawn, and
// the picture lies on the shape exactly as it was painted. Depth is the only thing chosen here. Faces the sprite
// does not show (side walls, the far slope of a roof, what a porch hides) are covered with a clean piece of the
// same picture: a strip of the front wall carried round the corner with its rows kept level, or a patch of tiles.
//
// A point is [X, Y, H]: X pixels right of the prop's foot point, Y pixels BACK from it (away from the viewer) and
// H pixels up. Texture places are in the sprite's own pixels. All the depths are Claude's, measured by eye.
import type { Model, UV, V } from '../../src/engine/modelFile';
import { FLIGHT, STAIRWELL } from '../../src/game/areas/room';
import { HATCH } from '../../src/game/areas/towerTop';
import { WORK_HATCH } from '../../src/game/areas/workshop';
import { must } from '../../src/must';

/** A corner as the sprite draws it: its pixel (sx, sy), and how far back it stands. */
type S = [number, number, number];
/** The same done to each of a quad's four corners. */
const four = <T, U>(q: readonly [T, T, T, T], f: (t: T) => U): [U, U, U, U] => [f(q[0]), f(q[1]), f(q[2]), f(q[3])];
/** A tree's shape number picks one of a list of settings, going round again past its end. */
const nth = (list: readonly number[], kind: number): number => must(list[kind % list.length], 'a setting for this shape');
/** How a fitted face differs from the plain picture: darker or lighter, or wearing the picture from `dx`, `dy` pixels away (to cover what something nearer hides). */
interface Fit { shade?: number; dx?: number; dy?: number }
/** A piece of the sprite: x, y, width, height. */
interface Tex { x: number; y: number; w: number; h: number }

export const T = (x: number, y: number, w: number, h: number): Tex => ({ x, y, w, h });
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** How long an edge looks on the screen: sideways by its width, otherwise by how far back and up it goes together. */
const span = (a: V, b: V): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1] + a[2] - b[2]), Math.hypot(a[1] - b[1], a[2] - b[2]) * 0.8);

/** Builds one model. `fx`, `fy` is the sprite's foot point, so a piece of the sprite can be stood up exactly where it is drawn. */
export class Kit {
  readonly m: Model;
  constructor(readonly fx: number, readonly fy: number) { this.m = { faces: [], windows: [], foot: [fx, fy] }; }

  /** A face with a piece of the sprite stretched over it. */
  quad(tl: V, tr: V, bl: V, br: V, t: Tex, shade = 1): this {
    this.m.faces.push({ p: [tl, tr, bl, br], uv: [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]], shade });
    return this;
  }
  /** A face covered with a patch laid as tiles, every other one mirrored so the joins do not show. `scale` makes the tiles bigger. */
  tiled(tl: V, tr: V, bl: V, br: V, t: Tex, shade = 1, scale = 1): this {
    const nu = Math.max(1, Math.round(span(tl, tr) / (t.w * scale))), nv = Math.max(1, Math.round(span(tl, bl) / (t.h * scale)));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const at = (u: number, v: number): V => mix(mix(tl, tr, u), mix(bl, br, u), v);
      const u0 = i % 2 ? t.x + t.w : t.x, u1 = i % 2 ? t.x : t.x + t.w, v0 = j % 2 ? t.y + t.h : t.y, v1 = j % 2 ? t.y : t.y + t.h;
      this.m.faces.push({ p: [at(i / nu, j / nv), at((i + 1) / nu, j / nv), at(i / nu, (j + 1) / nv), at((i + 1) / nu, (j + 1) / nv)], uv: [[u0, v0], [u1, v0], [u0, v1], [u1, v1]], shade });
    }
    return this;
  }
  /** A triangle: its top and the two ends of its base, with the sprite's point for each. */
  tri(top: V, bl: V, br: V, uvTop: UV, uvBl: UV, uvBr: UV, shade = 1): this {
    this.m.faces.push({ p: [top, top, bl, br], uv: [uvTop, uvTop, uvBl, uvBr], shade });
    return this;
  }
  /** A triangle filled with a plain patch. */
  triOf(top: V, bl: V, br: V, t: Tex, shade = 1): this {
    return this.tri(top, bl, br, [t.x + t.w / 2, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h], shade);
  }
  /** Where a corner of the sprite stands. */
  P(s: S): V { return [s[0] - this.fx, s[2], this.fy - s[1] - s[2]]; }
  /** A fitted face: four corners of the sprite, each at its own depth, wearing the picture between them as drawn. */
  face(tl: S, tr: S, bl: S, br: S, o: Fit = {}): this {
    const dx = o.dx ?? 0, dy = o.dy ?? 0, uv = (s: S): UV => [s[0] + dx, s[1] + dy];
    this.m.faces.push({ p: [this.P(tl), this.P(tr), this.P(bl), this.P(br)], uv: [uv(tl), uv(tr), uv(bl), uv(br)], shade: o.shade ?? 1 });
    return this;
  }
  /** A fitted triangle. */
  fit3(a: S, b: S, c: S, o: Fit = {}): this { return this.face(a, a, b, c, o); }
  /** An upright piece of the sprite, from (x0, y0) to (x1, y1), standing at depth `y`. */
  wall(x0: number, y0: number, x1: number, y1: number, y: number, o: Fit = {}): this {
    return this.face([x0, y0, y], [x1, y0, y], [x0, y1, y], [x1, y1, y], o);
  }
  /** A piece of the sprite that leans: its top row stands at depth `yTop`, its bottom row at `yBot` (a roof slope, or with the top further back by its own height, a level top). */
  slope(x0: number, y0: number, x1: number, y1: number, yTop: number, yBot: number, o: Fit = {}): this {
    return this.face([x0, y0, yTop], [x1, y0, yTop], [x0, y1, yBot], [x1, y1, yBot], o);
  }
  /** A piece of the sprite lying level, its bottom row at depth `yFront`. */
  flat(x0: number, y0: number, x1: number, y1: number, yFront: number, o: Fit = {}): this {
    return this.slope(x0, y0, x1, y1, yFront + (y1 - y0), yFront, o);
  }
  /** A piece of the sprite lying level at height `h`. */
  lid(x0: number, y0: number, x1: number, y1: number, h: number, o: Fit = {}): this { return this.flat(x0, y0, x1, y1, this.fy - y1 - h, o); }
  /** A window: an upright piece at depth `y` that is lit from inside at night. */
  window(x0: number, y0: number, x1: number, y1: number, y: number): this {
    const s: [S, S, S, S] = [[x0, y0, y], [x1, y0, y], [x0, y1, y], [x1, y1, y]];
    this.m.windows.push({ p: four(s, q => this.P(q)), uv: four(s, (q): UV => [q[0], q[1]]), shade: 1 });
    return this;
  }
  /**
   * A wall the sprite does not show, round the corner from one it does: it faces left (dir -1) or right (dir 1) at
   * the sprite's column `sx`, runs back from depth y0 to y1, and wears the sprite's rows `top` to `bot` kept level
   * with the front wall, so beams and courses of stone carry on round the corner. Across, it repeats the strip of
   * columns from `near` (at the corner) to `far`, turned over each time so the joins do not show.
   */
  wrap(dir: -1 | 1, sx: number, top: number, bot: number, y0: number, y1: number, near: number, far: number, shade = dir < 0 ? 0.74 : 0.8): this {
    const x = sx - this.fx, h1 = this.fy - top - y0, h0 = this.fy - bot - y0, w = Math.abs(far - near), n = Math.max(1, Math.round((y1 - y0) / w));
    for (let i = 0; i < n; i++) {
      const ya = y0 + (y1 - y0) * i / n, yb = y0 + (y1 - y0) * (i + 1) / n, ua = i % 2 ? far : near, ub = i % 2 ? near : far;
      const front: [V, V, UV, UV] = [[x, ya, h1], [x, ya, h0], [ua, top], [ua, bot]], back: [V, V, UV, UV] = [[x, yb, h1], [x, yb, h0], [ub, top], [ub, bot]];
      const [l, r] = dir < 0 ? [back, front] : [front, back];
      this.m.faces.push({ p: [l[0], r[0], l[1], r[1]], uv: [l[2], r[2], l[3], r[3]], shade });
    }
    return this;
  }
  /**
   * A box the sprite shows from the front: its front face as drawn at depth `y`, `deep` pixels of side wall carried
   * round from the strips just inside its edges, and its top. With `lid` rows given, the sprite draws the top above
   * the front face and it is laid level as drawn; otherwise the top is the front's top rows laid as tiles.
   */
  block(x0: number, y0: number, x1: number, y1: number, y: number, deep: number, lid = 0, strip = Math.min(6, (x1 - x0) / 2), topT?: Tex): this {
    this.wall(x0, y0 + lid, x1, y1, y).wrap(-1, x0, y0 + lid, y1, y, y + deep, x0 + 1, x0 + 1 + strip).wrap(1, x1, y0 + lid, y1, y, y + deep, x1 - 1, x1 - 1 - strip);
    if (lid) return this.flat(x0, y0, x1, y0 + lid, y);
    const h = this.fy - y0 - y, a = x0 - this.fx, b = x1 - this.fx;
    return this.tiled([a, y + deep, h], [b, y + deep, h], [a, y, h], [b, y, h], topT ?? T(x0 + 1, y0 + 1, x1 - x0 - 2, Math.min(deep, y1 - y0 - 2)), 1.06);
  }
  /**
   * Something round and soft (a tree's crown, a bush, a rock): the piece of the sprite from (x0, y0) to (x1, y1)
   * swollen toward the viewer like the near half of a ball, `bulge` pixels at its middle, about depth `y`. With
   * `sway` it moves in the wind, the top most.
   */
  puff(x0: number, y0: number, x1: number, y1: number, y: number, bulge: number, n = 5, sway = 0): this {
    const top = this.fy - y0, at = (i: number, j: number): S => {
      const u = i / n * 2 - 1, v = j / n * 2 - 1;
      return [x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * j / n, y - bulge * Math.sqrt(Math.max(0, 1 - u * u - v * v))];
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const s: [S, S, S, S] = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
      this.face(s[0], s[1], s[2], s[3]);
      const added = this.m.faces[this.m.faces.length - 1];
      if (sway && added) added.sway = four(s, q => sway * Math.max(0, this.P(q)[2]) / top);
    }
    return this;
  }
  /** A wall facing left (dir -1) or right (dir 1) at `x`, from depth y0 (front) to y1, with the texture's `corner` edge at the front. */
  side(dir: -1 | 1, x: number, y0: number, y1: number, h0: number, h1: number, t: Tex, shade = 0.76, tile = false): this {
    // seen from outside, the left wall's front edge is on its right and the right wall's on its left
    const front: [V, V] = [[x, y0, h1], [x, y0, h0]], back: [V, V] = [[x, y1, h1], [x, y1, h0]];
    const [tl, tr, bl, br] = dir < 0 ? [back[0], front[0], back[1], front[1]] : [front[0], back[0], front[1], back[1]];
    if (tile) return this.tiled(tl, tr, bl, br, t, shade);
    const flip = dir < 0 ? T(t.x + t.w, t.y, -t.w, t.h) : t;
    return this.quad(tl, tr, bl, br, flip, shade);
  }
  /** A face that wears exactly the piece of the sprite it covers when seen from the front: for curved walls, which are drawn in the round. */
  same(tl: V, tr: V, bl: V, br: V, shade = 1): this {
    const uv = (q: V): UV => [this.fx + q[0], this.fy - q[1] - q[2]];
    this.m.faces.push({ p: [tl, tr, bl, br], uv: [uv(tl), uv(tr), uv(bl), uv(br)], shade });
    return this;
  }
  /** The half of a round wall that faces the viewer: an oval `rx` wide and `ry` deep about depth `cy`, from height h0 to h1, in `n` flat pieces. */
  drum(rx: number, ry: number, cy: number, h0: number, h1: number, n = 10, cx = 0): this {
    const at = (i: number, h: number): V => { const a = Math.PI * i / n; return [cx - rx * Math.cos(a), cy - ry * Math.sin(a), h]; };
    for (let i = 0; i < n; i++) this.same(at(i, h1), at(i + 1, h1), at(i, h0), at(i + 1, h0));
    return this;
  }
  /** A round pointed roof: the half toward the viewer as drawn, the far half covered with a patch. */
  cone(rx: number, ry: number, cy: number, h0: number, top: number, t: Tex, n = 10): this {
    const at = (i: number): V => { const a = Math.PI * i / n; return [-rx * Math.cos(a), cy - ry * Math.sin(a), h0]; };
    const apex: V = [0, cy, top];
    for (let i = 0; i < n; i++) this.same(apex, apex, at(i), at(i + 1));
    for (let i = n; i < 2 * n; i++) this.triOf(apex, at(i), at(i + 1), t, 0.7);
    return this;
  }
  /**
   * A clump of leaves: an oval of the sprite about (cx, cy), `rx` by `ry` pixels, standing out as a low dome. Its rim
   * lies at the depths `rim` gives (so it can sit just proud of what is behind it) and its middle `bulge` nearer.
   * It throws no shadow of its own: the crown behind it does.
   */
  clump(cx: number, cy: number, rx: number, ry: number, rim: (sx: number, sy: number) => number, bulge: number, n = 8): this {
    const c: S = [cx, cy, rim(cx, cy) - bulge], at = (i: number): S => { const a = Math.PI * 2 * i / n, x = cx + rx * Math.cos(a), y = cy + ry * Math.sin(a); return [x, y, rim(x, y)]; };
    for (let i = 0; i < n; i++) { this.fit3(c, at(i), at(i + 1)); const added = this.m.faces[this.m.faces.length - 1]; if (added) added.flat = true; }
    return this;
  }
  /** One tier of a conifer: the near half of a cone, its point at the sprite's (cx, top) and its skirt `rx` wide reaching down to row `bot` in front, about depth `y`. */
  tier(cx: number, top: number, bot: number, rx: number, ry: number, y: number, n = 6): this {
    const apex: V = [cx - this.fx, y, this.fy - top - y], h = this.fy - bot - y + ry;
    const at = (i: number): V => { const a = Math.PI * i / n; return [cx - this.fx - rx * Math.cos(a), y - ry * Math.sin(a), h]; };
    for (let i = 0; i < n; i++) this.same(apex, apex, at(i), at(i + 1));
    return this;
  }
  /**
   * A ball of leaves that is its own thing in space, not a piece of this prop's picture: a round dome `r` across its
   * half, standing at `c` and swelling toward the viewer, wearing the round picture `of` (another sprite: its file,
   * the middle of its ball and the ball's radius there). `shape` makes it an uneven oval.
   */
  ball(c: V, r: number, of: { path: string; x: number; y: number; r: number }, shade = 1, shape: { wide?: number; tall?: number; tilt?: number; lumps?: number; turn?: number } = {}, n = 16): this {
    const wide = shape.wide ?? 1, tall = shape.tall ?? 1, tilt = shape.tilt ?? 0, lumps = shape.lumps ?? 0, turn = shape.turn ?? 0, ct = Math.cos(tilt), st = Math.sin(tilt);
    const mid: V = [c[0], c[1] - r * 0.38, c[2] + r * 0.1], at = (i: number): [V, UV] => {
      // the rim is an oval, tipped over and pushed in and out a little, so no two clumps have the same outline
      const a = Math.PI * 2 * i / n, k = (1 + lumps * Math.sin(a * 3 + turn) + lumps * 0.6 * Math.sin(a * 5 + turn * 2.3));
      const x = r * k * wide * Math.cos(a), h = r * k * tall * Math.sin(a);
      return [[c[0] + x * ct - h * st, c[1], c[2] + x * st + h * ct], [of.x + of.r * 0.86 * Math.cos(a), of.y - of.r * 0.86 * Math.sin(a)]]; // the picture stops inside its own dark outline: clumps of one crown run together
    };
    for (let i = 0; i < n; i++) {
      const [pa, ua] = at(i), [pb, ub] = at(i + 1);
      this.m.faces.push({ p: [mid, mid, pa, pb], uv: [[of.x, of.y], [of.x, of.y], ua, ub], shade, tex: of.path });
    }
    return this;
  }
  /**
   * One tier of a conifer, all the way round: a ring of `n` flat faces from radius r1 at height h1 down and out to
   * r0 at h0, about depth `y`. The piece `t` of the sprite is carried round the half toward the viewer and again,
   * turned over, round the far half; each face is lit by where it looks, brightest up and to the left.
   */
  ring(y: number, h0: number, r0: number, h1: number, r1: number, t: Tex, n = 10, dim = 1, uneven = 0, turn = 0, off = 0, whole = false): this {
    // `uneven` lets the boughs reach out and droop by different amounts round the ring; `off` sets the ring to one side of the trunk
    const at = (i: number, r: number, h: number): V => { const a = Math.PI * 2 * i / n, k = r === r0 ? 1 + uneven * Math.sin(i * 2.4 + turn) : 1; return [off - r * k * Math.cos(a), y - r * k * Math.sin(a), h - (r === r0 ? uneven * 14 * Math.sin(i * 1.7 + turn * 2) : 0)]; };
    const u = (i: number): number => { if (!whole) return i % 2 ? t.x + t.w : t.x; const f = i / n * 2; return t.x + t.w * (f <= 1 ? f : 2 - f); }; // (`whole`: the piece once round each half instead)
    // the piece is laid once on each face, turned over on every other one so the joins match
    for (let i = 0; i < n; i++) {
      const a = Math.PI * 2 * (i + 0.5) / n, lit = Math.sin(a) > -0.2 ? 0.66 + 0.34 * Math.max(0, Math.cos(a - 0.9)) : 0.56;
      this.m.faces.push({ p: [at(i, r1, h1), at(i + 1, r1, h1), at(i, r0, h0), at(i + 1, r0, h0)], uv: [[u(i), t.y], [u(i + 1), t.y], [u(i), t.y + t.h], [u(i + 1), t.y + t.h]], shade: Math.min(1, lit * dim) });
    }
    return this;
  }
  /** Makes every face added since `from` move in the wind, the higher the more (`k` at height `top`). */
  windy(from: number, k: number, top: number): this {
    for (const f of this.m.faces.slice(from)) f.sway = four(f.p, q => k * Math.max(0, q[2]) / top);
    return this;
  }
  /** A flat piece lying level at height `h`, wearing the sprite as drawn. */
  level(x0: number, x1: number, y0: number, y1: number, h: number): this {
    return this.same([x0, y1, h], [x1, y1, h], [x0, y0, h], [x1, y0, h]);
  }
}

/** A long roof whose ridge runs left to right, with the roof of a gabled bay running out of its middle toward the viewer. Rows and columns are the sprite's. */
interface Cross {
  x0: number; x1: number;            // the roof's left and right edges
  cap: number; top: number;          // the ridge cap's top row, and the row where the slope starts under it
  eave: number;                      // the row of the front eave
  ridgeY: number; eaveY: number; back: number; // how far back the ridge, the front eave and the far eave stand
  l: number; r: number;              // the bay's roof, left and right edges
  capL: number; capR: number;        // its ridge cap
  meet: number; bayEave: number;     // the rows where its ridge and its eaves run into the long roof
  cl: number; cr: number; cRow: number; bRow: number; frontY: number; // its front edge: the eave ends (cl, cRow) and (cr, cRow), the ridge end at bRow, at depth frontY
  patch: Tex;                        // tiles for the far slope
}
function crossRoof(k: Kit, c: Cross): void {
  const yAt = (row: number): number => c.ridgeY + (c.eaveY - c.ridgeY) * (row - c.top) / (c.eave - c.top);
  const bot = c.eave + 1, yb = yAt(bot), A = yAt(c.meet), D = yAt(c.bayEave), f = c.frontY;
  // the long slope as drawn: either side of the bay, above it, and the two corners beside its ridge
  k.slope(c.x0, c.top, c.l, bot, c.ridgeY, yb).slope(c.r, c.top, c.x1, bot, c.ridgeY, yb).slope(c.l, c.top, c.r, c.meet, c.ridgeY, A);
  k.fit3([c.capL, c.meet, A], [c.l, c.meet, A], [c.l, c.bayEave, D]).fit3([c.capR, c.meet, A], [c.r, c.meet, A], [c.r, c.bayEave, D]);
  // the bay's roof: two slopes and the ridge cap between them, from the long roof out to the bay's front
  k.face([c.l, c.bayEave, D], [c.capL, c.meet, A], [c.cl, c.cRow, f], [c.capL, c.bRow, f]);
  k.face([c.capL, c.meet, A], [c.capR, c.meet, A], [c.capL, c.bRow, f], [c.capR, c.bRow, f]);
  k.face([c.capR, c.meet, A], [c.r, c.bayEave, D], [c.capR, c.bRow, f], [c.cr, c.cRow, f]);
  // the ridge cap, standing along the ridge, and the far slope
  k.wall(c.x0, c.cap, c.x1, c.top, c.ridgeY);
  const a = c.x0 - k.fx, b = c.x1 - k.fx, rh = k.fy - c.top - c.ridgeY, eh = k.fy - c.eave - c.eaveY;
  k.tiled([b, c.ridgeY, rh], [a, c.ridgeY, rh], [b, c.back, eh], [a, c.back, eh], c.patch, 0.68);
}

/** The inn. Without its `roof` it is the walls alone, as they stand while it is being raised (growth.ts); so with the next three. */
export function inn(roof = true): Model {
  const k = new Kit(109, 196), D = 72, plaster = T(152, 118, 4, 10);
  // the walls as drawn, and the bay with the door standing out from them
  k.wall(8, 98, 72, 192, 4).wall(148, 98, 211, 192, 4);
  k.face([108, 113, -2], [112, 113, -2], [71, 150, -2], [148, 150, -2]).wall(71, 150, 149, 198, -2);
  k.wrap(-1, 72, 150, 198, -2, 4, 73, 78).wrap(1, 148, 150, 198, -2, 4, 147, 142);
  k.triOf([-38, 4, 91], [-38, 4, 48], [-38, -2, 48], plaster, 0.76).triOf([39, 4, 91], [39, -2, 48], [39, 4, 48], plaster, 0.8);
  // the end walls, with the front's beams and stone base carried round, and their gables
  k.wrap(-1, 8, 106, 192, 4, D, 9, 21).wrap(1, 211, 106, 192, 4, D, 210, 198);
  k.triOf([-101, 36, 117], [-101, D, 86], [-101, 4, 86], plaster, 0.76).triOf([102, 36, 117], [102, 4, 86], [102, D, 86], plaster, 0.8);
  if (!roof) return k.m;
  crossRoof(k, { x0: 1, x1: 219, cap: 38, top: 43, eave: 105, ridgeY: 36, eaveY: 0, back: D, l: 71, r: 148, capL: 108, capR: 112, meet: 70, bayEave: 104,
    cl: 71, cr: 148, cRow: 150, bRow: 113, frontY: -2, patch: T(14, 48, 48, 44) });
  // the chimneys behind the ridge: brick, a stone cap with its top as drawn, and the pots standing on it
  k.block(22, 27, 40, 46, 37, 10).block(19, 12, 42, 26, 36, 10, 8).wall(23, 3, 29, 19, 41).wall(32, 5, 38, 19, 41);
  k.block(179, 27, 198, 46, 37, 10).block(176, 13, 200, 26, 36, 10, 7).wall(181, 5, 188, 19, 41).wall(190, 1, 198, 19, 41);
  k.window(33, 110, 60, 130, 4).window(37, 150, 66, 170, 4).window(160, 110, 188, 130, 4).window(157, 150, 186, 170, 4);
  k.window(84, 157, 90, 168, -2).window(129, 157, 135, 168, -2).window(106, 124, 115, 137, -2);
  return k.m;
}

export function cottage(roof = true): Model {
  const k = new Kit(86, 177), D = 61, plaster = T(152, 122, 6, 12);
  k.wall(8, 106, 50, 173, 5).wall(122, 106, 166, 173, 5);
  k.face([79, 86, -1], [92, 86, -1], [52, 133, -1], [119, 133, -1]).wall(49, 133, 123, 179, -1);
  k.wrap(-1, 50, 133, 179, -1, 5, 51, 57).wrap(1, 122, 133, 179, -1, 5, 121, 115);
  k.triOf([-36, 5, 64], [-36, 5, 45], [-36, -1, 45], plaster, 0.76).triOf([36, 5, 64], [36, -1, 45], [36, 5, 45], plaster, 0.8);
  k.wrap(-1, 8, 115, 173, 5, D, 9, 23).wrap(1, 165, 115, 173, 5, D, 164, 150);
  k.triOf([-78, 33, 115], [-78, D, 57], [-78, 5, 57], plaster, 0.76).triOf([79, 33, 115], [79, 5, 57], [79, D, 57], plaster, 0.8);
  if (!roof) return k.m;
  crossRoof(k, { x0: 1, x1: 173, cap: 20, top: 29, eave: 113, ridgeY: 33, eaveY: 1, back: D + 4, l: 47, r: 124, capL: 79, capR: 92, meet: 45, bayEave: 112,
    cl: 52, cr: 119, cRow: 133, bRow: 86, frontY: -1, patch: T(10, 50, 30, 50) });
  // the chimney at the east end, standing in the front slope
  k.block(153, 18, 173, 58, 27, 12).block(152, 2, 173, 18, 26, 14);
  k.window(31, 124, 45, 142, 5).window(77, 102, 95, 122, -1).window(131, 124, 147, 142, 5);
  return k.m;
}

/**
 * A house whose gable faces the viewer: the whole front as drawn, standing at depth `y`, and the two slopes of the
 * roof running back from the line the sprite draws along its front edge (from the ridge end at (mid, apex) down to
 * (0, foot)), each one flat. `backTop` is the row of the ridge's far end. Returns how far back a point of the east
 * slope stands, for what is built on it.
 */
export function gableFront(k: Kit, w: number, apex: number, foot: number, y: number, backTop: number, roof = true): (sx: number, sy: number) => number {
  const mid = w / 2, a = (foot - apex) / mid, back = y + apex - backTop, depth = (sx: number, sy: number): number => back + backTop - sy + a * Math.abs(mid - sx);
  k.fit3([mid, apex, y], [0, foot, y], [w, foot, y]).wall(0, foot, w, k.fy + 4, y);
  if (!roof) return depth;
  const far = foot - (apex - backTop) - 0.5; // the row of the eave's far end, on the same flat slope
  k.face([mid, backTop, back], [mid, apex, y], [0, far, depth(0, far)], [0, foot, y]);
  k.face([mid, apex, y], [mid, backTop, back], [w, foot, y], [w, far, depth(w, far)]);
  return depth;
}

export function smithy(roof = true): Model {
  const k = new Kit(111, 225), on = gableFront(k, 224, 68, 158.5, 3, 0, roof);
  // the side walls: the front's stonework carried round, up to the beam under the eave
  k.wrap(-1, 13, 148, 222, 3, 72, 20, 52).wrap(1, 211, 148, 222, 3, 72, 204, 172);
  if (!roof) return k.m;
  // the round chimney stands in the east slope: clean slates where the sprite paints it on the roof, then the chimney itself
  k.face([150, 27, on(150, 27) - 0.4], [181, 49, on(181, 49) - 0.4], [150, 64, on(150, 64) - 0.4], [181, 64, on(181, 64) - 0.4], { dx: -31 });
  k.drum(14.5, 5, 55, 104, 167, 8, 54.5).level(40, 69, 50, 60, 167);
  k.window(101, 96, 123, 126, 2.6);
  return k.m;
}

export function farmhouse(roof = true): Model {
  const k = new Kit(99, 198), on = gableFront(k, 199, 62, 147, 2, 0, roof);
  k.wrap(-1, 12, 137, 198, 2, 63, 13, 29).wrap(1, 187, 137, 198, 2, 63, 186, 170);
  if (!roof) return k.m;
  // the stove pipe in the east slope
  k.face([167, 58, on(167, 58) - 0.4], [183, 71, on(183, 71) - 0.4], [167, 104, on(167, 104) - 0.4], [183, 104, on(183, 104) - 0.4], { dx: -20 });
  k.drum(7.5, 3, 31, 64, 123, 6, 76).level(68, 84, 28, 34, 123);
  k.window(91, 99, 108, 113, 1.6).window(34, 157, 53, 175, 1.6).window(147, 157, 166, 175, 1.6);
  return k.m;
}

function tower(): Model {
  const k = new Kit(85, 334);
  // a round shaft, a wider ring of battlements on top of it and a pointed roof, each wearing the sprite as drawn
  k.drum(70, 27, 27, 0, 182, 14).drum(82, 31, 27, 178, 224, 14).cone(64, 24, 27, 214, 312, T(60, 60, 30, 30), 12);
  k.quad([-25, 0, 0.5], [25, 0, 0.5], [-25, -12, 0.5], [25, -12, 0.5], T(60, 334, 50, 12));
  k.window(79, 183, 93, 205, -0.5).window(79, 229, 93, 253, -0.5);
  return k.m;
}

function well(): Model {
  const k = new Kit(26, 62), H = 12;
  // the stone ring and its top as drawn; where the sprite paints the bucket and posts across the top, clean dark water and stone instead
  k.drum(26, 15, 13, 0, H, 12).lid(0, 22, 52, 52, H);
  k.tiled([-8, 26, H + 0.2], [8, 26, H + 0.2], [-8, 6, H + 0.2], [8, 6, H + 0.2], T(14, 33, 4, 8));
  k.lid(9, 26, 13, 40, H + 0.2, { dx: -4 }).lid(39, 26, 43, 40, H + 0.2, { dx: 4 });
  // the posts, the bar and the bucket stand in the middle, under a small roof
  k.wall(9, 17, 13, 41, 13).wall(39, 17, 43, 41, 13).wall(13, 20, 39, 26, 13).wall(19, 25, 33, 44, 13);
  k.quad([-17, 13, 40], [-13, 13, 40], [-17, 13, 30], [-13, 13, 30], T(10, 20, 3, 8)).quad([13, 13, 40], [17, 13, 40], [13, 13, 30], [17, 13, 30], T(40, 20, 3, 8));
  k.slope(5, 1, 47, 19, 17, 8).tiled([21, 17, 44], [-21, 17, 44], [21, 25, 35], [-21, 25, 35], T(21, 3, 9, 13), 0.68);
  return k.m;
}

function stall(): Model {
  const k = new Kit(49, 92);
  k.tiled([-39, 8, 62], [41, 8, 62], [-39, 8, 0], [41, 8, 0], T(34, 38, 10, 4), 0.9);        // the back, in shadow
  // the counter: its front and top as drawn, its ends carried round, and the goods standing on it
  k.wall(10, 72, 90, 94, -2).flat(10, 66, 90, 72, -2).tiled([-39, 8, 22], [41, 8, 22], [-39, 4, 22], [41, 4, 22], T(20, 67, 40, 4));
  k.wrap(-1, 10, 72, 94, -2, 8, 11, 19).wrap(1, 90, 72, 94, -2, 8, 89, 81);
  k.wall(18, 43, 82, 67, 3);
  // the posts, and the awning: a back bar, the cloth sloping down toward the viewer, and its scalloped edge hanging
  k.wall(9, 30, 18, 72, -2).wall(82, 30, 91, 72, -2).wrap(-1, 10, 30, 72, -2, 1, 11, 14).wrap(1, 90, 30, 72, -2, 1, 89, 86);
  k.wall(2, 1, 96, 13, 4).slope(6, 12, 92, 28, 4, -6).wall(5, 28, 93, 37, -6);
  // the crate of bread and the jar on the ground in front
  k.wall(0, 69, 33, 96, -4).wall(80, 74, 98, 96, -4);
  return k.m;
}

function forge(): Model {
  const k = new Kit(33.5, 72);
  // a stone base, the body with its arch, and the brick chimney in three steps
  k.block(9, 64, 59, 74, -2, 24, 0, 6, T(10, 65, 48, 4)).block(10, 30, 57, 64, 0, 20, 0, 6, T(12, 31, 44, 5));
  k.block(15, 22, 52, 30, 4, 12, 0, 4, T(22, 23, 24, 6)).block(19, 12, 48, 22, 4, 12).block(17, 5, 49, 12, 3, 14, 0, 4, T(20, 6, 26, 5));
  return k.m;
}
function forgeHot(): Model { const k = new Kit(33.5, 72); k.window(19, 38, 50, 63, -0.5); return { faces: forge().faces, windows: k.m.windows, foot: k.m.foot }; }

function hearth(): Model {
  const k = new Kit(28, 54), H = 5;
  // a low ring of stones with its top as drawn, the fire standing in the middle and the pot hanging over it
  k.drum(27.5, 20, 17, 0, H, 12).lid(0, 12, 56, 52, H);
  k.wall(20, 21, 36, 40, 14).wall(17, 0, 39, 31, 17);
  return k.m;
}

function board(): Model {
  const k = new Kit(22, 48);
  // the posts and the notices as drawn, under a little roof with two slopes
  k.wall(0, 11, 44, 50, 0).slope(0, 0, 44, 11, 3, -4).tiled([22, 3, 45], [-22, 3, 45], [22, 9, 40], [-22, 9, 40], T(4, 2, 36, 8), 0.68);
  return k.m;
}

function barrel(): Model {
  const k = new Kit(9, 24);
  k.drum(8.5, 2.5, 1.5, 0, 19, 8).lid(0, 1, 18, 6, 19);
  return k.m;
}

/** The stormglass: its drum and plate as drawn, two brass hoops crossing over where the glass goes (the stage draws the glass itself), and the finial where they meet. */
function stormglass(): Model {
  const k = new Kit(32, 94), RX = 26, RY = 20, TALL = 22, R = 21.5, n = 14, half = 1.7, brass = T(27, 69, 8, 2);
  k.drum(RX, RY, RY, 0, TALL, 14).quad([-RX, 2 * RY, TALL], [RX, 2 * RY, TALL], [-RX, 0, TALL], [RX, 0, TALL], T(6, 32, 52, 40));
  for (let i = 0; i < n; i++) {
    const at = (j: number): [number, number] => { const a = Math.PI * j / n; return [-R * Math.cos(a), TALL + R * Math.sin(a)]; };
    const [u0, h0] = at(i), [u1, h1] = at(i + 1), side = 1.05 - 0.4 * i / n;
    k.quad([u0, RY + half, h0], [u1, RY + half, h1], [u0, RY - half, h0], [u1, RY - half, h1], brass, side);
    // the other hoop runs from the back of the plate over to its front
    k.quad([-half, RY - u0, h0], [half, RY - u0, h0], [-half, RY - u1, h1], [half, RY - u1, h1], brass, 1.05);
  }
  k.wall(28, 24, 35, 30, RY);
  return k.m;
}

function hay(): Model {
  const k = new Kit(17, 31), R = 16.5, n = 9, straw = T(11, 5, 12, 4);
  // a round bale lying end on: its face as drawn, and its body running back behind it
  k.wall(0, 0, 35, 35, -2);
  for (let i = 0; i < n; i++) {
    const a = Math.PI * (-0.15 + 1.3 * i / n), b = Math.PI * (-0.15 + 1.3 * (i + 1) / n), p = (t: number, y: number): V => [0.5 + R * Math.cos(t), y, R + R * Math.sin(t)];
    k.quad(p(b, 10), p(a, 10), p(b, -2), p(a, -2), straw, 0.7 + 0.3 * Math.sin((a + b) / 2));
  }
  return k.m;
}

/** A potted plant: the pot in the round, its leaves standing over the middle of it as drawn, and the same leaves turned round behind them, darker, for its far side. `cx` is the middle of the pot in the sprite, `rim` the row of its top. */
function plant(w: number, fy: number, cx: number, rim: number): Model {
  const k = new Kit(w / 2, fy), c = cx - w / 2, top = rim + 3, H0 = fy - top;
  k.quad([c + cx, 4, fy], [c - (w - cx), 4, fy], [c + cx, 4, H0], [c - (w - cx), 4, H0], T(0, 0, w, top), 0.62);
  k.wall(0, 0, w, top, 0).drum(10.5, 4, 0, 0, fy - rim - 1, 8, c);
  return k.m;
}

function fence(): Model {
  const k = new Kit(30, 25);
  // the pickets as drawn, with the two end posts standing a little forward of them
  k.wall(7, 0, 53, 27, 1).wall(0, 0, 7, 27, -1).wall(53, 0, 60, 27, -1);
  k.wrap(-1, 1, 2, 26, -1, 3, 2, 5).wrap(1, 59, 2, 26, -1, 3, 58, 55).wrap(1, 7, 2, 26, -1, 1, 6, 4).wrap(-1, 53, 2, 26, -1, 1, 54, 56);
  return k.m;
}

/** The round ball of leaves every clump of an oak's crown wears: the bush's picture. */
const LEAVES = { path: 'props/bush.png', x: 16, y: 15, r: 13.5 };

/** A small repeatable dice roll for giving each kind of tree a few shapes: the same seed always gives the same numbers. */
function dice(seed: number): (lo: number, hi: number) => number {
  let a = seed * 2654435761 >>> 0;
  return (lo, hi) => { a = Math.imul(a ^ a >>> 15, a | 1) >>> 0; a ^= a + Math.imul(a ^ a >>> 7, a | 61); return lo + (hi - lo) * ((a ^ a >>> 14) >>> 0) / 4294967296; };
}

/** An oak, in one of several shapes: `kind` 0 is the plain one, the others are taller, squatter, leaning or lopsided. */
function oak(kind = 0): Model {
  const k = new Kit(32, 74), d = dice(kind + 11);
  const size = nth([1, 1.1, 0.9, 1.02, 0.95], kind), lift = nth([0, 5, -3, 2, -1], kind), lean = nth([0, 2, -3, 5, -5], kind), spread = nth([1, 0.92, 1.15, 1.05, 1], kind);
  // a round trunk with its roots spread at the foot, as the sprite draws them
  k.wall(18, 66, 46, 80, -4.5).drum(7, 3.5, 0, 6, 34 + lift, 6);
  const from = k.m.faces.length;
  // the crown: separate clumps of leaves set all round the top of the trunk, the far ones and the low ones in shade.
  // Each clump is an uneven oval of its own, and each shape of oak sets them a little differently and leaves one or two out
  const crown: Array<[number, number, number, number, number]> = [ // x, how far back, height, size, how bright
    [2, 6, 52, 17, 0.66],                                               // behind the trunk
    [-17, 1, 44, 14, 0.94], [17, 1, 42, 14, 0.78], [0, 1, 61, 15, 1],   // left, right and top
    [-8, -5, 50, 15, 1], [9, -5, 47, 14, 0.9], [0, -8, 38, 12, 0.84],   // toward the viewer
  ];
  const skip = kind % 2 ? 6 : -1;
  crown.forEach(([x, y, h, r, lit], i) => {
    if (i === skip) return;
    const up = (h - 46) * size + 46 + lift;
    k.ball([x * size * spread + lean * (up - 30) / 30 + d(-3, 3), y * size + d(-2, 2), up + d(-3, 3)], r * size * d(0.88, 1.14), LEAVES, Math.min(1, lit * d(0.94, 1.06)),
      { wide: d(1, 1.2), tall: d(0.85, 1), tilt: d(-0.35, 0.35), lumps: d(0.03, 0.06), turn: d(0, 6) });
  });
  if (kind % 2) k.ball([(kind % 4 === 1 ? -1 : 1) * 23 * size, -2, 34 + lift], 9 * size, LEAVES, 0.82, { wide: 1.2, tall: 0.85, tilt: d(-0.3, 0.3), lumps: 0.04, turn: d(0, 6) });
  return k.windy(from, 1.3, 72).m;
}
/** A pine, in one of several shapes: taller or shorter, fuller or thinner, its skirts of boughs uneven and a little off centre. */
export function pine(kind = 0): Model {
  const k = new Kit(32, 90), bough = T(14, 56, 12, 23), tip = T(19, 2, 26, 30), d = dice(kind + 41);
  const tall = nth([1, 1.1, 0.9, 1.04], kind), wide = nth([1, 0.92, 1.08, 1], kind);
  k.wall(22, 84, 42, 95, -3.5).drum(6, 3, 0, 4, 22, 6);
  const from = k.m.faces.length;
  // the crown: skirts of boughs all the way round, each smaller than the one below and lapping over it, under a
  // pointed tip. Each face of a skirt is one bough: a strip of the sprite's needles with its own ragged end
  const H = (h: number): number => 12 + (h - 12) * tall, tiers = kind % 4 === 1 ? 4 : 3;
  for (let i = 0; i < tiers; i++) {
    const f = i / tiers, r0 = (25 - 14 * f) * wide * d(0.95, 1.05), h0 = 12 + 50 * f;
    k.ring(0, H(h0), r0, H(h0 + 60 / tiers + 9), r0 * 0.36, bough, 10, 0.84 + 0.16 * (i + 1) / tiers, d(0.02, 0.05), d(0, 6), d(-1, 1));
  }
  k.ring(0, H(60), 11 * wide, H(90), 0.5, tip, 8, 1, 0, 0, 0, true);
  return k.windy(from, 1.3, 90).m;
}
function oakStump(): Model { const k = new Kit(14, 20); k.wall(0, 12, 26, 23, -3).drum(5, 2.5, 0, 3, 17, 6, -1).lid(7, 0, 19, 4, 17); return k.m; }
function pineStump(): Model { const k = new Kit(8, 10); k.drum(6, 2, 0, 0, 7, 6).lid(1, 0, 15, 4, 7); return k.m; }
export function bush(): Model { const k = new Kit(16, 27); k.puff(0, 0, 32, 31, -2, 8, 4, 0.6); return k.m; }
function rock(): Model { const k = new Kit(16, 27); k.puff(0, 0, 32, 31, -2, 6, 4); return k.m; }
/** The boulder on Isolde's doorstep, whole or cracked: a rock three times the size. */
function boulder(): Model { const k = new Kit(24, 41); k.puff(0, 0, 48, 47, -3, 11, 6); return k.m; }

/** The pieces of the picture of the stairs up that the steps of both stairs wear: a tread, dark at the back and light along its worn front edge, and the riser under it. */
const STEP = { path: 'props/tower-stairs.png', tread: T(8, 48, 20, 3), riser: T(9, 51.1, 16, 0.8) } as const;
/**
 * A flight of `n` steps climbing away from the viewer, from x0 to x1: the first riser stands at depth `y` on height
 * `h`, and each step is `run` deep and `rise` high. `lit` is how bright each one is, and `out` how far each reaches
 * past x1, for the wide steps at a stair's foot.
 */
function flight(k: Kit, x0: number, x1: number, y: number, h: number, n: number, run: number, rise: number, lit: (i: number) => number = () => 1, out: (i: number) => number = () => 0): void {
  for (let i = 0; i < n; i++) {
    const front = y + i * run, top = h + (i + 1) * rise, end = x1 + out(i);
    k.quad([x0, front, top], [end, front, top], [x0, front, top - rise], [end, front, top - rise], STEP.riser, 0.9 * lit(i));
    k.quad([x0, front + run, top], [end, front + run, top], [x0, front, top], [end, front, top], STEP.tread, lit(i));
  }
}
/** A square post `w` across standing with its near face at depth `y`, from height h0 to h1: its front, its two sides and its top. */
function post(k: Kit, x: number, y: number, w: number, h0: number, h1: number, t: Tex): void {
  const l = x - w / 2, r = x + w / 2;
  k.quad([l, y, h1], [r, y, h1], [l, y, h0], [r, y, h0], t).side(-1, l, y, y + w, h0, h1, t, 0.7).side(1, r, y, y + w, h0, h1, t, 0.78);
  k.quad([l, y + w, h1], [r, y + w, h1], [l, y, h1], [r, y, h1], t);
}
/** A square rail `w` across running back from depth y0 at height h0 to y1 at h1 (its top), with its near end closed. */
function railBack(k: Kit, x: number, w: number, y0: number, h0: number, y1: number, h1: number, light: Tex, dark: Tex): void {
  const l = x - w / 2, r = x + w / 2;
  k.quad([l, y1, h1], [r, y1, h1], [l, y0, h0], [r, y0, h0], light).quad([l, y0, h0], [r, y0, h0], [l, y0, h0 - w], [r, y0, h0 - w], dark);
  k.quad([r, y0, h0], [r, y1, h1], [r, y0, h0 - w], [r, y1, h1 - w], dark, 0.8).quad([l, y1, h1], [l, y0, h0], [l, y1, h1 - w], [l, y0, h0 - w], dark, 0.7);
}

/** The stairs up from the tower's room: a flight of steps up to the top of the back wall, closed in with boards underneath, with a handrail on its open side. */
function stairsUp(): Model {
  const k = new Kit(17, 69), { steps: n, deep, tall, halfW } = FLIGHT, run = deep / n, rise = tall / n, l = -halfW, r = halfW - 2;
  const boards = T(10, 4, 14, 8), light = T(5.1, 35, 0.8, 6), dark = T(4.1, 38, 0.8, 5);
  // the two lowest steps are wider: they reach out past the handrail, each round the one above it
  const out = (i: number): number => nth([9, 5, 0], Math.min(i, 2));
  flight(k, l, r, 0, 0, n, run, rise, () => 1, out);
  // the boards under each step, down to the floor, and what shows of a wide step beside the stairs behind it
  for (let i = 0; i < n; i++) {
    const back = out(i) ? (i + 4) * run : deep, end = r + out(i);
    k.side(-1, l, i * run, deep, i * rise, (i + 1) * rise, boards, 0.8, true).side(1, end, i * run, back, i * rise, (i + 1) * rise, boards, 0.8, true);
    if (out(i)) k.tiled([r, back, (i + 1) * rise], [end, back, (i + 1) * rise], [r, (i + 1) * run, (i + 1) * rise], [end, (i + 1) * run, (i + 1) * rise], T(10, 49.1, 14, 0.8));
  }
  // the handrail: a thick post on the second step with a cap on it, thinner ones up the flight, and the rail over them, as steep as the steps
  const x = halfW - 2, H = 15, slope = rise / run, foot = 2 * run - 1, base = 2 * rise, on = (y: number): number => base + H + (y - foot) * slope;
  for (let i = 4; i < n; i += 2) post(k, x, (i + 0.3) * run, 1.8, 0, on((i + 0.3) * run) - 2, dark);
  railBack(k, x, 2.8, foot + 1, on(foot + 1), deep, on(deep), light, dark);
  post(k, x, foot - 1.5, 4, rise, base + H + 1, dark);
  post(k, x, foot - 2.5, 6, base + H + 1, base + H + 4, light);
  return k.m;
}

/** The way down from the top floor: a hole in the floor (`STAIRWELL`, which the room's floor leaves open) with the stairs coming up it to its far edge, and a brass railing round the other three sides. */
function stairwell(): Model {
  const k = new Kit(23, 43), { halfW: w, deep, steps: n, rise } = STAIRWELL, run = deep / n, H = 12;
  const boards = T(10, 4, 14, 8), wood = T(14, 40, 12, 3), light = T(10, 3.1, 20, 0.8), dark = T(27.1, 6, 0.8, 1.9), knob = { path: 'props/stair-hatch.png', x: 15, y: 3.5, r: 0.45 };
  // the steps, darker the further down they are, and the boards the hole is lined with
  flight(k, -w, w, 0, -n * rise, n, run, rise, i => nth([0.06, 0.06, 0.08, 0.13, 0.24, 0.44, 0.7, 0.96], i));
  for (let j = 0; j < 3; j++) { // seen from inside the hole: the left wall faces right, and the other way about
    const h1 = -j * 12, h0 = h1 - 12, shade = 0.5 - 0.2 * j;
    k.side(1, -w, 0, deep, h0, h1, boards, shade, true).side(-1, w, 0, deep, h0, h1, boards, shade, true);
  }
  for (const f of k.m.faces) f.tex = STEP.path;
  // a board along each edge of the hole
  const e = 3, up = 0.8;
  k.quad([-w - e, deep + e, up], [-w, deep + e, up], [-w - e, -e, up], [-w, -e, up], wood, 0.85).quad([w, deep + e, up], [w + e, deep + e, up], [w, -e, up], [w + e, -e, up], wood, 0.85);
  k.quad([-w, 0, up], [w, 0, up], [-w, -e, up], [w, -e, up], wood).quad([-w, deep + e, up], [w, deep + e, up], [-w, deep, up], [w, deep, up], wood);
  for (const f of k.m.faces) f.flat = true; // what is under the floor, or lies on it, throws no shadow on it
  // the railing: a post with a brass ball at each corner, thin ones between them, and a rail along the top. The near side has the rail alone, so the steps going down show under it
  const x = w + 1.5, near = -1.5;
  for (const side of [-1, 1]) {
    for (let i = 1; i < 4; i++) post(k, side * x, near + (deep - 1) * i / 4, 2, up, H - 1, dark);
    railBack(k, side * x, 2.2, near, H, deep - 1, H, light, dark);
  }
  k.quad([-x, near + 2.2, H], [x, near + 2.2, H], [-x, near, H], [x, near, H], light).quad([-x, near, H], [x, near, H], [-x, near, H - 2.2], [x, near, H - 2.2], T(27.1, 6, 0.8, 1.9), 0.85);
  for (const [px, py] of [[-x, near - 0.6], [x, near - 0.6], [-x, deep - 1], [x, deep - 1]] as const) {
    post(k, px, py, 3, up, H + 1, dark);
    k.ball([px, py + 1.5, H + 3.4], 3, knob, 1, {}, 8);
  }
  for (const f of k.m.faces) if (f.tex === knob.path) delete f.tex; // the balls wear this model's own picture
  return k.m;
}

/** The hole in a room's floor whose near edge is here. */
const holeAt = (at: { x: number; y: number }): { x0: number; y0: number; x1: number; y1: number } => ({ x0: at.x - STAIRWELL.halfW, y0: at.y - STAIRWELL.deep, x1: at.x + STAIRWELL.halfW, y1: at.y });

/** The tower's room: its plank floor lying flat and its back wall standing up behind it, 64 pixels high, as the picture draws them, and a wall down each side. The foot line is the top of the picture. With a `hole` (map pixels), the floor is laid round it. */
function room(hole?: { x0: number; y0: number; x1: number; y1: number }): Model {
  const k = new Kit(144, 0);
  const floor = (x0: number, y0: number, x1: number, y1: number): Kit => k.face([x0, y0, -y0], [x1, y0, -y0], [x0, y1, -y1], [x1, y1, -y1]);
  if (!hole) floor(0, 64, 288, 288);
  else { floor(0, 64, 288, hole.y0); floor(0, hole.y0, hole.x0, hole.y1); floor(hole.x1, hole.y0, 288, hole.y1); floor(0, hole.y1, 288, 288); }
  k.wall(0, 0, 288, 64, -64);
  // the side walls stand too, wearing the back wall's stone: seen from inside, they close the room in
  const stone = T(36, 4, 56, 56), cap = T(40, 6, 24, 10), W = 112, T0 = 14;
  k.tiled([-W, -64, 64], [-W, -264, 64], [-W, -64, 0], [-W, -264, 0], stone, 0.78);
  k.tiled([W, -264, 64], [W, -64, 64], [W, -264, 0], [W, -64, 0], stone, 0.86);
  // the walls are thick, and the room is cut open from above: their tops show, dark, all the way round
  k.tiled([-W - T0, -64 + T0, 64], [W + T0, -64 + T0, 64], [-W - T0, -64, 64], [W + T0, -64, 64], cap, 0.42);
  k.tiled([-W - T0, -64, 64], [-W, -64, 64], [-W - T0, -264, 64], [-W, -264, 64], cap, 0.42);
  k.tiled([W, -64, 64], [W + T0, -64, 64], [W, -264, 64], [W + T0, -264, 64], cap, 0.42);
  for (const f of k.m.faces) f.flat = true; // a room throws no shadow on its own floor
  return k.m;
}

/**
 * The hand-made models, by the sprite they are made from, each with its shapes (a kind of tree comes in several; a
 * prop picks one by its id, so a tree keeps its shape). `npm run models` writes one file for each.
 */
export const SOURCES: Readonly<Record<string, Model[]>> = {
  'props/inn.png': [inn()],
  'props/cottage.png': [cottage()],
  'props/smithy.png': [smithy()],
  'props/farmhouse.png': [farmhouse()],
  'props/tower.png': [tower()],
  'props/well.png': [well()],
  'props/plant.png': [plant(32, 48, 15.5, 31)],
  'props/plant-e.png': [plant(32, 49, 12.5, 34)],
  'props/plant-n.png': [plant(33, 47, 16.5, 29)],
  'props/plant-w.png': [plant(32, 48, 19.5, 33)],
  'props/stall.png': [stall()], 'props/stall-poor.png': [stall()], 'props/stall-fine.png': [stall()],
  'props/forge.png': [forge()],
  'props/forge-hot.png': [forgeHot()],
  'props/hearth.png': [hearth()],
  'props/hearth-cold.png': [hearth()],
  'props/board.png': [board()], 'props/tower-plans.png': [board()], 'props/town-plans.png': [board()],
  'props/barrel.png': [barrel()],
  'props/stormglass.png': [stormglass()],
  'props/hay.png': [hay()],
  'props/fence.png': [fence()],
  'props/tree.png': [oak(0), oak(1), oak(2), oak(3), oak(4)],
  'props/pine.png': [pine(0), pine(1), pine(2), pine(3)],
  'props/trees/oak-stump.png': [oakStump()],
  'props/trees/pine-stump.png': [pineStump()],
  'props/bush.png': [bush()],
  'props/rock.png': [rock()],
  'props/boulder.png': [boulder()], 'props/boulder-cracked.png': [boulder()],
  'props/tower-room.png': [room()], 'props/tower-room-ruin.png': [room()],
  'props/tower-top-room.png': [room(holeAt(HATCH))], 'props/tower-workshop-room.png': [room(holeAt(WORK_HATCH))],
  'props/tower-stairs.png': [stairsUp()],
  'props/stair-hatch.png': [stairwell()],
};

/** How high up its trunk a tree's model hinges when it is felled, by its sprite: the height of the stump it leaves. */
export const HINGE: Readonly<Record<string, number>> = { 'props/tree.png': 16, 'props/pine.png': 7 };

/**
 * A piece of furniture fitted to a sprite w by h with its foot at (fx, fy), `depth` pixels deep. Read from the top
 * of the sprite down: `back` rows stand upright at its far edge (a headboard, a chair's back, what stands on a
 * table), the next `depth` rows are its top, laid level, and the rest is its front. With `sides` the front's edges
 * are carried round as side walls (a solid thing: a bed, a bookshelf); with `legs` the front is seen again at the
 * far edge, darker (a table's far legs). Rows under the foot line lie on the ground. The numbers come from the
 * sprite's entry in assets/props/shapes.json.
 */
export function boxOf(w: number, h: number, fx: number, fy: number, depth: number, back = 0, sides = false, legs = false): Model {
  const k = new Kit(fx, fy), lid = Math.max(1, Math.min(depth, fy - back - 4)), top = back + lid, tall = fy - top;
  if (legs) k.quad([-fx, lid, tall], [w - fx, lid, tall], [-fx, lid, 0], [w - fx, lid, 0], T(0, top, w, tall), 0.6);
  if (back) k.wall(0, 0, w, back, lid);
  k.flat(0, back, w, top, 0).wall(0, top, w, fy, 0);
  if (sides) { const strip = Math.min(5, w / 3); k.wrap(-1, 1, top, fy, 0, lid, 2, 2 + strip).wrap(1, w - 1, top, fy, 0, lid, w - 2, w - 2 - strip); }
  if (h > fy) k.flat(0, fy, w, h, fy - h);
  return k.m;
}
