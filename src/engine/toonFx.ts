// Toon particles: the effects of spells, hits, fires and smoke, drawn on the stage as small solid shapes instead of sheets of sprites. Every bit
// is a low-poly mesh (an ember is a twenty-sided ball, a rock a twelve-sided one, a leaf a flattened diamond, a flame a pointed teardrop) shaded
// in three flat steps of light and ringed by a dark ink hull a pixel or so wide, like the game's models. Rings and
// puddles lie on the ground, trails are ribbons with their own ink, see-through puffs (mist, a light haze) are
// flat uninked shapes, and a dome is a see-through half ball with a brighter rim. They are drawn after the stage's soft copies, so they are never bloomed: what glows lights the
// ground through the stage's lights instead. Every solid bit writes 0 to the scene's alpha (all else leaves it at 1),
// which tells the final pass to keep it sharp where the picture is out of focus.
//
// The stage owns one of these (`Diorama.toon`). A scene fills it each frame with `mesh`, `ground`, `flat`, `dome` and
// `trail`, in map pixels like everything else on the stage, and the stage draws it with the depth of the scene, after
// the cards and before the sheet of effects. It knows nothing of spells or fires: src/scenes/particleFx.ts says what to draw.
import {
  BackSide, BoxGeometry, BufferGeometry, DataTexture, DodecahedronGeometry, DoubleSide, DynamicDrawUsage, Float32BufferAttribute, GLSL3,
  Group, IcosahedronGeometry, InstancedBufferAttribute, LatheGeometry, InstancedBufferGeometry, Matrix4, Mesh, NearestFilter, OctahedronGeometry, Scene, SphereGeometry,
  ShaderMaterial, Vector2, Vector3, type Camera, type IUniform, type Side, type WebGLRenderer,
} from 'three';
import { must } from '../must';
import { TallGrass } from './tallGrass';

/** The solid shapes a particle can be. */
export const TOON_KINDS = ['spark', 'ember', 'core', 'puff', 'drop', 'grain', 'rock', 'leaf', 'plus', 'flame'] as const;
export type ToonKind = typeof TOON_KINDS[number];
/** The shapes of the flat bits: a four-pointed star, one of four rune glyphs (`RUNE` + 0 to 3), or a heart. */
export const STAR = 4, RUNE = 5, HEART = 9;
/** What lies on the ground: a ring's band, a puddle (inked), or a ring broken into dashes. */
export const RING = 0, PUDDLE = 2, DASHED = 3;

/** How wide the ink hull round a mesh is, in map pixels. */
const HULL = 1.5; // map pixels the ink shell stands out from a particle: about a game pixel and a half
/** The ink, the darkest colour of the game's palette. */
const INK = [0x1a / 255, 0x14 / 255, 0x20 / 255] as const;
/** Where the light comes from, in the stretched scene: high, from the top left of the screen. */
const SUN = new Vector3(-0.45, 0.8, 0.55).normalize();

// Four rune glyphs, 5 by 5 pixels each, side by side.
const GLYPHS = ['#.#.#|.###.|..#..|.###.|#.#.#', '..#..|.#.#.|#####|..#..|..#..', '###..|#..#.|###..|#..#.|#...#', '.#.#.|##.##|.#.#.|.#.#.|.###.'];

const HEAD = `precision highp float;
uniform vec2 uRes; uniform float uK; uniform float uD; uniform vec3 uInk; uniform vec3 uAmb;
vec2 toPx(vec4 c){ return (c.xy / c.w * 0.5 + 0.5) * uRes; }
`;

