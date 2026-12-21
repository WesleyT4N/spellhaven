// The full 3D stage: the same world as the diorama (diorama.ts), but as a real 3D place. The ground has hills, banks
// and water, the camera stands anywhere round the mage, and everything solid is drawn in three flat tones with an
// inked outline (cel shading). It is handed the same things as the diorama by the same calls, so a scene can show its
// world on either (src/scenes/hdView.ts); what it needs more (the land, the air, where the camera is) is set on it
// each frame by src/scenes/full3d.ts.
//
// A place here is x across the map, y up, z down the map, one unit a map pixel. Things handed over by the map's
// (x, y) and a height stand on the land there.
//
// A frame: the shadow map from the sun; the picture itself, with what each thing is in its alpha; the grass, the sky,
// the water and the particles; then ink where two things meet, bloom, and smooth edges (full3dShaders.ts).
import {
  AddEquation, Box2, BufferAttribute, BufferGeometry, Color, ColorManagement, CustomBlending, DataTexture, DepthTexture, DoubleSide, DynamicDrawUsage, FrontSide, GLSL3,
  InstancedBufferAttribute, InstancedBufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, LessEqualCompare, LessEqualDepth, LinearFilter,
  LinearMipmapLinearFilter, LinearSRGBColorSpace, Matrix4, Mesh, NearestFilter, NoBlending, OneFactor, OneMinusSrcAlphaFactor, OrthographicCamera, PerspectiveCamera, PlaneGeometry,
  RawShaderMaterial, RepeatWrapping, Scene, Sphere, SrcAlphaFactor, StaticDrawUsage, Texture, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4,
  WebGLRenderer, WebGLRenderTarget, ZeroFactor, Material, type IUniform, type Object3D,
} from 'three';
import { must } from '../must';
import type { AtlasPoint, Cam, Corner, Diorama, DioramaLight, DioramaLook, Four } from './diorama';
import type { Figure } from './figureFile';
import { figureGeometry, type FigureOpts } from './figures';
import {
  ACTOR_DEPTH, ACTOR_VERT, ART_DEPTH_FRAG, BLUR_FRAG, BRIGHT_FRAG, CARD_DEPTH, CARD_FRAG, CARD_VERT, DEPTH_FRAG, FACE_DEPTH, FACE_FRAG, FACE_VERT, FIGURE_FRAG, FINAL_FRAG,
  FULL_VERT, GLOW_FRAG, GLOW_VERT, GRASS_FRAG, GRASS_VERT, GROUND_FRAG, GROUND_VERT, INK_FRAG, LAMPS, PLANT_DEPTH, PLANT_VERT, SKY_FRAG, WATER_FRAG, WATER_VERT,
} from './full3dShaders';
import { landAt, type Air, type Land, type View3d } from './land';
import { ToonFx, type ToonKind } from './toonFx';

/** What a scene can do with a stage, whichever it is. */
export type Stage = Pick<Diorama, keyof Diorama>;

/** The most bones a figure may have (as in figures.ts). */
const BONES = 20;
/** The shadow map: its size, and how far round the middle of the view it reaches, in map pixels. */
const SHADE = 2048, SHADE_REACH = 520;
/** How far round the mage the scene's own sheets of ground pictures reach, and how far off grass still grows. */
const SHEET_REACH = 460, GRASS_REACH = 760;
/** The camera distance those reaches are for: one further back (with a longer lens) sees as far past the mage. */
const NEAR_BY = 330;
/** How far a character leans back, so that a camera looking down on him sees his face and not only his hat. */
const LEAN = 20 * Math.PI / 180, LEAN_COS = Math.cos(LEAN), LEAN_SIN = Math.sin(LEAN);
/** From (x, y, height) on the map to a place on the stage. */
const TO_STAGE = new Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1);
const CORNERS = [0, 1, 2, 2, 1, 3] as const, STILL = [0, 0, 0, 0] as const;

type Uniforms = Record<string, IUniform>;
const num = (value = 0): { value: number } => ({ value });
const v3 = (x = 0, y = 0, z = 0): { value: Vector3 } => ({ value: new Vector3(x, y, z) });
const v4 = (): { value: Vector4 } => ({ value: new Vector4() });
const v2 = (x = 1, y = 1): { value: Vector2 } => ({ value: new Vector2(x, y) });
const tex = (): { value: Texture | null } => ({ value: null });
/** What every shader is told, once a frame. */
const shared = () => ({
  uTime: num(), uEye: v3(), uViewProj: { value: new Matrix4() }, uSun: v3(0, 1, 0), uLit: v3(1, 1, 1), uShade: v3(1, 1, 1), uHorizon: v3(), uZenith: v3(), uCloud: v3(1, 1, 1), uHaze: v2(900, 2000), uBack: num(),
  uShadowMap: tex(), uShadowMat: { value: new Matrix4() }, uShadowOn: num(), uShadowAt: v4(),
  uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector4()) }, uLampCol: { value: Array.from({ length: LAMPS }, () => new Vector3()) }, uLampN: num(),
  uWindow: v4(), uRoom: v4(), uNoise: tex(), uSea: num(-999), uNight: num(), uRight: v3(1, 0, 0), uUp: v3(0, 1, 0),
  uAtlas0: tex(), uAtlas1: tex(), uSize0: v2(), uSize1: v2(), uOver: tex(), uOverRect: v4(),
  uKindsA: tex(), uKindsB: tex(), uGrid: v3(1, 1, 0), uRock: num(), uPlain: num(), uWalker: v3(), uReach: num(GRASS_REACH), uOpen: num(1), uUnproject: { value: new Matrix4() },
});
/** What one figure is told just before it is drawn. */
const single = () => ({ uBones: { value: new Float32Array(BONES * 12) }, uAt: v4(), uId: num(), uTint: v4(), uFade: num(), uGlow: num(1) });
const finishing = () => ({
  uTex: tex(), uDepth: tex(), uBloom: tex(), uNearFar: v2(), uPx: v2(), uWide: v3(), uInk: v3(0.13, 0.09, 0.17), uDir: v2(), uBloomK: num(), uVignette: num(),
});

