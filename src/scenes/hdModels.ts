// 3D models for the HD stage (hdView.ts, `model`): the buildings and other props with real depth, built from flat
// faces. A model has no art of its own. Every face is textured with a piece of the prop's ordinary sprite: the
// front wall is the sprite's front wall as drawn, and roofs, side walls and chimneys are covered with patches cut
// from the same picture (a square of roof tiles, a strip of stonework), stretched or laid as tiles. So a model
// always wears the art in assets/, and redrawing a sprite means re-measuring its rows here.
//
// A point is [X, Y, H]: X pixels right of the prop's foot point, Y pixels BACK from it (away from the viewer) and
// H pixels up. Texture places are in the sprite's own pixels. All the shapes are Claude's, measured by eye.

export type V = [number, number, number];
export type UV = [number, number];
/** A piece of the sprite: x, y, width, height. */
export interface Tex { x: number; y: number; w: number; h: number }
/** One flat face: corners top left, top right, bottom left, bottom right (a triangle repeats its top), and how bright it is (1 faces the light). */
export interface Face { p: [V, V, V, V]; uv: [UV, UV, UV, UV]; shade: number }
export interface Model { faces: Face[]; windows: Face[] }

const T = (x: number, y: number, w: number, h: number): Tex => ({ x, y, w, h });
const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
/** How long an edge looks on the screen: sideways by its width, otherwise by how far back and up it goes together. */
const span = (a: V, b: V): number => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1] + a[2] - b[2]), Math.hypot(a[1] - b[1], a[2] - b[2]) * 0.8);