// the meshes: each instance is a place, a turn (a quaternion), a size on each axis, a colour and how much it glows
const MESH_VERT = HEAD + `
uniform float uHull;
in vec3 iPos; in vec4 iQ; in vec3 iS; in vec4 iCol; in float iGlow;
out vec3 vW; out vec4 vCol; out float vGlow;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main(){
  vec3 lp = position * iS;
  if (uHull > 0.0) lp += normalize(position) * uHull;
  vec4 w = modelMatrix * vec4(qrot(iQ, lp) + iPos, 1.0);
  vW = w.xyz; vCol = iCol; vGlow = iGlow;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;
const MESH_FRAG = HEAD + `
uniform float uHull; uniform vec3 uSun;
in vec3 vW; in vec4 vCol; in float vGlow;
out vec4 o;
void main(){
  if (uHull > 0.0) { o = vec4(uInk, 0.0); return; }
  // flat faces: the normal of the face this pixel is on, then three steps of light
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  float l = dot(n, uSun);
  float shade = l > 0.55 ? 1.0 : l > 0.1 ? 0.78 : 0.6;
  float g = clamp(vGlow, 0.0, 1.0);
  // glowing bits keep some shading, so a fireball still reads as a ball and its orange stays orange
  o = vec4(vCol.rgb * mix(shade, 1.0, g * 0.6) * mix(uAmb, vec3(1.0), g) * (1.0 + min(vGlow, 2.0) * 0.04), 0.0);
}`;

// flat bits facing the camera: stars, runes, and see-through haze. Sized in game pixels, so they keep their look
const FLAT_VERT = HEAD + `
in vec3 iPos; in vec3 iVel; in vec4 iCol; in vec4 iP; in float iGlow;
out vec2 vUv; out vec4 vCol; out float vGlow; flat out int vShape; out float vSize;
void main(){
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec4 c = projectionMatrix * mv;
  float size = iP.x * uD / max(1.0, -mv.z) * uK;
  vec2 px = toPx(c), dir = vec2(cos(iP.y), sin(iP.y));
  float len = size;
  if (iP.w > 0.0) {
    // stretched along the way it moves on the screen
    vec2 d = toPx(projectionMatrix * (modelViewMatrix * vec4(iPos + iVel * 0.016, 1.0))) - px; float l = length(d);
    if (l > 0.001) { dir = d / l; len = size + l * iP.w; }
  }
  vec2 off = dir * position.x * len * 0.5 + vec2(-dir.y, dir.x) * position.y * size * 0.5;
  gl_Position = vec4(((px + off) / uRes * 2.0 - 1.0) * c.w, c.z, c.w);
  vUv = position.xy; vCol = iCol; vGlow = iGlow; vShape = int(iP.z + 0.5); vSize = size;
}`;
const FLAT_FRAG = HEAD + `
uniform sampler2D uRunes; uniform float uSee;
in vec2 vUv; in vec4 vCol; in float vGlow; flat in int vShape; in float vSize;
out vec4 o;
void main(){
  vec2 u = vUv; float x = abs(u.x), y = abs(u.y);
  float s;
  if (vShape == ${HEART}) {
    // two round lobes over a point, standing upright
    vec2 h = vec2(x, u.y * 1.1);
    s = max(0.52 - length(h - vec2(0.42, 0.32)), min((h.y + 0.98) * 0.9 - h.x, 0.4 - h.y) * 0.8);
  } else if (vShape >= ${RUNE}) {
    vec2 t = vec2((float(vShape - ${RUNE}) * 5.0 + clamp(u.x * 0.5 + 0.5, 0.0, 0.999) * 5.0) / 20.0, clamp(u.y * 0.5 + 0.5, 0.0, 0.999));
    s = texture(uRunes, t).r - 0.5;
  } else if (vShape == ${STAR}) s = max(min(1.0 - x, (0.34 - y) / 0.34), min(1.0 - y, (0.34 - x) / 0.34));
  else s = 1.0 - length(u);
  if (s < 0.0 || vCol.a < 0.02) discard;
  // a solid star has an inked edge; runes and see-through haze do not
  float edge = (vShape >= ${RUNE} && vShape < ${HEART}) || vCol.a < 0.99 ? 0.0 : 2.0 / max(2.0, vSize);
  float g = clamp(vGlow, 0.0, 1.0);
  vec3 col = s < edge ? uInk : vCol.rgb * mix(uAmb, vec3(1.0), g) * (1.0 + vGlow * 0.15);
  o = vec4(col * vCol.a, uSee > 0.5 ? vCol.a : 0.0);
}`;

// what lies on the ground: rings, dashed rings and puddles, each a square around its middle
const GROUND_VERT = `
in vec3 iPos; in vec4 iG; in vec4 iCol; in float iGlow; in vec2 iLean;
out vec2 vM; out vec4 vG; out vec4 vCol; out float vGlow;
void main(){
  float R = iG.x + iG.y * 0.5 + 2.0;
  vM = position.xy * R;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(iPos + vec3(vM, dot(vM, iLean)), 1.0);
  vG = iG; vCol = iCol; vGlow = iGlow;
}`;
const GROUND_FRAG = HEAD + `
in vec2 vM; in vec4 vG; in vec4 vCol; in float vGlow;
out vec4 o;
void main(){
  float d = length(vM), r = vG.x, th = vG.y; int sh = int(vG.z + 0.5);
  float an = atan(vM.y, vM.x);
  float band = th * 0.5 - abs(d - r);
  if (sh == ${DASHED}) { if (fract((an + vG.w) / 6.2832 * 10.0) > 0.62) band = -1.0; sh = ${RING}; }
  vec3 col = vCol.rgb;
  // a puddle's edge wobbles and its middle is lighter
  if (sh == ${PUDDLE}) { r *= 1.0 + 0.12 * sin(3.0 * an + vG.w) + 0.07 * sin(5.0 * an - 2.0 * vG.w); if (d < r * 0.62) col *= 1.22; }
  float s = sh == ${RING} ? band : r - d;
  if (s < 0.0 || vCol.a < 0.5) discard;
  float g = clamp(vGlow, 0.0, 1.0);
  o = vec4(s < 0.9 && (sh == ${PUDDLE} || th > 2.2) ? uInk : col * mix(uAmb, vec3(1.0), g) * (1.0 + vGlow * 0.15), 0.0);
}`;

// a dome: half a ball standing on the ground, see-through, brighter where its skin turns away from the eye and at its foot
const DOME_VERT = `
in vec3 iPos; in vec4 iD; in vec4 iCol; in float iGlow;
out vec3 vP; out vec3 vN; out vec3 vE; out vec4 vCol; out float vGlow; out float vT;
void main(){
  vec4 mv = modelViewMatrix * vec4(iPos + position * vec3(iD.x, iD.x, iD.x * (1.0 + iD.z)), 1.0);
  vP = position; vN = normalize(mat3(modelViewMatrix) * position); vE = normalize(-mv.xyz);
  vCol = iCol; vGlow = iGlow; vT = iD.y;
  gl_Position = projectionMatrix * mv;
}`;
const DOME_FRAG = HEAD + `
in vec3 vP; in vec3 vN; in vec3 vE; in vec4 vCol; in float vGlow; in float vT;
out vec4 o;
void main(){
  float rim = 1.0 - abs(dot(normalize(vN), normalize(vE)));
  // flat steps, like the rest of the toon shapes: a faint skin, a brighter rim and foot, and a sheen sliding up it
  float a = vCol.a * (rim > 0.72 ? 2.2 : rim > 0.5 ? 1.3 : 0.8);
  if (vP.z < 0.07) a = max(a, vCol.a * 2.0);
  float sheen = fract(vP.z * 1.5 - vT * 0.22);
  if (sheen > 0.9) a += vCol.a * 0.7;
  a = min(a, 0.9);
  float g = clamp(vGlow, 0.0, 1.0);
  vec3 col = mix(vCol.rgb, vec3(1.0), rim > 0.72 ? 0.35 : 0.0) * mix(uAmb, vec3(1.0), g) * (1.0 + vGlow * 0.15);
  o = vec4(col * a, a);
}`;

// trails: a ribbon of segments, each its own quad; drawn once wide in ink, then in colour over it
const TRAIL_VERT = HEAD + `
uniform float uWiden;
in vec3 iA; in vec3 iB; in vec2 iW; in vec4 iCA; in vec4 iCB; in float iGlow;
out vec4 vCol; out float vGlow;
void main(){
  vec4 ma = modelViewMatrix * vec4(iA, 1.0), mb = modelViewMatrix * vec4(iB, 1.0);
  vec4 ca = projectionMatrix * ma, cb = projectionMatrix * mb;
  vec2 pa = toPx(ca), pb = toPx(cb);
  vec2 d = pb - pa; float l = length(d); vec2 dir = l > 0.001 ? d / l : vec2(1.0, 0.0);
  float x = position.x;
  float w = (mix(iW.x, iW.y, x) * uD / max(1.0, -mix(ma.z, mb.z, x)) + uWiden) * uK;
  vec2 p = mix(pa, pb, x) + dir * (x * 2.0 - 1.0) * w * 0.5 + vec2(-dir.y, dir.x) * position.y * w * 0.5;
  vec4 c = x < 0.5 ? ca : cb;
  gl_Position = vec4((p / uRes * 2.0 - 1.0) * c.w, c.z, c.w);
  vCol = mix(iCA, iCB, x); vGlow = iGlow;
}`;
const TRAIL_FRAG = HEAD + `
uniform float uInked;
in vec4 vCol; in float vGlow;
out vec4 o;
void main(){
  if (vCol.a < 0.35) discard;
  float g = clamp(vGlow, 0.0, 1.0);
  o = vec4(uInked > 0.5 ? uInk : vCol.rgb * mix(uAmb, vec3(1.0), g) * (1.0 + vGlow * 0.12), 0.0);
}`;

/**
 * An instanced draw: a base shape and a row of numbers for each instance, filled again every frame. What is drawn twice,
 * in ink and then in colour, has a mesh for each of its materials over the same numbers, so they are written and sent once.
 */
class Inst {
  readonly meshes: readonly Mesh[];
  readonly cap: number;
  n = 0;
  private readonly g: InstancedBufferGeometry;
  private readonly attrs: InstancedBufferAttribute[] = [];
  /** Each attribute's numbers, and how many each instance takes, in the order `spec` gives them. */
  readonly cols: Array<{ a: Float32Array; k: number }> = [];

  constructor(base: BufferGeometry, spec: ReadonlyArray<readonly [string, number]>, materials: readonly ShaderMaterial[], cap: number) {
    const g = this.g = new InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', must(base.getAttribute('position'), 'a shape\'s corners'));
    for (const [name, k] of spec) {
      const nums = new Float32Array(cap * k), a = new InstancedBufferAttribute(nums, k);
      a.setUsage(DynamicDrawUsage);
      g.setAttribute(name, a); this.attrs.push(a); this.cols.push({ a: nums, k });
    }
    g.instanceCount = 0;
    this.cap = cap;
    this.meshes = materials.map(m => { const mesh = new Mesh(g, m); mesh.frustumCulled = false; return mesh; });
  }
  /** Room for one more this frame: its index, or -1 when full. */
  next(): number { return this.n < this.cap ? this.n++ : -1; }
  /** Hand this frame's instances to the graphics card. */
  end(): void {
    this.g.instanceCount = this.n;
    for (const m of this.meshes) m.visible = this.n > 0;
    if (!this.n) return; // not drawn, so nothing to send
    for (const a of this.attrs) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}
/** Write numbers into one column of an instance. */
function put(c: { a: Float32Array; k: number } | undefined, i: number, v0: number, v1 = 0, v2 = 0, v3 = 0): void {
  if (!c) return;
  const o = i * c.k, a = c.a;
  a[o] = v0; if (c.k > 1) a[o + 1] = v1; if (c.k > 2) a[o + 2] = v2; if (c.k > 3) a[o + 3] = v3;
}

function quad(x0: number): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute([x0, -1, 0, 1, -1, 0, 1, 1, 0, x0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}
function plusShape(): BufferGeometry {
  const a = new BoxGeometry(2, 0.7, 0.7).toNonIndexed().getAttribute('position'), b = new BoxGeometry(0.7, 0.7, 2).toNonIndexed().getAttribute('position');
  const g = new BufferGeometry(), out: number[] = [];
  for (const p of [a, b]) for (let i = 0; i < p.count; i++) out.push(p.getX(i), p.getY(i), p.getZ(i));
  g.setAttribute('position', new Float32BufferAttribute(out, 3));
  return g;
}
/** A tongue of flame: a teardrop on its side, round at the bottom and pointed at the top (up is +z), seven-sided. */
function flameShape(): BufferGeometry {
  const profile: Array<[number, number]> = [[0, -1], [0.55, -0.85], [0.82, -0.4], [0.72, 0.15], [0.42, 0.7], [0.12, 1.25], [0, 1.45]];
  return new LatheGeometry(profile.map(([r, h]) => new Vector2(r, h)), 7).rotateX(Math.PI / 2);
}
const unindexed = (g: BufferGeometry): BufferGeometry => (g.index ? g.toNonIndexed() : g);
const SHAPES: Record<ToonKind, () => BufferGeometry> = {
  spark: () => new OctahedronGeometry(1, 0), ember: () => new IcosahedronGeometry(1, 0), core: () => new IcosahedronGeometry(1, 1),
  puff: () => new IcosahedronGeometry(1, 1), drop: () => new IcosahedronGeometry(1, 0), grain: () => new OctahedronGeometry(1, 0),
  rock: () => new DodecahedronGeometry(1, 0), leaf: () => new OctahedronGeometry(1, 0), plus: plusShape, flame: flameShape,
};

function runeTexture(): DataTexture {
  const d = new Uint8Array(20 * 5 * 4);
  GLYPHS.forEach((glyph, i) => glyph.split('|').forEach((row, y) => [...row].forEach((ch, x) => {
    const o = ((4 - y) * 20 + i * 5 + x) * 4, v = ch === '#' ? 255 : 0;
    d[o] = d[o + 1] = d[o + 2] = d[o + 3] = v;
  })));
  const t = new DataTexture(d, 20, 5);
  t.magFilter = t.minFilter = NearestFilter; t.needsUpdate = true;
  return t;
}

const MESH_SPEC = [['iPos', 3], ['iQ', 4], ['iS', 3], ['iCol', 4], ['iGlow', 1]] as const;
const FLAT_SPEC = [['iPos', 3], ['iVel', 3], ['iCol', 4], ['iP', 4], ['iGlow', 1]] as const;
const GROUND_SPEC = [['iPos', 3], ['iG', 4], ['iCol', 4], ['iGlow', 1], ['iLean', 2]] as const;
const DOME_SPEC = [['iPos', 3], ['iD', 4], ['iCol', 4], ['iGlow', 1]] as const;
const TRAIL_SPEC = [['iA', 3], ['iB', 3], ['iW', 2], ['iCA', 4], ['iCB', 4], ['iGlow', 1]] as const;

export class ToonFx {
  /** What the stage draws: the particles under one group that stretches map pixels into the scene. */
  readonly scene = new Scene();
  private readonly view = { uRes: { value: new Vector2(1, 1) }, uK: { value: 1 }, uD: { value: 100 }, uInk: { value: new Vector3(...INK) }, uAmb: { value: new Vector3(1, 1, 1) } };
  private readonly solids: Record<ToonKind, Inst>;
  private readonly ground: Inst; private readonly flats: Inst; private readonly haze: Inst; private readonly domes: Inst; private readonly trails: Inst;
  private readonly all: Inst[];
  /** The tall grass of the area, which stands until it is planted again. */
  readonly tallGrass: TallGrass;

  /**
   * `ground` says how high the ground stands at a point of the map: everything handed over is at a height above that. `aside`
   * gives the x a thing there is drawn at, so it stays over what stands beside it (Diorama's own `aside`).
   */
  constructor(stretch: Matrix4, private readonly lieOf: (x: number, y: number) => number, private readonly aside: (x: number, y: number) => number) {
    const root = new Group();
    root.matrixAutoUpdate = false; root.matrix.copy(stretch); root.matrixWorldNeedsUpdate = true;
    this.scene.add(root);
    const runes = { value: runeTexture() };
    const mat = (vert: string, frag: string, extra: Record<string, IUniform>, o: { side?: Side; see?: boolean; depthWrite?: boolean } = {}): ShaderMaterial => new ShaderMaterial({
      glslVersion: GLSL3, vertexShader: vert, fragmentShader: frag, uniforms: { ...this.view, ...extra },
      // the stretch turns faces inside out, so what faces the camera is chosen by `side`, flat things show both
      side: o.side ?? DoubleSide, depthTest: true, depthWrite: o.depthWrite ?? !o.see, transparent: o.see ?? false,
      ...(o.see ? { premultipliedAlpha: true } : {}),
    });
    const sun = { value: SUN };
    const m: Partial<Record<ToonKind, Inst>> = {};
    const order: Inst[] = [];
    this.ground = new Inst(quad(-1), GROUND_SPEC, [mat(GROUND_VERT, GROUND_FRAG, {})], 64);
    order.push(this.ground);
    for (const k of TOON_KINDS) {
      const base = unindexed(SHAPES[k]());
      // the stretch mirrors the scene, so a mesh's outside faces are its back faces here: the ink hull draws the other side
      const fill = mat(MESH_VERT, MESH_FRAG, { uHull: { value: 0 }, uSun: sun }), ink = mat(MESH_VERT, MESH_FRAG, { uHull: { value: HULL }, uSun: sun }, { side: BackSide });
      order.push(m[k] = new Inst(base, MESH_SPEC, [fill, ink], 2048));
    }
    this.solids = { spark: must(m.spark, 'sparks'), ember: must(m.ember, 'embers'), core: must(m.core, 'cores'), puff: must(m.puff, 'puffs'), drop: must(m.drop, 'drops'), grain: must(m.grain, 'grains'), rock: must(m.rock, 'rocks'), leaf: must(m.leaf, 'leaves'), plus: must(m.plus, 'pluses'), flame: must(m.flame, 'flames') };
    this.flats = new Inst(quad(-1), FLAT_SPEC, [mat(FLAT_VERT, FLAT_FRAG, { uRunes: runes, uSee: { value: 0 } })], 1024);
    this.haze = new Inst(quad(-1), FLAT_SPEC, [mat(FLAT_VERT, FLAT_FRAG, { uRunes: runes, uSee: { value: 1 } }, { see: true })], 512);
    this.trails = new Inst(quad(0), TRAIL_SPEC, [mat(TRAIL_VERT, TRAIL_FRAG, { uWiden: { value: 2 }, uInked: { value: 1 } }, { depthWrite: false }), mat(TRAIL_VERT, TRAIL_FRAG, { uWiden: { value: 0 }, uInked: { value: 0 } }, { depthWrite: false })], 2048);
    // half a ball, its flat side down: the sphere is made with its pole up y, and height here is z
    this.domes = new Inst(new SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(Math.PI / 2), DOME_SPEC, [mat(DOME_VERT, DOME_FRAG, {}, { see: true })], 32);
    order.push(this.flats, this.trails, this.haze, this.domes);
    this.all = order;
    for (const it of order) root.add(...it.meshes);
    this.tallGrass = new TallGrass(root, this.view, lieOf);
    // every mesh stays where it is, in map pixels: only its instances move
    this.scene.updateMatrixWorld();
    this.scene.matrixWorldAutoUpdate = false;
  }

  /** Start a frame: nothing to draw yet. */
  begin(): void { for (const it of this.all) it.n = 0; this.tallGrass.shown = false; }
  /** Anything to draw this frame? */
  get busy(): boolean { return this.tallGrass.shown || this.all.some(it => it.n > 0); }

  /** A solid shape at (x, y, h), turned by the quaternion q, sized (sx, sy, sz), with a colour that glows by `glow` (0 none, 1 and up shines). */
  mesh(kind: ToonKind, x: number, y: number, h: number, qx: number, qy: number, qz: number, qw: number, sx: number, sy: number, sz: number, r: number, g: number, b: number, glow: number): void {
    const it = this.solids[kind], i = it.next();
    if (i < 0) return;
    const c = it.cols;
    put(c[0], i, this.aside(x, y), y, h + this.lieOf(x, y)); put(c[1], i, qx, qy, qz, qw); put(c[2], i, sx, sy, sz); put(c[3], i, r, g, b, 1); put(c[4], i, glow);
  }

  /** A flat bit facing the camera (`STAR`, `RUNE` + glyph, or 0 a round blob), `size` game pixels across at the middle of the screen, turned by `rot`, stretched by `stretch` along the way it moves. See-through (`a` under 1) ones are haze: drawn last, uninked. */
  flat(shape: number, x: number, y: number, h: number, vx: number, vy: number, vh: number, size: number, rot: number, stretch: number, r: number, g: number, b: number, a: number, glow: number): void {
    const it = a < 0.99 ? this.haze : this.flats, i = it.next();
    if (i < 0) return;
    const c = it.cols;
    put(c[0], i, this.aside(x, y), y, h + this.lieOf(x, y)); put(c[1], i, vx, vy, vh); put(c[2], i, r, g, b, a); put(c[3], i, size, rot, shape, stretch); put(c[4], i, glow);
  }

  /** Something lying on the ground at (x, y), `h` above it: a ring of radius `radius` and band `thick` (`RING`, `DASHED`, turned by `rot`) or a puddle (`PUDDLE`). */
  onGround(shape: number, x: number, y: number, h: number, radius: number, thick: number, rot: number, r: number, g: number, b: number, a: number, glow: number): void {
    const it = this.ground, i = it.next();
    if (i < 0) return;
    const c = it.cols;
    // it lies as the ground does
    const at = this.lieOf(x, y), far = Math.max(4, radius * 0.7);
    put(c[0], i, this.aside(x, y), y, h + at); put(c[1], i, radius, thick, shape, rot); put(c[2], i, r, g, b, a); put(c[3], i, glow);
    put(c[4], i, (this.lieOf(x + far, y) - this.lieOf(x - far, y)) / (2 * far), (this.lieOf(x, y + far) - this.lieOf(x, y - far)) / (2 * far));
  }

  /** A see-through dome standing on the ground at (x, y), `h` above it, `radius` across its foot from the middle and that high, or higher by the share `tall`; `time` (seconds) moves the sheen up its skin. */
  dome(x: number, y: number, h: number, radius: number, r: number, g: number, b: number, a: number, glow: number, time: number, tall = 0): void {
    const it = this.domes, i = it.next();
    if (i < 0) return;
    const c = it.cols;
    put(c[0], i, this.aside(x, y), y, h + this.lieOf(x, y)); put(c[1], i, radius, time, tall, 0); put(c[2], i, r, g, b, a); put(c[3], i, glow);
  }

  /** One straight streak from a to b in one solid colour, `wa` and `wb` pixels wide at its ends: a piece of a lightning bolt. In ink, then in colour. */
  streak(ax: number, ay: number, ah: number, bx: number, by: number, bh: number, wa: number, wb: number, r: number, g: number, b: number, glow: number): void {
    const it = this.trails, c = it.cols, i = it.next();
    if (i < 0) return;
    put(c[0], i, this.aside(ax, ay), ay, ah + this.lieOf(ax, ay)); put(c[1], i, this.aside(bx, by), by, bh + this.lieOf(bx, by)); put(c[2], i, wa, wb); put(c[3], i, r, g, b, 1); put(c[4], i, r, g, b, 1); put(c[5], i, glow);
  }

  /**
   * A trail through the first `n` points of `at` (x, y, h each, its tail first), `width` pixels wide at its head and in
   * the colour there. It is drawn as a segment between each two points, thin, dim and faint at the tail: in ink, then in colour.
   */
  trail(at: Float64Array, n: number, width: number, r: number, g: number, b: number, a: number, glow: number): void {
    const it = this.trails, c = it.cols;
    for (let p = 1, k = 3; p < n; p++, k += 3) {
      const i = it.next(), from = (p - 1) / (n - 1), to = p / (n - 1), dim = 0.75 + 0.25 * from; // how far along the trail the two ends are
      if (i < 0) return;
      const ax = at[k - 3] ?? 0, ay = at[k - 2] ?? 0, bx = at[k] ?? 0, by = at[k + 1] ?? 0;
      put(c[0], i, this.aside(ax, ay), ay, (at[k - 1] ?? 0) + this.lieOf(ax, ay)); put(c[1], i, this.aside(bx, by), by, (at[k + 2] ?? 0) + this.lieOf(bx, by));
      put(c[2], i, width * (0.25 + 0.75 * from), width * (0.25 + 0.75 * to));
      put(c[3], i, r * dim, g * dim, b * dim, a * from); put(c[4], i, r, g, b, a * to); put(c[5], i, glow);
    }
  }

  /**
   * Draw what was handed over, into the target already set, over the scene and against its depth. `k` is real pixels
   * for each game pixel, `D` how far the camera stands from the middle of the view, `ambient` the light in the open
   * (what does not glow is lit by it).
   */
  draw(r: WebGLRenderer, camera: Camera, w: number, h: number, k: number, D: number, ambient: readonly [number, number, number]): void {
    for (const it of this.all) it.end();
    this.tallGrass.ready();
    if (!this.busy) return;
    const v = this.view;
    v.uRes.value.set(w, h); v.uK.value = k; v.uD.value = D;
    v.uAmb.value.set(Math.max(0.45, ambient[0]), Math.max(0.45, ambient[1]), Math.max(0.45, ambient[2]));
    r.render(this.scene, camera);
  }
}