const SOLID = { depthTest: true, depthWrite: true, depthFunc: LessEqualDepth, blending: NoBlending };
/** Laid over what is there by its alpha, leaving what the picture says each thing is. */
const OVER = { depthTest: true, depthWrite: false, blending: CustomBlending, blendEquation: AddEquation, blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor };
function shader(vertexShader: string, fragmentShader: string, uniforms: Uniforms, o: Record<string, unknown> = {}): RawShaderMaterial {
  return new RawShaderMaterial({ vertexShader, fragmentShader, uniforms, glslVersion: GLSL3, side: DoubleSide, depthTest: false, depthWrite: false, blending: NoBlending, ...o });
}

/** Corners for the graphics card, filled anew each frame (or, `kept`, now and then), and the meshes that draw them. */
class Rows {
  a: Float32Array<ArrayBuffer>; length = 0; dirty = true;
  private geo = new BufferGeometry(); private buf: InterleavedBuffer;
  readonly meshes: Mesh[];
  constructor(readonly stride: number, private attrs: ReadonlyArray<readonly [string, number]>, mats: Material[], readonly kept = false) {
    this.a = new Float32Array(stride * 6 * 64);
    this.buf = this.build();
    this.meshes = mats.map(m => { const it = new Mesh(this.geo, m); it.frustumCulled = false; it.matrixAutoUpdate = false; return it; });
  }
  private build(): InterleavedBuffer {
    const buf = new InterleavedBuffer(this.a, this.stride).setUsage(this.kept ? StaticDrawUsage : DynamicDrawUsage);
    this.geo.dispose(); this.geo = new BufferGeometry();
    let at = 0;
    for (const [name, n] of this.attrs) { this.geo.setAttribute(name, new InterleavedBufferAttribute(buf, n, at)); at += n; }
    return buf;
  }
  put(...v: number[]): void {
    if (this.length + v.length > this.a.length) {
      const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b;
      this.buf = this.build(); for (const m of this.meshes) m.geometry = this.geo;
    }
    this.a.set(v, this.length); this.length += v.length;
  }
  /** Hand over what is there. Gives how many bytes went. */
  sync(): number {
    const go = !this.kept || this.dirty; this.dirty = false;
    for (const m of this.meshes) m.visible = this.length > 0;
    this.geo.setDrawRange(0, this.length / this.stride);
    if (!go || !this.length) return 0;
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.length); this.buf.needsUpdate = true;
    return this.length * 4;
  }
}

/** The particles (toonFx.ts), standing on the land instead of a flat map, and leaving the ink's numbers alone. */
class LandToon extends ToonFx {
  constructor(private readonly up: (x: number, y: number) => number) {
    super(TO_STAGE);
    this.scene.traverse((it: Object3D) => {
      if (it instanceof Mesh && it.material instanceof Material && it.material.transparent) Object.assign(it.material, { ...OVER, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor });
    });
  }
  override mesh(kind: ToonKind, x: number, y: number, h: number, qx: number, qy: number, qz: number, qw: number, sx: number, sy: number, sz: number, r: number, g: number, b: number, glow: number): void {
    super.mesh(kind, x, y, h + this.up(x, y), qx, qy, qz, qw, sx, sy, sz, r, g, b, glow);
  }
  override flat(shape: number, x: number, y: number, h: number, vx: number, vy: number, vh: number, size: number, rot: number, stretch: number, r: number, g: number, b: number, a: number, glow: number): void {
    super.flat(shape, x, y, h + this.up(x, y), vx, vy, vh, size, rot, stretch, r, g, b, a, glow);
  }
  override onGround(shape: number, x: number, y: number, h: number, radius: number, thick: number, rot: number, r: number, g: number, b: number, a: number, glow: number): void {
    // it lies flat, so it is held up over the highest ground under it
    const k = radius * 0.7, top = Math.max(this.up(x, y), this.up(x - k, y), this.up(x + k, y), this.up(x, y - k), this.up(x, y + k));
    super.onGround(shape, x, y, h + top + 0.6, radius, thick, rot, r, g, b, a, glow);
  }
  override dome(x: number, y: number, h: number, radius: number, r: number, g: number, b: number, a: number, glow: number, time: number): void {
    super.dome(x, y, h + this.up(x, y), radius, r, g, b, a, glow, time);
  }
  override trail(ax: number, ay: number, ah: number, bx: number, by: number, bh: number, wa: number, wb: number, ra: number, ga: number, ba: number, aa: number, r: number, g: number, b: number, ab: number, glow: number): void {
    super.trail(ax, ay, ah + this.up(ax, ay), bx, by, bh + this.up(bx, by), wa, wb, ra, ga, ba, aa, r, g, b, ab, glow);
  }
}