/** Builds one model. `fx`, `fy` is the sprite's foot point, so a piece of the sprite can be stood up exactly where it is drawn. */
class Kit {
  readonly m: Model = { faces: [], windows: [] };
  constructor(private fx: number, private fy: number) {}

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
  /** Where a point of the sprite stands when its piece of wall is at depth `y`. */
  at(sx: number, sy: number, y: number): V { return [sx - this.fx, y, this.fy - sy]; }
  /** A piece of the sprite stood up where it is drawn, as a wall facing the viewer at depth `y`. */
  front(t: Tex, y = 0, shade = 1): this {
    return this.quad(this.at(t.x, t.y, y), this.at(t.x + t.w, t.y, y), this.at(t.x, t.y + t.h, y), this.at(t.x + t.w, t.y + t.h, y), t, shade);
  }
  /** A window on a front wall at depth `y`: lit from inside at night. */
  window(t: Tex, y = 0): this {
    this.m.windows.push({ p: [this.at(t.x, t.y, y), this.at(t.x + t.w, t.y, y), this.at(t.x, t.y + t.h, y), this.at(t.x + t.w, t.y + t.h, y)], uv: [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]], shade: 1 });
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
  /** A box: front face, both sides and top (chimneys, posts, counters). */
  box(x0: number, x1: number, y0: number, y1: number, h0: number, h1: number, frontT: Tex, sideT: Tex = frontT, topT: Tex = frontT, tile = false): this {
    const f: [V, V, V, V] = [[x0, y0, h1], [x1, y0, h1], [x0, y0, h0], [x1, y0, h0]];
    if (tile) this.tiled(...f, frontT); else this.quad(...f, frontT);
    this.side(-1, x0, y0, y1, h0, h1, sideT, 0.74, tile).side(1, x1, y0, y1, h0, h1, sideT, 0.8, tile);
    return this.tiled([x0, y1, h1], [x1, y1, h1], [x0, y0, h1], [x1, y0, h1], topT, 1.06);
  }
  /** A face that wears exactly the piece of the sprite it covers when seen from the front: for curved walls, which are drawn in the round. */
  same(tl: V, tr: V, bl: V, br: V, shade = 1): this {
    const uv = (q: V): UV => [this.fx + q[0], this.fy - q[1] - q[2]];
    this.m.faces.push({ p: [tl, tr, bl, br], uv: [uv(tl), uv(tr), uv(bl), uv(br)], shade });
    return this;
  }
  /** The half of a round wall that faces the viewer: an oval `rx` wide and `ry` deep about depth `cy`, from height h0 to h1, in `n` flat pieces. */
  drum(rx: number, ry: number, cy: number, h0: number, h1: number, n = 10): this {
    const at = (i: number, h: number): V => { const a = Math.PI * i / n; return [-rx * Math.cos(a), cy - ry * Math.sin(a), h]; };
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
  /** A flat piece lying level at height `h`, wearing the sprite as drawn. */
  level(x0: number, x1: number, y0: number, y1: number, h: number): this {
    return this.same([x0, y1, h], [x1, y1, h], [x0, y0, h], [x1, y0, h]);
  }

  /** A roof whose ridge runs left to right: a slope toward the viewer and one away. */
  roofAcross(x0: number, x1: number, yFront: number, yBack: number, eave: number, ridgeY: number, ridgeH: number, t: Tex, scale = 1): this {
    this.tiled([x0, ridgeY, ridgeH], [x1, ridgeY, ridgeH], [x0, yFront, eave], [x1, yFront, eave], t, 1, scale);
    return this.tiled([x1, ridgeY, ridgeH], [x0, ridgeY, ridgeH], [x1, yBack, eave], [x0, yBack, eave], t, 0.68, scale);
  }
  /** A roof whose ridge runs front to back: a slope to the left and one to the right. */
  roofAlong(x0: number, x1: number, yFront: number, yBack: number, eave: number, ridgeX: number, ridgeH: number, t: Tex, scale = 1, backRidgeY = yBack): this {
    this.tiled([ridgeX, backRidgeY, ridgeH], [ridgeX, yFront, ridgeH], [x0, yBack, eave], [x0, yFront, eave], t, 0.9, scale);
    return this.tiled([ridgeX, yFront, ridgeH], [ridgeX, backRidgeY, ridgeH], [x1, yFront, eave], [x1, yBack, eave], t, 0.78, scale);
  }
}

function inn(): Model {
  const k = new Kit(109, 196), tiles = T(14, 48, 48, 44), plaster = T(65, 150, 6, 12), D = 72, W = 91, RY = 34, RH = 135;
  // the walls: the sprite's own front, with the porch and its gable standing a little forward of it
  k.front(T(8, 105, 64, 91)).front(T(148, 105, 63, 91)).tiled([-37, 0, W], [39, 0, W], [-37, 0, 40], [39, 0, 40], plaster);
  k.front(T(72, 148, 76, 48), -6).tri(k.at(110, 68, -6), k.at(72, 148, -6), k.at(148, 148, -6), [110, 68], [72, 148], [148, 148]);
  k.side(-1, -37, -6, 0, 0, 48, T(72, 150, 8, 46)).side(1, 39, -6, 0, 0, 48, T(140, 150, 8, 46));
  k.side(-1, -101, 0, D, 0, W, T(8, 105, 62, 91)).side(1, 102, 0, D, 0, W, T(149, 105, 62, 91));
  k.triOf([-101, RY, RH], [-101, D, W], [-101, 0, W], plaster, 0.76).triOf([102, RY, RH], [102, 0, W], [102, D, W], plaster, 0.8);
  // the roofs: the long one across, and the gable's own running back into it
  k.roofAcross(-110, 111, -5, D + 5, 86, RY, RH, tiles);
  k.roofAlong(-39, 41, -8, 0, 48, 1, 128, tiles, 1, 30);
  k.box(-89, -67, 40, 54, 120, 158, T(20, 5, 22, 32), T(21, 20, 14, 16), T(21, 22, 12, 10));
  k.box(67, 91, 40, 54, 120, 160, T(176, 3, 24, 34), T(178, 20, 14, 16), T(178, 22, 12, 10));
  for (const w of [T(30, 109, 32, 20), T(159, 109, 32, 20), T(32, 147, 32, 20), T(155, 147, 32, 20)]) k.window(w);
  return k.m;
}

function cottage(): Model {
  const k = new Kit(86, 177), thatch = T(10, 36, 30, 56), plaster = T(56, 140, 5, 14), D = 62, W = 62, RY = 30, RH = 140;
  k.front(T(10, 115, 40, 62)).front(T(120, 115, 45, 62)).tiled([-36, 0, W], [34, 0, W], [-36, 0, 40], [34, 0, 40], plaster);
  k.front(T(50, 130, 70, 47), -6).tri(k.at(85, 43, -6), k.at(42, 130, -6), k.at(128, 130, -6), [85, 43], [42, 130], [128, 130]);
  k.side(-1, -36, -6, 0, 0, 47, T(50, 132, 6, 45)).side(1, 34, -6, 0, 0, 47, T(114, 132, 6, 45));
  k.side(-1, -76, 0, D, 0, W, T(10, 115, 40, 62)).side(1, 79, 0, D, 0, W, T(125, 115, 40, 62));
  k.triOf([-76, RY, RH], [-76, D, W], [-76, 0, W], plaster, 0.76).triOf([79, RY, RH], [79, 0, W], [79, D, W], plaster, 0.8);
  k.roofAcross(-84, 86, -6, D + 5, 56, RY, RH, thatch);
  k.roofAlong(-44, 42, -8, 0, 47, -1, 134, thatch, 1, 27);
  k.box(67, 84, 36, 50, 112, 168, T(153, 2, 17, 46), T(154, 14, 12, 20), T(154, 16, 10, 8));
  k.window(T(27, 121, 17, 21)).window(T(75, 100, 24, 21), -6).window(T(129, 121, 18, 21));
  return k.m;
}

function smithy(): Model {
  const k = new Kit(111, 225), slate = T(18, 95, 24, 24), stone = T(15, 160, 28, 60), D = 76, E = 70;
  // the gable faces the viewer: the sprite's whole front, as one wall with a pointed top
  k.front(T(13, 155, 198, 70)).tri(k.at(112, 62, 0), k.at(13, 155, 0), k.at(211, 155, 0), [112, 62], [13, 155], [211, 155]);
  k.side(-1, -98, 0, D, 0, E, stone, 0.74, true).side(1, 100, 0, D, 0, E, stone, 0.8, true);
  k.roofAlong(-109, 111, -8, D + 4, 64, 1, 164, slate);
  k.box(40, 68, 34, 52, 100, 176, T(151, 2, 28, 58), T(153, 20, 20, 30), T(153, 24, 16, 10));
  k.window(T(100, 90, 24, 34));
  return k.m;
}

function farmhouse(): Model {
  const k = new Kit(99, 198), shingle = T(37, 64, 16, 32), planks = T(14, 140, 16, 50), D = 66, E = 65;
  k.front(T(12, 133, 175, 65)).tri(k.at(99, 58, 0), k.at(12, 133, 0), k.at(187, 133, 0), [99, 58], [12, 133], [187, 133]);
  k.side(-1, -87, 0, D, 0, E, planks, 0.74, true).side(1, 88, 0, D, 0, E, planks, 0.8, true);
  k.roofAlong(-101, 101, -8, D + 4, 58, 0, 142, shingle);
  k.box(70, 84, 22, 32, 96, 150, T(168, 44, 15, 56), T(170, 60, 10, 30), T(170, 44, 10, 6));
  k.window(T(88, 95, 24, 20)).window(T(32, 154, 23, 21)).window(T(144, 154, 23, 21));
  return k.m;
}

function tower(): Model {
  const k = new Kit(85, 334);
  // a round shaft, a wider ring of battlements on top of it and a pointed roof, each wearing the sprite as drawn
  k.drum(70, 27, 27, 0, 182, 14).drum(82, 31, 27, 178, 224, 14).cone(64, 24, 27, 214, 312, T(60, 60, 30, 30), 12);
  k.quad([-25, 0, 0.5], [25, 0, 0.5], [-25, -12, 0.5], [25, -12, 0.5], T(60, 334, 50, 12));
  k.window(T(79, 183, 14, 22), -0.5).window(T(79, 229, 14, 24), -0.5);
  return k.m;
}

function well(): Model {
  const k = new Kit(26, 62);
  // the stone ring, its top as drawn, the posts and bucket standing in the middle, and a small roof over them
  k.drum(26, 11, 8, 0, 18, 10).level(-26, 26, -3, 19, 18);
  k.front(T(0, 18, 52, 26), 8);
  k.roofAcross(-21, 21, -2, 18, 47, 8, 59, T(10, 3, 30, 12), 0.5);
  return k.m;
}

function stall(): Model {
  const k = new Kit(49, 92), dark = T(40, 38, 10, 4), wood = T(12, 62, 70, 4);
  k.tiled([-39, 20, 60], [37, 20, 60], [-39, 20, 0], [37, 20, 0], dark, 0.9);                       // the back, in shadow
  k.front(T(0, 66, 98, 26), -2).quad([-39, 14, 26], [37, 14, 26], [-39, -2, 26], [37, -2, 26], wood, 1.05); // the counter and its top
  k.side(-1, -39, -2, 14, 0, 26, T(12, 68, 10, 24)).side(1, 37, -2, 14, 0, 26, T(74, 68, 10, 24));
  k.front(T(12, 40, 70, 26), 7);                                                                  // what stands on it
  k.front(T(8, 30, 6, 36), -2).front(T(84, 30, 6, 36), -2);                                        // the front posts
  k.side(-1, -41, -2, 20, 26, 62, T(8, 30, 6, 36)).side(1, 41, -2, 20, 26, 62, T(84, 30, 6, 36));
  // the awning slopes down toward the viewer, with its scalloped edge hanging from the front
  k.quad([-44, 20, 72], [44, 20, 72], [-44, -7, 62], [44, -7, 62], T(5, 4, 88, 22));
  k.front(T(5, 26, 88, 10), -7);
  return k.m;
}

function forge(): Model {
  const k = new Kit(33.5, 72), stone = T(11, 30, 10, 30);
  k.box(-26, 27, -2, 24, 0, 8, T(8, 62, 52, 10), T(9, 63, 12, 8), T(10, 62, 14, 4));
  k.box(-24, 25, 0, 22, 8, 44, T(10, 28, 48, 36), stone, T(12, 28, 12, 6));
  k.box(-16, 19, 3, 19, 44, 68, T(17, 5, 35, 23), T(19, 8, 12, 18), T(20, 5, 12, 5));
  return k.m;
}
function forgeHot(): Model { const m = forge(); return { faces: m.faces, windows: [{ p: [[-14, -0.5, 36], [14, -0.5, 36], [-14, -0.5, 10], [14, -0.5, 10]], uv: [[19, 36], [47, 36], [19, 62], [47, 62]], shade: 1 }] }; }

/** The models, by the sprite they are made from. A prop whose sprite is not here stands as a flat card. */
export const MODELS: Readonly<Record<string, Model>> = {
  'props/inn.png': inn(),
  'props/cottage.png': cottage(),
  'props/smithy.png': smithy(),
  'props/farmhouse.png': farmhouse(),
  'props/tower.png': tower(),
  'props/well.png': well(),
  'props/stall.png': stall(),
  'props/forge.png': forge(),
  'props/forge-hot.png': forgeHot(),
};