/** A tuft: three blades leaning out from one foot, nine or so pixels tall. */
function tuft(): BufferGeometry {
  const p: number[] = [];
  for (let i = 0; i < 3; i++) {
    const t = i * 2.1 + 0.4, c = Math.cos(t), s = Math.sin(t), h = 9 - i * 1.6, out = 1.6 + i * 0.7, w = 1.15;
    // foot left, foot right, middle left, middle right, tip
    const at = (o: number, across: number, up: number): [number, number, number] => [c * o - s * across, up, s * o + c * across];
    const a = at(0.4, -w, 0), b = at(0.4, w, 0), d = at(out * 0.6, -w * 0.8, h * 0.55), e = at(out * 0.6, w * 0.8, h * 0.55), f = at(out * 1.9, 0, h);
    p.push(...a, ...b, ...d, ...d, ...b, ...e, ...d, ...e, ...f);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  return g;
}

/**
 * A lighter copy of a figure: corners closer together than `cell` pixels become one, and the faces that leaves flat
 * are dropped. For what is far off, and for throwing shadows, where nobody can tell.
 */
const lightened = new Map<string, BufferGeometry>();
function lighter(f: Figure, cell: number): BufferGeometry {
  const key = `${f.name} ${cell}`, had = lightened.get(key);
  if (had) return had;
  const from = figureGeometry(f), at = from.getAttribute('position'), nrm = from.getAttribute('normal'), part = from.getAttribute('aPart'), index = must(from.getIndex(), 'a figure\'s index');
  const cells = new Map<string, number>(), to: number[] = [], pos: number[] = [], sum: number[] = [], first: number[] = [];
  for (let i = 0; i < at.count; i++) {
    // corners of another bone or paint stay apart, so that parts keep their edges
    const k = `${Math.round(at.getX(i) / cell)} ${Math.round(at.getY(i) / cell)} ${Math.round(at.getZ(i) / cell)} ${part.getX(i)} ${part.getY(i)}`;
    let n = cells.get(k);
    if (n === undefined) { cells.set(k, n = first.length); first.push(i); pos.push(0, 0, 0, 0); sum.push(0, 0, 0); }
    to.push(n);
    for (const [j, v] of [at.getX(i), at.getY(i), at.getZ(i), 1].entries()) pos[n * 4 + j] = (pos[n * 4 + j] ?? 0) + v;
    for (const [j, v] of [nrm.getX(i), nrm.getY(i), nrm.getZ(i)].entries()) sum[n * 3 + j] = (sum[n * 3 + j] ?? 0) + v;
  }
  const faces: number[] = [], seen = new Set<string>();
  for (let i = 0; i < index.count; i += 3) {
    const a = to[index.getX(i)] ?? 0, b = to[index.getX(i + 1)] ?? 0, c = to[index.getX(i + 2)] ?? 0, k = [a, b, c].sort((p, q) => p - q).join(' ');
    if (a === b || b === c || a === c || seen.has(k)) continue;
    seen.add(k); faces.push(a, b, c);
  }
  const g = new BufferGeometry(), n = first.length, p3 = new Float32Array(n * 3), n3 = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const l = Math.hypot(sum[i * 3] ?? 0, sum[i * 3 + 1] ?? 0, sum[i * 3 + 2] ?? 0) || 1, count = pos[i * 4 + 3] ?? 1;
    for (let j = 0; j < 3; j++) { p3[i * 3 + j] = (pos[i * 4 + j] ?? 0) / count; n3[i * 4 + j] = Math.round((sum[i * 3 + j] ?? 0) / l * 127); }
  }
  g.setAttribute('position', new BufferAttribute(p3, 3)); g.setAttribute('normal', new BufferAttribute(n3, 4, true));
  for (const name of ['aPart', 'aLight', 'aBase', 'aDark']) {
    const was = from.getAttribute(name), now = new Uint8Array(n * 4);
    first.forEach((i, j) => { for (let c = 0; c < 4; c++) now[j * 4 + c] = was.array[i * 4 + c] ?? 0; });
    g.setAttribute(name, new BufferAttribute(now, 4, was.normalized));
  }
  g.setIndex(faces);
  lightened.set(key, g);
  return g;
}

/** Noise that tiles, 256 by 256: smooth in r and g, and a field of cobbles in b (how far the nearest joint is) and a (which cobble). */
function noisePicture(): DataTexture {
  const N = 256, d = new Uint8Array(N * N * 4), fract = (v: number): number => v - Math.floor(v), hash = (x: number, y: number, k: number): number => fract(Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453);
  const wave = (x: number, y: number, cells: number, k: number): number => {
    const u = x / N * cells, v = y / N * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, s = f * f * (3 - 2 * f), t = g * g * (3 - 2 * g), h = (a: number, b: number): number => hash(a % cells, b % cells, k);
    return (h(i, j) * (1 - s) + h(i + 1, j) * s) * (1 - t) + (h(i, j + 1) * (1 - s) + h(i + 1, j + 1) * s) * t;
  };
  const C = 16, size = N / C;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = (y * N + x) * 4;
    d[o] = 255 * (wave(x, y, 4, 1) * 0.5 + wave(x, y, 8, 2) * 0.3 + wave(x, y, 16, 3) * 0.2);
    d[o + 1] = 255 * (wave(x, y, 6, 4) * 0.5 + wave(x, y, 12, 5) * 0.3 + wave(x, y, 24, 6) * 0.2);
    let a = 99, b = 99, which = 0;
    const cx = Math.floor(x / size), cy = Math.floor(y / size);
    for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
      const wx = (i + C) % C, wy = (j + C) % C, r = Math.hypot((i + 0.15 + 0.7 * hash(wx, wy, 7)) * size - x, (j + 0.15 + 0.7 * hash(wx, wy, 8)) * size - y);
      if (r < a) { b = a; a = r; which = hash(wx, wy, 9); } else if (r < b) b = r;
    }
    d[o + 2] = Math.min(255, (b - a) / 2 * 16 * 1.0); d[o + 3] = 255 * which;
  }
  const t = new DataTexture(d, N, N);
  t.wrapS = t.wrapT = RepeatWrapping; t.magFilter = LinearFilter; t.minFilter = LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

/** One moving figure this frame. */
interface Show { bones: Float32Array<ArrayBuffer>; at: Vector4; tint: Vector4; id: number; fade: number; glow: number }
/** Standing figures of one kind, all in one draw. */
/** How coarse the trees beyond the map's edge are, and what throws the shadows (`lighter`), in map pixels. */
const FAR_CELL = 9, SHADE_CELL = 4.5;
/** How big the squares are that the far trees are drawn by. */
const WOOD = 420;
/** `far` ones stand beyond the map's edge, where their shadows are not worth drawing. */
interface Plants { figure: Figure; far: boolean; rows: number[]; meshes: Mesh[] }

export class Full3d implements Stage {
  /** The land of the area shown, the air of the hour, and where the camera is. A scene sets them before `begin`. */
  view: View3d = { x: 0, y: 0, h: 24, yaw: 0, pitch: 0.7, dist: 420, fov: 40 };
  air: Air = { sun: [0, 1, 0], lit: [1, 1, 1], shade: [0.6, 0.6, 0.8], zenith: [0.3, 0.6, 0.9], horizon: [0.8, 0.9, 1], cloud: [1, 1, 1], haze: [900, 2200], night: 0, open: true, shadows: true, sea: -999 };
  /** The floor of a room (left, top, right, bottom on the map), beyond which there is nothing; null out of doors. */
  room: readonly [number, number, number, number] | null = null;
  /** The round window cut in what hides the mage, 0 (shut) to 1. */
  window = 0;
  scenery: unknown = null;
  readonly toon: ToonFx = new LandToon((x, y) => this.up(x, y));

  private readonly r: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(40, 1, 6, 5200);
  private readonly sunCam = new OrthographicCamera(-1, 1, 1, -1, 1, 4000);
  private readonly u = shared(); private readonly one = single(); private readonly mu = finishing();
  private readonly solid = new Scene(); private readonly casts = new Scene(); private readonly late = new Scene(); private readonly floor = new Scene(); private readonly glowing = new Scene();
  private readonly m: Record<'ground' | 'grass' | 'water' | 'actor' | 'actorDepth' | 'plant' | 'plantDepth' | 'face' | 'faceDepth' | 'card' | 'cardDepth' | 'glow' | 'sky' | 'ink' | 'bright' | 'blur' | 'final', RawShaderMaterial>;
  private readonly post: Mesh;
  private readonly tuft = tuft();
  private readonly shadow: WebGLRenderTarget;
  private targets: { scene: WebGLRenderTarget; inked: WebGLRenderTarget; quarter: [WebGLRenderTarget, WebGLRenderTarget] } | null = null;
  private tw = 0; private th = 0;
  private landNow: Land | null = null; private landMeshes: Mesh[] = [];
  // the scene's own pictures, by name
  private pics = new Map<string, { t: Texture; from: Texture; w: number; h: number }>();
  // this frame's lists and the still scenery's
  private faces: Rows; private cards: Rows; private shades: Rows; private glows: Rows; private stillFaces: Rows; private stillCards: Rows; private stillShades: Rows;
  private toFaces: Rows; private toCards: Rows; private toShades: Rows; private recording = false;
  private plants = new Map<Figure, Plants>(); private woods = new Map<string, Plants>();
  private actors: Array<{ show: Show; lit: Mesh; cast: Mesh }> = []; private actorN = 0;
  private lamps: DioramaLight[] = [];
  private cam: Cam = { x: 0, y: 0, viewW: 640, viewH: 384 };
  private sentBytes = 0;
  private region = new Box2(); private corner = new Vector2();
  private v = new Vector3(); private w = new Vector3(); private col = new Color();

  static make(canvas: HTMLCanvasElement): Full3d | null {
    try { return new Full3d(canvas); } catch (e) { console.warn('full 3D: no WebGL stage', e); return null; }
  }

  private constructor(canvas: HTMLCanvasElement) {
    ColorManagement.enabled = false;
    const r = this.r = new WebGLRenderer({ canvas, alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    r.outputColorSpace = LinearSRGBColorSpace; r.autoClear = false; r.sortObjects = false; r.info.autoReset = false;
    const u = this.u, one = this.one, mu = this.mu, front = { ...SOLID, side: FrontSide };
    this.m = {
      ground: shader(GROUND_VERT, GROUND_FRAG, { ...u }, front), grass: shader(GRASS_VERT, GRASS_FRAG, { ...u }, SOLID),
      water: shader(WATER_VERT, WATER_FRAG, { ...u }, { ...OVER, blendSrc: SrcAlphaFactor, blendDst: OneMinusSrcAlphaFactor, side: DoubleSide }),
      actor: shader(ACTOR_VERT(BONES), FIGURE_FRAG(false), { ...u, ...one }, front), actorDepth: shader(ACTOR_DEPTH(BONES), DEPTH_FRAG, { ...u, ...one }, SOLID),
      plant: shader(PLANT_VERT, FIGURE_FRAG(true), { ...u, uTint: { value: new Vector4(0, 0, 0, 0) }, uFade: num(), uGlow: num(1) }, front), plantDepth: shader(PLANT_DEPTH, DEPTH_FRAG, { ...u }, SOLID),
      face: shader(FACE_VERT, FACE_FRAG, { ...u }, SOLID), faceDepth: shader(FACE_DEPTH, ART_DEPTH_FRAG, { ...u }, SOLID),
      card: shader(CARD_VERT, CARD_FRAG, { ...u }, SOLID), cardDepth: shader(CARD_DEPTH, ART_DEPTH_FRAG, { ...u }, SOLID),
      glow: shader(GLOW_VERT, GLOW_FRAG, { ...u }, { ...OVER, blendSrc: OneFactor, blendDst: OneFactor }),
      sky: shader(FULL_VERT, SKY_FRAG, { ...u }, { depthTest: true, depthFunc: LessEqualDepth }),
      ink: shader(FULL_VERT, INK_FRAG, { ...mu, uHorizon: u.uHorizon, uHaze: u.uHaze, uBack: u.uBack }), bright: shader(FULL_VERT, BRIGHT_FRAG, { ...mu }), blur: shader(FULL_VERT, BLUR_FRAG, { ...mu }), final: shader(FULL_VERT, FINAL_FRAG, { ...mu }),
    };
    const m = this.m, FACE = [['position', 3], ['aUv', 2], ['aHow', 4]] as const, CARD = [['position', 3], ['aOff', 2], ['aUv', 2], ['aHow', 4]] as const;
    this.faces = new Rows(9, FACE, [m.face, m.faceDepth]); this.stillFaces = new Rows(9, FACE, [m.face, m.faceDepth], true);
    this.cards = new Rows(11, CARD, [m.card]); this.stillCards = new Rows(11, CARD, [m.card], true);
    this.shades = new Rows(11, CARD, [m.cardDepth]); this.stillShades = new Rows(11, CARD, [m.cardDepth], true);
    this.glows = new Rows(9, [['position', 3], ['aCorner', 3], ['aCol', 3]], [m.glow]);
    this.toFaces = this.faces; this.toCards = this.cards; this.toShades = this.shades;
    for (const l of [this.stillFaces, this.faces]) { this.solid.add(must(l.meshes[0], 'faces')); this.casts.add(must(l.meshes[1], 'faces')); }
    for (const l of [this.stillCards, this.cards]) this.solid.add(must(l.meshes[0], 'cards'));
    for (const l of [this.stillShades, this.shades]) this.casts.add(must(l.meshes[0], 'shades'));
    this.glowing.add(must(this.glows.meshes[0], 'glows'));
    this.post = new Mesh(new PlaneGeometry(2, 2), m.sky); this.post.frustumCulled = false;
    this.shadow = new WebGLRenderTarget(SHADE, SHADE, { depthBuffer: true, stencilBuffer: false, depthTexture: new DepthTexture(SHADE, SHADE, UnsignedIntType), minFilter: NearestFilter, magFilter: NearestFilter });
    const d = must(this.shadow.depthTexture, 'the shadow map'); d.compareFunction = LessEqualCompare; d.minFilter = LinearFilter; d.magFilter = LinearFilter;
    u.uShadowMap.value = d; u.uNoise.value = noisePicture();
    const blank = new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); blank.needsUpdate = true;
    for (const s of [u.uAtlas0, u.uAtlas1, u.uOver, u.uKindsA, u.uKindsB]) s.value = blank;
    // the shadow map has to be there before anything that reads it is built
    r.setRenderTarget(this.shadow); r.clear(true, true, false);
    let bad = '';
    r.debug.onShaderError = (gl, program, vs, fs) => { bad = `${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''} ${gl.getProgramInfoLog(program) ?? ''}`.trim() || 'link failed'; };
    // a shader that does not build means no stage: a one-pixel draw with each makes Three.js build them all now
    const tiny = new WebGLRenderTarget(1, 1);
    r.setRenderTarget(tiny);
    for (const [name, mat] of Object.entries(m)) { this.post.material = mat; r.render(this.post, this.camera); if (bad) throw new Error(`shader ${name}: ${bad}`); }
    r.setRenderTarget(null); tiny.dispose(); this.post.material = m.sky;
  }

  // ------------------------------------------------------------------ the land
  /** How high the ground is at a point of the map. */
  private up(x: number, y: number): number { return this.landNow ? landAt(this.landNow, x, y) : 0; }
  heightAt = (x: number, y: number): number => this.up(x, y);

  /** Show this land from now on. `rocky`: its high ground is cave rock, which is cut away where it hides the mage. */
  land(l: Land, rocky: boolean): void {
    if (this.landNow === l) return;
    this.landNow = l;
    for (const m of this.landMeshes) { m.removeFromParent(); m.geometry.dispose(); }
    this.landMeshes = [];
    const nx = l.xs.length, ny = l.ys.length, pos = new Float32Array(nx * ny * 3), index = new Uint32Array((nx - 1) * (ny - 1) * 6);
    for (let j = 0, n = 0; j < ny; j++) for (let i = 0; i < nx; i++) { pos[n++] = l.xs[i] ?? 0; pos[n++] = l.high[j * nx + i] ?? 0; pos[n++] = l.ys[j] ?? 0; }
    for (let j = 0, n = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      index[n++] = a; index[n++] = c; index[n++] = b; index[n++] = b; index[n++] = c; index[n++] = d;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 3)); g.setAttribute('aN', new BufferAttribute(l.nrm, 3)); g.setIndex(new BufferAttribute(index, 1));
    const add = (to: Scene, geo: BufferGeometry, mat: Material): Mesh => { const it = new Mesh(geo, mat); it.frustumCulled = false; it.matrixAutoUpdate = false; to.add(it); this.landMeshes.push(it); return it; };
    add(this.floor, g, this.m.ground);
    if (l.wet) {
      // only where the bed is low enough ever to be under water
      const wet: number[] = [];
      for (let n = 0; n < index.length; n += 3) { const a = index[n] ?? 0, b = index[n + 1] ?? 0, c = index[n + 2] ?? 0; if (Math.min(l.high[a] ?? 0, l.high[b] ?? 0, l.high[c] ?? 0) < 14) wet.push(a, b, c); }
      const w = new BufferGeometry(); w.setAttribute('position', new BufferAttribute(pos, 3)); w.setIndex(new BufferAttribute(new Uint32Array(wet), 1));
      add(this.late, w, this.m.water);
    }
    for (const p of l.patches) {
      const t = new InstancedBufferGeometry(); t.setAttribute('position', must(this.tuft.getAttribute('position'), 'a tuft\'s corners'));
      const at = new Float32Array(p.count * 4), own = new Float32Array(p.count);
      for (let i = 0; i < p.count; i++) { const o = (p.from + i) * 5; for (let k = 0; k < 4; k++) at[i * 4 + k] = l.tufts[o + k] ?? 0; own[i] = l.tufts[o + 4] ?? 0; }
      t.setAttribute('iAt', new InstancedBufferAttribute(at, 4)); t.setAttribute('iOwn', new InstancedBufferAttribute(own, 1)); t.instanceCount = p.count;
      t.boundingSphere = new Sphere(new Vector3(p.x, this.up(p.x, p.y), p.y), p.r + 20);
      add(this.floor, t, this.m.grass).frustumCulled = true;
    }
    const pic = (data: Uint8Array<ArrayBuffer>): DataTexture => { const t = new DataTexture(data, l.gw, l.gh); t.minFilter = t.magFilter = LinearFilter; t.needsUpdate = true; return t; };
    this.u.uKindsA.value = pic(l.kindsA); this.u.uKindsB.value = pic(l.kindsB); this.u.uGrid.value.set(l.gw, l.gh, l.margin); this.u.uRock.value = rocky ? 1 : 0;
    this.scenery = null; // it stood on the land before
  }

  // ------------------------------------------------------------------ the calls it shares with the diorama
  picture(name: string, src: TexImageSource, w: number, h: number, rows = h, from = 0, cols = w, left = 0): void {
    if (name === 'ground') return; // it is painted for the flat map: the ground here is its own
    const u = this.u, slot = name === 'atlas0' ? u.uAtlas0 : name === 'atlas1' ? u.uAtlas1 : name === 'over' ? u.uOver : null;
    if (!slot) return;
    let p = this.pics.get(name);
    if (p && p.w === w && p.h === h && p.t.image === src && (rows < h || cols < w)) {
      if (rows <= 0 || cols <= 0) return;
      this.sentBytes += rows * cols * 4; p.from.image = src;
      this.region.min.set(left, from); this.region.max.set(left + cols, from + rows);
      this.r.copyTextureToTexture(p.from, p.t, this.region, this.corner.set(left, from));
      return;
    }
    if (!p || p.w !== w || p.h !== h) {
      p?.t.dispose();
      const make = (): Texture => { const t = new Texture(src); t.flipY = false; t.premultiplyAlpha = true; t.generateMipmaps = false; t.minFilter = t.magFilter = LinearFilter; return t; };
      this.pics.set(name, p = { t: make(), from: make(), w, h });
      slot.value = p.t;
      if (name === 'atlas0') u.uSize0.value.set(w, h); if (name === 'atlas1') u.uSize1.value.set(w, h);
    }
    p.t.image = src; p.t.needsUpdate = true; this.sentBytes += w * h * 4;
  }
  grid(): void { /* where water is comes with the land */ }

  begin(cam: Cam): void {
    this.cam = cam;
    for (const l of [this.faces, this.cards, this.shades, this.glows]) l.length = 0;
    this.lamps.length = 0; this.actorN = 0; this.toon.begin();
    const v = this.view, c = this.camera, up = this.up(v.x, v.y), cp = Math.cos(v.pitch), sp = Math.sin(v.pitch);
    c.near = Math.max(6, v.dist * 0.3); c.fov = v.fov; c.aspect = cam.viewW / cam.viewH; c.updateProjectionMatrix();
    const x = v.x + Math.sin(v.yaw) * cp * v.dist, z = v.y + Math.cos(v.yaw) * cp * v.dist;
    // never under a hill
    c.position.set(x, Math.max(up + v.h + sp * v.dist, this.up(x, z) + 14), z);
    c.lookAt(v.x, up + v.h, v.y); c.updateMatrixWorld();
  }

  project(x: number, y: number, h = 0): { x: number; y: number } {
    const p = this.v.set(x, this.up(x, y) + h, y).applyMatrix4(this.camera.matrixWorldInverse);
    // behind the camera is nowhere on the screen
    if (p.z > -4) return { x: -9999, y: -9999 };
    p.applyMatrix4(this.camera.projectionMatrix);
    return { x: (p.x * 0.5 + 0.5) * this.cam.viewW, y: (0.5 - p.y * 0.5) * this.cam.viewH };
  }
  /** The scene asks where the screen's corners lie to know how much ground to paint: here, a square round the mage whichever way he is looked at. */
  ground(sx: number, sy: number): { x: number; y: number } | null {
    return { x: this.view.x + (sx > this.cam.viewW / 2 ? SHEET_REACH : -SHEET_REACH), y: this.view.y + (sy > this.cam.viewH / 2 ? SHEET_REACH : -SHEET_REACH) };
  }

  record(owner: unknown, draw: () => void): void {
    const lists = [this.stillFaces, this.stillCards, this.stillShades];
    for (const l of lists) { l.length = 0; l.dirty = true; }
    for (const p of [...this.plants.values(), ...this.woods.values()]) { p.rows.length = 0; for (const m of p.meshes) { m.removeFromParent(); m.geometry.dispose(); } p.meshes.length = 0; }
    this.toFaces = this.stillFaces; this.toCards = this.stillCards; this.toShades = this.stillShades; this.recording = true;
    try { draw(); } finally { this.toFaces = this.faces; this.toCards = this.cards; this.toShades = this.shades; this.recording = false; }
    for (const p of [...this.plants.values(), ...this.woods.values()]) this.raise(p);
    this.scenery = owner;
  }

  /** The standing figures of one kind, as one draw for the picture and one for the shadows. */
  private raise(p: Plants): void {
    const n = p.rows.length / 8;
    if (!n) return;
    const at = new Float32Array(n * 4), turn = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { at[i * 4 + k] = p.rows[i * 8 + k] ?? 0; turn[i * 4 + k] = p.rows[i * 8 + 4 + k] ?? 0; }
    const iAt = new InstancedBufferAttribute(at, 4), iTurn = new InstancedBufferAttribute(turn, 4);
    const put = (scene: Scene, mat: RawShaderMaterial, from: BufferGeometry): void => {
      const g = new InstancedBufferGeometry();
      for (const [name, a] of Object.entries(from.attributes)) g.setAttribute(name, a);
      g.setIndex(from.getIndex()); g.setAttribute('iAt', iAt); g.setAttribute('iTurn', iTurn); g.instanceCount = n;
      const it = new Mesh(g, mat); it.frustumCulled = p.far; it.matrixAutoUpdate = false; scene.add(it); p.meshes.push(it);
      if (p.far) { g.boundingSphere = new Sphere().setFromPoints(Array.from({ length: n }, (_, i) => new Vector3(at[i * 4], (at[i * 4 + 1] ?? 0) + 45, at[i * 4 + 2]))); g.boundingSphere.radius += 90; }
    };
    put(this.solid, this.m.plant, p.far ? lighter(p.figure, FAR_CELL) : figureGeometry(p.figure));
    if (!p.far) put(this.casts, this.m.plantDepth, lighter(p.figure, SHADE_CELL));
  }

  /** A figure with one still pose standing at (x, y), turned by `yaw` radians, with `sway` in the wind (0 to 1). In the still scenery many of a kind go in one draw. */
  plant(f: Figure, x: number, y: number, id: number, o: { yaw?: number; size?: number; sway?: number; lift?: number; alight?: boolean; far?: boolean } = {}): void {
    const yaw = o.yaw ?? 0, size = o.size ?? 1;
    if (this.recording) {
      // the far ones by the square they stand in, so that those out of view can be left out
      const at = `${f.name} ${Math.floor(x / WOOD)} ${Math.floor(y / WOOD)}`;
      let p = o.far ? this.woods.get(at) : this.plants.get(f);
      if (!p) { p = { figure: f, far: !!o.far, rows: [], meshes: [] }; if (o.far) this.woods.set(at, p); else this.plants.set(f, p); }
      p.rows.push(x, this.up(x, y) + (o.lift ?? 0), y, size, Math.cos(yaw), Math.sin(yaw), o.sway ?? 0, 2 + id % 29 + (o.alight ? 64 : 0));
      return;
    }
    const c = Math.cos(yaw), s = Math.sin(yaw), b = this.oneBone;
    b.set([c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0]);
    this.figure(f, x, y, b, id, { lift: o.lift, scale: size, casts: true });
  }
  private readonly oneBone = new Float32Array(12);

  figure(f: Figure, x: number, y: number, bones: Float32Array, id: number, o: FigureOpts = {}): void {
    const s = this.actors[this.actorN] ??= this.actor(), show = s.show, t = o.tint;
    this.actorN++;
    // a prop with one bone may have parts on others: they all ride the first
    const n = Math.min(bones.length, BONES * 12); show.bones.set(bones.subarray(0, n)); if (n === 12) for (let b = 1; b < BONES; b++) show.bones.set(bones, b * 12);
    if (!o.upright) for (let i = 0; i < BONES * 12; i += 12) for (let k = 4; k < 8; k++) {
      const up = show.bones[i + k] ?? 0, south = show.bones[i + k + 4] ?? 0;
      show.bones[i + k] = up * LEAN_COS + south * LEAN_SIN; show.bones[i + k + 4] = south * LEAN_COS - up * LEAN_SIN;
    }
    show.at.set(x, this.up(x, y) + (o.lift ?? 0), y, o.scale ?? 1);
    if (t) show.tint.set(t[0], t[1], t[2], t[3]); else show.tint.set(0, 0, 0, 0);
    show.id = 2 + id % 29; show.fade = o.fade ?? 0; show.glow = o.glow ?? 1;
    s.lit.geometry = s.cast.geometry = figureGeometry(f);
    s.lit.visible = true; s.cast.visible = o.casts ?? true;
  }
  private actor(): { show: Show; lit: Mesh; cast: Mesh } {
    const show: Show = { bones: new Float32Array(BONES * 12), at: new Vector4(), tint: new Vector4(), id: 0, fade: 0, glow: 1 }, u = this.one;
    const make = (scene: Scene, mat: RawShaderMaterial): Mesh => {
      const m = new Mesh(new BufferGeometry(), mat); m.frustumCulled = false; m.matrixAutoUpdate = false; scene.add(m);
      m.onBeforeRender = () => { u.uBones.value = show.bones; u.uAt.value = show.at; u.uTint.value = show.tint; u.uId.value = show.id; u.uFade.value = show.fade; u.uGlow.value = show.glow; mat.uniformsNeedUpdate = true; };
      return m;
    };
    return { show, lit: make(this.solid, this.m.actor), cast: make(this.casts, this.m.actorDepth) };
  }

  card(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, o: { sway?: number; glow?: number; lift?: number } = {}): void {
    this.stand(this.toCards, atlas, u, v, w, h, x, y, footY, o.sway ?? 0, o.glow ?? 0, o.lift ?? 0);
  }
  shade(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, o: { sway?: number; lift?: number } = {}): void {
    if (footY - y > 4) this.stand(this.toShades, atlas, u, v, w, h, x, y, footY, o.sway ?? 0, 0, o.lift ?? 0);
  }
  /** A picture standing up at the middle of its foot line, or lying on the ground when it is all below that line. */
  private stand(to: Rows, atlas: number, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, sway: number, glow: number, lift: number): void {
    const up = footY - y;
    if (up <= 0) {
      const at = (cx: number, cy: number): [number, number, number] => [cx, this.up(cx, cy) + lift + 0.8, cy], p = [at(x, y), at(x + w, y), at(x, y + h), at(x + w, y + h)] as const;
      if (to !== this.shades && to !== this.stillShades) for (const i of CORNERS) this.toFaces.put(...p[i], u + (i % 2 ? w : 0), v + (i > 1 ? h : 0), atlas + 2 * 2, 0, glow, 0);
      return;
    }
    const mx = x + w / 2, base = this.up(mx, footY) + lift, foot = Math.min(0, up - h) * 0.5;
    for (const i of CORNERS) to.put(mx, base, footY, i % 2 ? w / 2 : -w / 2, foot + (i > 1 ? 0 : h), u + (i % 2 ? w : 0), v + (i > 1 ? h : 0), atlas, i > 1 ? 0 : sway, glow, 0);
  }

  panel(atlas: 0 | 1, p: Four<Corner>, uv: Four<AtlasPoint>, o: { glow?: number; shadow?: boolean; sway?: Four<number>; fade?: number; id?: number } = {}): void {
    const s = o.sway ?? STILL, x = (p[0][0] + p[1][0] + p[2][0] + p[3][0]) / 4, y = (p[0][1] + p[1][1] + p[2][1] + p[3][1]) / 4, base = this.up(x, y);
    for (const i of CORNERS) this.toFaces.put(p[i][0], base + p[i][2], p[i][1], uv[i][0], uv[i][1], atlas + 2 * (2 + (o.id ?? 0) % 29), s[i], o.glow ?? 0, o.fade ?? 0);
  }
  face(p: Four<Corner>, uv: Four<AtlasPoint>, ox: number, oy: number, lift: number, du: number, dv: number, _glow: number, sway: Four<number> | undefined, fade: number, id: number, _shadow: boolean): void {
    const s = sway ?? STILL, base = this.up(ox, oy) + lift;
    for (const i of CORNERS) this.toFaces.put(ox + p[i][0], base + p[i][2], oy - p[i][1], du + uv[i][0], dv + uv[i][1], 2 * (2 + id % 29), s[i], 0, fade);
  }
  // the sun's own shadow map darkens the ground under things: they need no painted dark
  contact(): void { /* nothing */ }
  blob(): void { /* nothing */ }
  light(l: DioramaLight): void { this.lamps.push(l); }
  glow(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    const at = this.up(x, y) + h;
    for (const i of CORNERS) this.glows.put(x, at, y, i % 2 ? 1 : -1, i > 1 ? 1 : -1, size, r * 0.55, g * 0.55, b * 0.55);
  }

  get canvas(): HTMLCanvasElement { return this.r.domElement; }
  get info(): { calls: number; triangles: number; textures: number; geometries: number; sent: number } {
    const i = this.r.info;
    return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, sent: this.sentBytes };
  }

  // ------------------------------------------------------------------ the frame
  private resize(w: number, h: number): NonNullable<Full3d['targets']> {
    if (this.targets && w === this.tw && h === this.th) return this.targets;
    this.tw = w; this.th = h; this.r.setSize(w, h, false);
    const old = this.targets;
    if (old) for (const t of [old.scene, old.inked, ...old.quarter]) t.dispose();
    const make = (tw: number, th: number, depth = false): WebGLRenderTarget => new WebGLRenderTarget(Math.max(1, tw), Math.max(1, th), {
      type: UnsignedByteType, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false, minFilter: depth ? NearestFilter : LinearFilter, magFilter: depth ? NearestFilter : LinearFilter,
      ...(depth ? { depthTexture: new DepthTexture(Math.max(1, tw), Math.max(1, th), UnsignedIntType) } : {}),
    });
    return this.targets = { scene: make(w, h, true), inked: make(w, h), quarter: [make(w >> 2, h >> 2), make(w >> 2, h >> 2)] };
  }
  private pass(to: WebGLRenderTarget | null, which: 'ink' | 'bright' | 'blur' | 'final', from: Texture): void {
    this.mu.uTex.value = from; this.post.material = this.m[which];
    this.r.setRenderTarget(to); this.r.render(this.post, this.camera);
  }

  /** Point the sun's camera at what is near the mage, moving only by whole dots of its map, so shadows do not crawl. */
  private aimSun(): void {
    const s = this.sunCam, v = this.view, d = this.v.fromArray(this.air.sun).normalize(), R = SHADE_REACH;
    // look a little ahead of him, the way the camera faces
    const cx = v.x - Math.sin(v.yaw) * R * 0.35, cz = v.y - Math.cos(v.yaw) * R * 0.35;
    s.left = s.bottom = -R; s.right = s.top = R; s.near = 1; s.far = 2400;
    s.up.set(0, 0, -1); s.position.copy(d).multiplyScalar(1200); s.lookAt(0, 0, 0); s.updateMatrixWorld();
    const at = this.w.set(cx, this.up(cx, cz), cz).applyMatrix4(s.matrixWorldInverse), dot = 2 * R / SHADE;
    const x = Math.round(at.x / dot) * dot, y = Math.round(at.y / dot) * dot;
    s.left = x - R; s.right = x + R; s.bottom = y - R; s.top = y + R; s.near = -at.z - 1100; s.far = -at.z + 1100;
    s.updateProjectionMatrix();
    this.u.uShadowMat.value.multiplyMatrices(s.projectionMatrix, s.matrixWorldInverse);
    this.u.uShadowAt.value.set(1 / SHADE, R, 0, 0);
  }

  end(_look: DioramaLook, overRect: { x: number; y: number; w: number; h: number }, time: number, _lift: number, focus: { x: number; y: number }): void {
    const r = this.r, u = this.u, a = this.air, c = this.camera, v = this.view, canvas = r.domElement, T = this.resize(canvas.width, canvas.height);
    r.info.reset();
    u.uTime.value = time; u.uEye.value.copy(c.position); u.uViewProj.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse); u.uUnproject.value.copy(u.uViewProj.value).invert();
    u.uSun.value.fromArray(a.sun).normalize(); u.uLit.value.fromArray(a.lit); u.uShade.value.fromArray(a.shade); u.uZenith.value.fromArray(a.zenith); u.uHorizon.value.fromArray(a.horizon); u.uCloud.value.fromArray(a.cloud);
    const back = Math.max(0, v.dist - NEAR_BY); u.uBack.value = back;
    u.uHaze.value.set(a.haze[0] + v.dist, a.haze[1] + v.dist); u.uNight.value = a.night; u.uSea.value = a.sea; u.uOpen.value = a.open ? 1 : 0; u.uPlain.value = 0;
    const rm = this.room; u.uRoom.value.set(rm?.[0] ?? 0, rm?.[1] ?? 0, rm?.[2] ?? 0, rm?.[3] ?? 0);
    u.uOverRect.value.set(overRect.x, overRect.y, overRect.w, overRect.h);
    const e = c.matrixWorld.elements; u.uUp.value.set(e[4] ?? 0, e[5] ?? 1, e[6] ?? 0); u.uWalker.value.set(focus.x, 0, focus.y);
    // the lamps that count most here, nearest first
    const near = this.lamps.filter(l => Math.hypot(l.x - v.x, l.y - v.y) < l.radius + 900).sort((p, q) => Math.hypot(p.x - v.x, p.y - v.y) - p.radius - (Math.hypot(q.x - v.x, q.y - v.y) - q.radius)).slice(0, LAMPS);
    near.forEach((l, i) => { u.uLampAt.value[i]?.set(l.x, this.up(l.x, l.y) + l.h, l.y, 1 / l.radius); u.uLampCol.value[i]?.set(l.r, l.g, l.b); });
    u.uLampN.value = near.length;
    // the window over him, in real pixels
    const at = this.project(focus.x, focus.y, 22), k = T.scene.height / this.cam.viewH, depth = -this.v.set(focus.x, this.up(focus.x, focus.y) + 22, focus.y).applyMatrix4(c.matrixWorldInverse).z;
    const D = this.cam.viewH / 2 / Math.tan(c.fov * Math.PI / 360);
    u.uWindow.value.set(at.x * k, T.scene.height - at.y * k, this.window * 58 * D / Math.max(60, depth) * k, depth - 16);

    for (let i = 0; i < this.actors.length; i++) if (i >= this.actorN) { const s = this.actors[i]; if (s) s.lit.visible = s.cast.visible = false; }
    for (const l of [this.faces, this.stillFaces, this.cards, this.stillCards, this.shades, this.stillShades, this.glows]) this.sentBytes += l.sync();

    // 1. the shadows
    u.uShadowOn.value = a.shadows ? 1 : 0;
    if (a.shadows) {
      this.aimSun();
      u.uRight.value.set(a.sun[2], 0, -a.sun[0]).normalize();
      r.setRenderTarget(this.shadow); r.clear(true, true, false); r.render(this.casts, this.sunCam);
    }
    // 2. the picture: solid things, the sky behind them, then what is seen through
    u.uRight.value.set(e[0] ?? 1, e[1] ?? 0, e[2] ?? 0);
    r.setRenderTarget(T.scene); r.setClearColor(this.col.setRGB(...a.horizon), 0); r.clear(true, true, false);
    for (const m of this.landMeshes) if (m.material === this.m.grass) { const b = m.geometry.boundingSphere; m.visible = !!b && b.center.distanceTo(c.position) < GRASS_REACH + back + b.radius; }
    // the ground after what stands on it: what is hidden costs nothing
    r.render(this.solid, c); r.render(this.floor, c);
    this.post.material = this.m.sky; r.render(this.post, c);
    r.render(this.late, c);
    this.toon.draw(r, c, T.scene.width, T.scene.height, k, D, a.lit);
    r.render(this.glowing, c);
    // 3. the ink, the bloom, and the screen
    const mu = this.mu, [q0, q1] = T.quarter;
    mu.uDepth.value = T.scene.depthTexture; mu.uNearFar.value.set(c.near, c.far); mu.uPx.value.set(1 / T.scene.width, 1 / T.scene.height);
    // a line reaches this many real pixels to each side: up close at most, at a map pixel's size further off, and never under this share of it
    const most = 1.0 * k; mu.uWide.value.set(most, 0.72 * D, 0.34);
    this.pass(T.inked, 'ink', T.scene.texture);
    mu.uBloomK.value = 0.18 + a.night * 0.5; mu.uVignette.value = 0.16 + a.night * 0.16;
    this.pass(q0, 'bright', T.inked.texture);
    for (const step of [1, 2.2]) { mu.uDir.value.set(step / q0.width, 0); this.pass(q1, 'blur', q0.texture); mu.uDir.value.set(0, step / q0.height); this.pass(q0, 'blur', q1.texture); }
    mu.uBloom.value = q0.texture;
    this.pass(null, 'final', T.inked.texture);
  }
}
