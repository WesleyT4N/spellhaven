// The diorama: the stage that shows a flat pixel-art map as a small lit 3D scene (the "HD-2D" look), drawn with
// Three.js. The ground is a plane seen from a camera that looks down at an angle, everything standing on it is an
// upright card or a model's faces, and the picture then goes through light, shadow, ink, depth of field and bloom.
// It knows nothing of the game: a scene hands it pictures (canvases), cards, faces, lights and glows each frame
// (src/scenes/hdView.ts does that).
//
// The ground may have hills (stageRise.ts): everything is still handed over by its place on the map and its height above the
// ground there, and the stage lifts it by how high that ground stands. A hill shows straight above where flat ground would be.
//
// Places are given in MAP pixels: (x, y) on the ground as the flat game has them, and h pixels above the ground.
// The stage is stretched so that at the middle of the screen one map pixel along the ground and one pixel of
// height both cover one game pixel, exactly as in the flat game; away from the middle, perspective takes over.
//
// Three.js owns the graphics card here: the renderer, the camera, the render targets, textures, buffers and every
// draw call, and the light. The sky, the sun or moon, and every lamp, fire and window are Three.js lights in a scene
// of their own (`world`); Three.js hands the stage's shaders their colours and places.
// Shadows are the stage's own (VERT_CAST), not Three.js's shadow maps, which crash some phones. The look itself is the stage's own shaders (below), run as Three.js shader materials.
import {
  AmbientLight, Box2, Camera, Color, ColorManagement, DataTexture, DepthTexture, DirectionalLight, HalfFloatType, LinearFilter, LinearSRGBColorSpace, Matrix4, Mesh, NearestFilter,
  Plane, PerspectiveCamera, PlaneGeometry, PointLight, Ray, RedFormat, RepeatWrapping, Scene, ShaderMaterial, Texture, UnsignedByteType, UnsignedIntType, Vector2, Vector3, WebGLRenderer,
  WebGLRenderTarget, type TextureDataType,
} from 'three';
import { must } from '../must';
import { isRecord } from '../guards';
import { StageGround } from './stageGround';
import { COS, FOV, GlowList, QuadList, SIN, STRETCH, UNSTRETCH, type AtlasPoint, type Corner, type Drawn, type Four } from './stageLists';
import { noisePicture, own, pixels, shared, stageMaterials, type StageMaterials } from './stageMaterials';
import { StageRise, type Hole, type Rise } from './stageRise';
import { CARD, LAMPS } from './stageShaders';
import { ToonFx } from './toonFx';

export { PITCH, eachCorner, type Four } from './stageLists';

/** How much more of the hills than the screen shows is drawn on every side, for what reads the ground beside it: soft shadows, and the sheet that floats over it (map pixels). */
const EDGE = 24;
const GROUND = new Plane(new Vector3(0, 1, 0), 0), STILL = [0, 0, 0, 0] as const;

/**
 * A light at a point of the map, reaching `radius` pixels. With `shadow` it may throw shadows (the nearest such light
 * does): it names the thing that holds the light (a lamp post, a hearth), whatever stands within `r` pixels of its
 * foot (x, y) on the map, which throws no shadow in its own light.
 */
export interface DioramaLight { x: number; y: number; h: number; radius: number; r: number; g: number; b: number; shadow?: { x: number; y: number; r: number } }
/** How the stage is lit and finished this frame. Colours are 0 to 1. */
export interface DioramaLook {
  /** The light everything gets in the open (the sky's and the sun's or moon's together). */
  ambient: [number, number, number];
  /** The haze the far ground fades into, and the colour of nothing. */
  fog: [number, number, number];
  /** What the light in the sun's shadow is multiplied by, and how strong the shadows are (0 to 1): the sky gets what is left in the shadow, the sun the rest. */
  shadowTint: [number, number, number]; shadowAlpha: number;
  /** How far a shadow leans east and reaches toward the viewer, in pixels for each pixel of height: which way the sun shines. */
  lean: number; reach: number;
  /** Light shafts: colour and strength. */
  shaft: [number, number, number, number];
  bloom: number;
  /** Depth of field: how far from the focus stays sharp, and over how much more it goes fully soft (map pixels of depth). */
  dofRange: number; dofFall: number;
  vignette: number;
  /** How much of the sun the drifting clouds take, the haze's colour and strength, the sky as water shows it, how hard it rains (0 to 1), how hard the wind blows (0 on an ordinary day, 1 a storm from the west, -1 one from the east), and the grade (cool shadows, warm lights, contrast). */
  cloud: number; mist: [number, number, number, number]; sky: [number, number, number]; rain: number; wind: number; grade: [number, number, number];
  /** Off the map there is nothing (a room), not more ground. */
  void: boolean;
}

/**
 * How a shot of a cutscene looks at the stage, where it differs from play: how steeply it looks down and how far it has
 * swung round the middle of the view (degrees; above 0 the camera stands to the east of it, looking west). gridW by gridH
 * is the ink's pixel grid, which stays as it is while a shot closes in, so its picture is not made anew every frame.
 */
export interface Lens { pitch: number; turn: number; gridW: number; gridH: number }
export interface Cam { x: number; y: number; viewW: number; viewH: number; lens?: Lens }

interface Targets {
  scene: WebGLRenderTarget; ink: WebGLRenderTarget;
  half: [WebGLRenderTarget, WebGLRenderTarget]; quarter: [WebGLRenderTarget, WebGLRenderTarget]; shadow: [WebGLRenderTarget, WebGLRenderTarget];
  mirror: WebGLRenderTarget;
}

export class Diorama {
  private readonly r: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 2);
  /** The camera for passes that fill the screen: their shader ignores it. */
  private readonly flat = new Camera();
  /** The camera the picture of the ground's shadows is made with: the same, but seeing further down (see `shadeAt` in stageShaders.ts). */
  private readonly below = new Camera(); private readonly squeeze = new Matrix4();
  /** Uniforms every stage material shares, so they are set once a frame. */
  private readonly u = shared();
  /** Uniforms of single materials. */
  private readonly mu = own();
  private readonly m: StageMaterials;
  /**
   * The lit scene: the lights and the lit meshes, each hidden but while it is drawn (`draw`), so a draw of the scene draws that one mesh in Three.js's light.
   */
  private readonly world = new Scene();
  private readonly sky = new AmbientLight(0xffffff, 1);
  private readonly sun = new DirectionalLight(0xffffff, 1);
  /** The lamps: always LAMPS of them, so the shaders never change; those not lit this frame are dark. The first may throw shadows. */
  private readonly lamps: PointLight[] = [];
  private readonly post: Mesh;
  /** The hills of the area shown, if it has any. */
  private readonly rise: StageRise;
  /** The ground's relief, its grass and its water. */
  private readonly land: StageGround;
  private tex: Record<string, Texture> = {};
  private src: Record<string, Texture> = {};
  private texSize: Record<string, [number, number]> = {};
  private targets: Targets | null = null;
  /** The ink's lines, one pixel for each game pixel of the view (FRAG_INK). */
  private lines: WebGLRenderTarget | null = null;
  private hdr: boolean;
  private w = 0; private h = 0;
  // this frame
  private cards: QuadList; private panels: QuadList; private shadows: QuadList; private casters: QuadList; private glows: GlowList; private groundB: QuadList; private frontB: QuadList;
  // the still scenery (see `record`): filled once and drawn every frame until it changes
  private stillCards: QuadList; private stillPanels: QuadList; private stillShadows: QuadList; private stillCasters: QuadList;
  // where cards, model faces and shadows go now: this frame's lists, or the still scenery's while it is recorded
  private toCards: QuadList; private toPanels: QuadList; private toShadows: QuadList; private toCasters: QuadList;
  /** Who recorded the still scenery now held, and what it was of: the scene that drew it compares this to know whether it is still right. */
  scenery: unknown = null;
  /** Who drew the last frame. The pictures the stage holds are theirs, so whoever draws next and is not the same one hands over all of their own. */
  drawnBy: unknown = null;
  /** Bytes of pictures sent to the graphics card since the stage was made (`info.sent`): the frame timer and `npm run perf` show it a frame. */
  private sentBytes = 0;
  private lights: DioramaLight[] = [];
  /** The spell effects as toon particles (toonFx.ts): a scene fills it each frame, and it is drawn after the cards. */
  readonly toon = new ToonFx(STRETCH, (x, y) => this.rise.at(x, y), (x, y) => this.aside(x, y));
  /** How far the camera stands from the middle of the view, in scene units: the particles size themselves by it. */
  private camD = 100;
  private cam: Cam = { x: 0, y: 0, viewW: 640, viewH: 384 };
  // kept for reuse, so a frame makes nothing new
  private v = new Vector3(); private col = new Color(); private ray = new Ray(); private region = new Box2(); private at = new Vector2();

  static make(canvas: HTMLCanvasElement): Diorama | null {
    try { return new Diorama(canvas); } catch (e) { console.warn('diorama: no WebGL stage', e); return null; }
  }

  private constructor(canvas: HTMLCanvasElement) {
    // colours go through exactly as the shaders give them
    ColorManagement.enabled = false;
    const r = this.r = new WebGLRenderer({ canvas, alpha: false, antialias: false, depth: false, stencil: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
    r.outputColorSpace = LinearSRGBColorSpace;
    r.autoClear = false; r.sortObjects = false;
    r.info.autoReset = false; // counted over the whole frame: `end` resets it
    this.hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    const m = this.m = stageMaterials(this.u, this.mu);
    this.u.uNoise.value = noisePicture();
    this.cards = new QuadList(1 << 15, [m.card, m.mirror]);
    // a model's faces are drawn twice: in colour, and into the ink's own picture
    this.panels = new QuadList(1 << 17, [m.card, m.id, m.mirror]);
    this.shadows = new QuadList(1 << 12, [m.shadow]);
    this.casters = new QuadList(1 << 16, [m.cast, m.lampCast]);
    this.groundB = new QuadList(1 << 8, [m.ground, m.idGround]);
    this.frontB = new QuadList(1 << 6, [m.front]);
    this.rise = new StageRise([m.ground, m.idGround, m.front, m.hillShade]);
    this.glows = new GlowList(1 << 12, [m.glow, m.glowMirror]);
    this.stillCards = new QuadList(1 << 14, [m.card, m.mirror], true);
    this.stillPanels = new QuadList(1 << 18, [m.card, m.id, m.mirror], true);
    this.stillShadows = new QuadList(1 << 12, [m.shadow], true);
    this.stillCasters = new QuadList(1 << 18, [m.cast, m.lampCast], true);
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    this.post = new Mesh(new PlaneGeometry(2, 2), m.copy);
    this.post.frustumCulled = false; this.post.matrixAutoUpdate = false;
    this.land = new StageGround(this.u, m, this.post, this.flat);

    // Three.js works out where the camera and everything in a scene are again for each `render`, and a frame has two dozen. Here
    // the camera is placed once a frame (`begin`), and in the lit scene only the lights move, which `aimSun` and `lamp` place
    this.camera.matrixWorldAutoUpdate = this.flat.matrixWorldAutoUpdate = this.below.matrixWorldAutoUpdate = this.below.matrixAutoUpdate = false;
    const w = this.world;
    w.matrixAutoUpdate = w.matrixWorldAutoUpdate = false;
    w.add(this.sky, this.sun, this.sun.target);
    this.sun.matrixAutoUpdate = false;
    for (let i = 0; i < LAMPS; i++) { const l = new PointLight(0xffffff, 0, 0, 0); l.matrixAutoUpdate = false; this.lamps.push(l); w.add(l); }
    // in the order they are drawn: the still scenery before this frame's
    for (const b of [this.groundB, this.rise, this.stillPanels, this.panels, this.stillCards, this.cards]) for (const mesh of b.meshes) {
      if (mesh.material instanceof ShaderMaterial && mesh.material.lights) { mesh.visible = false; w.add(mesh); }
    }
    w.updateMatrixWorld();
    // a shader that does not build means no stage (main.ts says so)
    let bad = '';
    r.debug.onShaderError = (gl, program, vs, fs) => { bad = `${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''} ${gl.getProgramInfoLog(program) ?? ''}`.trim() || 'link failed'; };
    for (const mat of Object.values(m)) {
      this.post.material = mat;
      // a lit material is built for the lights it will have
      if (mat.lights) w.add(this.post);
      r.compile(mat.lights ? w : this.post, this.camera);
      w.remove(this.post);
      // reading the program's uniforms makes Three.js link it now, so a broken shader shows here
      const props: unknown = r.properties.get(mat), program = isRecord(props) ? props.currentProgram : undefined;
      if (isRecord(program) && typeof program.getUniforms === 'function') Reflect.apply(program.getUniforms, program, []);
      if (bad) throw new Error(`shader: ${bad}`);
    }
    this.post.material = m.copy;
    // a phone may take the graphics away and give them back: Three.js sends everything again but what was drawn once
    canvas.addEventListener('webglcontextrestored', () => { this.land.lost(); });
  }

  /** A part of the map with no ground (a stairwell): what stands there may reach below it. */
  private hole: Hole | null = null;
  /** Another area's ground: its hills (none when it is flat) and the hole in it, if it has one. */
  lie(rise: Rise | null, hole: Hole | null): void { this.hole = hole; this.rise.lay(rise, hole); this.scenery = null; }
  /** How high the ground stands at a point of the map. */
  height(x: number, y: number): number { return this.rise.at(x, y); }
  /** How high the hills of the area reach. */
  get highest(): number { return this.rise.max; }
  /** How much nearer the middle of the screen a thing on raised ground is drawn than its height alone would have it (`STRAIGHT`), as a share of how far to the side it stands: for the particles, which are not drawn that way themselves. */
  private aside(x: number, y: number): number {
    const up = this.rise.at(x, y), c = this.cam;
    if (!up || c.lens?.turn) return x;
    const mid = c.x + c.viewW / 2, far = this.camD - COS * (y - c.y - c.viewH / 2) / SIN;
    return mid + (x - mid) * (1 - SIN * up / COS / far);
  }
  /** How many feet are down on the grass this frame. */
  private feetN = 0;

  // rain is a line in the shaders (`WET`), so a dry day does not pay for it: Three.js builds them again at the first rain, and keeps both
  private wet = false;
  private rains(on: boolean): void {
    if (on === this.wet) return;
    this.wet = on;
    for (const mat of [this.m.ground, this.m.card, this.m.final]) { mat.defines = on ? { WET: 1 } : {}; mat.needsUpdate = true; }
  }

  /** Another area's ground came on: its grass is planted before the next picture is drawn. */
  replant(): void { this.land.replant(); }

  /** Someone stands here: the grass within `r` pixels leans away. */
  feet(x: number, y: number, r: number): void {
    const f = this.u.uFeet.value[this.feetN];
    if (f) { f.set(x, y, r); this.feetN++; }
  }

  /** Hand over a picture (a canvas or image) under a name: 'ground', 'over', 'atlas0', 'atlas1'. Pixel art, so no mipmaps. With `rows`, only that many rows (starting at row `from`) are sent when the picture's size has not changed, and with `cols` only that many columns of them (starting at `left`). */
  picture(name: string, src: TexImageSource, w: number, h: number, rows = h, from = 0, cols = w, left = 0): void {
    let t = this.tex[name];
    const had = this.texSize[name];
    if (t && had && had[0] === w && had[1] === h) {
      if (t.image === src && (rows < h || cols < w)) {
        // only a rectangle changed: send that alone, from the canvas (`src[name]` stands for the canvas and is never drawn with itself)
        if (rows > 0 && cols > 0) {
          this.sentBytes += rows * cols * 4;
          const s = this.src[name] ??= new Texture();
          s.image = src;
          this.region.min.set(left, from); this.region.max.set(left + cols, from + rows); this.at.set(left, from);
          this.r.copyTextureToTexture(s, t, this.region, this.at);
        }
        return;
      }
    } else {
      // a texture keeps the size it was made with: a new size needs a new one
      t?.dispose();
      t = this.tex[name] = pixels(new Texture(src));
      this.texSize[name] = [w, h];
      this.slot(name).value = t;
      if (name === 'atlas0') this.u.uSize0.value.set(w, h);
      if (name === 'atlas1') this.u.uSize1.value.set(w, h);
      if (name === 'ground') this.u.uArea.value.set(w, h);
      if (name === 'bank') { this.u.uBankSize.value.set(w, h); t.wrapS = t.wrapT = RepeatWrapping; }
    }
    if (name === 'ground') this.land.picture(src);
    t.image = src;
    t.needsUpdate = true;
    this.sentBytes += w * h * 4;
  }

  /** A small grid of 0 to 255 values (which corners of the map are water), stretched smoothly over the area. */
  grid(name: string, w: number, h: number, data: Uint8Array): void {
    this.tex[name]?.dispose();
    const t = this.tex[name] = pixels(new DataTexture(data, w, h, RedFormat, UnsignedByteType), false);
    t.unpackAlignment = 1;
    t.needsUpdate = true;
    this.slot(name).value = t;
    if (name === 'water') this.land.water(w, h, data);
  }

  /** The shader texture a named picture is. */
  private slot(name: string): { value: Texture | null } {
    const u = this.u;
    switch (name) {
      case 'atlas0': return u.uAtlas0;
      case 'atlas1': return u.uAtlas1;
      case 'ground': return u.uGround;
      case 'over': return u.uOver;
      case 'water': return u.uWater;
      case 'tufts': return u.uTufts;
      case 'bank': return u.uBank;
      default: throw new Error(`the stage has no picture called ${name}`);
    }
  }

  /** Size the stage's own pictures for a canvas of w by h real pixels. */
  private resize(w: number, h: number): void {
    if (w === this.w && h === this.h && this.targets) return;
    this.w = w; this.h = h;
    this.r.setSize(w, h, false);
    const old = this.targets;
    if (old) for (const t of [old.scene, old.ink, ...old.half, ...old.quarter, ...old.shadow, old.mirror]) t.dispose();
    const colour: TextureDataType = this.hdr ? HalfFloatType : UnsignedByteType;
    const target = (tw: number, th: number, type: TextureDataType, depth = false, sharp = false): WebGLRenderTarget => new WebGLRenderTarget(Math.max(1, tw), Math.max(1, th), {
      type, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false,
      minFilter: sharp ? NearestFilter : LinearFilter, magFilter: sharp ? NearestFilter : LinearFilter,
      ...(depth ? { depthTexture: new DepthTexture(Math.max(1, tw), Math.max(1, th), UnsignedIntType) } : {}),
    });
    const hw = w >> 1, hh = h >> 1, qw = w >> 2, qh = h >> 2;
    this.targets = {
      scene: target(w, h, colour, true),
      // the ink's own picture, of the ground and the models only (see `end`): how far, and which model facing which way
      ink: target(w, h, UnsignedByteType, true, true),
      half: [target(hw, hh, colour), target(hw, hh, colour)],
      quarter: [target(qw, qh, colour), target(qw, qh, colour)],
      shadow: [target(hw, hh, UnsignedByteType), target(hw, hh, UnsignedByteType)],
      mirror: target(hw, hh, colour, true),
    };
  }

  /** Start a frame: where the flat game's camera is (its top-left corner and size in game pixels). */
  begin(cam: Cam): void {
    this.cam = cam;
    this.cards.length = this.panels.length = this.shadows.length = this.casters.length = this.glows.length = this.lights.length = 0;
    this.cards.filled = this.panels.filled = this.shadows.filled = this.casters.filled = this.glows.filled = true;
    for (let i = 0; i < this.feetN; i++) this.u.uFeet.value[i]?.set(0, 0, 0);
    this.feetN = 0;
    this.toon.begin();
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    const f = 1 / Math.tan(FOV * Math.PI / 360), D = cam.viewH / 2 * f, c = this.camera;
    this.camD = D;
    c.near = D * 0.3; c.far = D * 4.5; c.aspect = cam.viewW / cam.viewH;
    c.updateProjectionMatrix();
    c.matrixWorldAutoUpdate = true;
    // the camera stands D back from the middle of the view and looks down at it, PITCH degrees below level (or as a shot has it).
    // The stretch stays PITCH's own, so a lower camera shows things a little taller and the ground flatter, as it should
    const tx = cam.x + cam.viewW / 2, tz = (cam.y + cam.viewH / 2) / SIN, lens = cam.lens;
    if (lens) {
      const p = lens.pitch * Math.PI / 180, q = lens.turn * Math.PI / 180;
      c.position.set(tx + D * Math.cos(p) * Math.sin(q), D * Math.sin(p), tz + D * Math.cos(p) * Math.cos(q));
    } else c.position.set(tx, D * SIN, tz + D * COS);
    c.lookAt(tx, 0, tz);
    c.updateMatrixWorld();
    c.matrixWorldAutoUpdate = false;
  }

  /**
   * Where a point of the map lands on the screen, in game pixels (the middle of the screen is where the flat game puts
   * it). As the shaders draw it (`STRAIGHT`): straight above the point of the ground under it, `h` above that ground (or
   * above the ground at `by` on the map's y, for what stands there but is given further on).
   */
  project(x: number, y: number, h = 0, by = y): { x: number; y: number } {
    const sx = this.v.set(x, 0, y / SIN).project(this.camera).x;
    const sy = this.v.set(x, (h + this.rise.at(x, by)) / COS, y / SIN).project(this.camera).y;
    return { x: (sx * 0.5 + 0.5) * this.cam.viewW, y: (0.5 - sy * 0.5) * this.cam.viewH };
  }

  /** The point of flat ground under a point of the screen (game pixels), or null above the horizon. */
  ground(sx: number, sy: number): { x: number; y: number } | null {
    const c = this.camera, ray = this.ray;
    this.v.set(sx / this.cam.viewW * 2 - 1, 1 - sy / this.cam.viewH * 2, 0.5).unproject(c);
    ray.origin.copy(c.position); ray.direction.copy(this.v).sub(c.position).normalize();
    const hit = ray.intersectPlane(GROUND, this.v);
    return hit ? { x: hit.x, y: hit.z * SIN } : null;
  }

  /**
   * Record the still scenery: what `draw` puts on the stage (cards, model faces, their shadows) is kept on the
   * graphics card and drawn every frame from then on, until the next recording replaces it. Nothing else may be
   * drawn inside `draw` that changes from frame to frame: it would stand still. `owner` is noted in `scenery`.
   */
  record(owner: unknown, draw: () => void): void {
    const c = this.stillCards, p = this.stillPanels, s = this.stillShadows, k = this.stillCasters;
    c.length = p.length = s.length = k.length = 0;
    this.toCards = c; this.toPanels = p; this.toShadows = s; this.toCasters = k;
    try { draw(); } finally {
      this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    }
    c.dirty = p.dirty = s.dirty = k.dirty = true;
    this.scenery = owner;
  }

  /**
   * A card: the part of an atlas at (u, v), w by h pixels, standing where the flat game draws it with its top-left
   * corner at (x, y). `footY` is the line where it meets the ground: what is above it stands up, what is below
   * it lies on the ground. `atlas` is 0 or 1. It stands as high as the ground at `mid` on its line (its middle, unless given).
   */
  card(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, o: { sway?: number; glow?: number; lift?: number; mid?: number } = {}): void {
    const list = this.toCards;
    // on a whole pixel, as the camera is (playCamera.ts), or whoever walks up a slope would tremble
    list.base = Math.round(this.rise.at(o.mid ?? x + w / 2, footY));
    const up = Math.max(0, Math.min(h, footY - y)), sway = o.sway ?? 0, glow = o.glow ?? 0, lift = o.lift ?? 0;
    const L = lift, x1 = x + w, tex = atlas + 4 * CARD;
    if (up > 0) list.quad(x, footY, up + L, x1, footY, up + L, x, footY, L, x1, footY, L, u, v, u + w, v, u, v + up, u + w, v + up, tex, sway, sway, 0, 0, glow, 0);
    if (up < h) list.quad(x, y + up, 0.4 + L, x1, y + up, 0.4 + L, x, y + h, 0.4 + L, x1, y + h, 0.4 + L, u, v + up, u + w, v + up, u, v + h, u + w, v + h, tex, 0, 0, 0, 0, glow, 0);
  }

  /**
   * The shadow a card throws: the part of an atlas at (u, v) (its own picture, or one without its health bar)
   * standing just where the card stands, laid on the ground by the sun and the shadow lamp. It darkens the ground and the
   * cards that stand in it, never the card itself (a card looks a step toward the light from its own foot).
   */
  shade(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, o: { sway?: number; lift?: number } = {}): void {
    const up = Math.max(0, Math.min(h, footY - y)), sway = o.sway ?? 0, L = o.lift ?? 0;
    if (up <= 0) return;
    this.toCasters.quad(x, footY, up + L, x + w, footY, up + L, x, footY, L, x + w, footY, L, u, v, u + w, v, u, v + up, u + w, v + up, atlas + 4 * CARD, sway, sway, 0, 0, 0, 0);
  }

  /**
   * One face of a model, without making anything: its corners `p` (each [x, y back, h]) set down at (ox, oy) and
   * raised by `lift`, wearing its `uv` moved by (du, dv). `glow` is as for a card; below 0 darkens it (a wall turned
   * from the light), above 1 lights it like a window. `sway` moves each corner in the wind, and `fade` (0 to 1)
   * dissolves it. `id` (1 to 255) says which model it is part of: the ink outlines each model against its neighbours.
   * With `shadow` it throws one. `ahead` brings it that much nearer the viewer, off a face it would lie in. It is
   * lifted by the ground at (ox, oy).
   */
  face(p: Four<Corner>, uv: Four<AtlasPoint>, ox: number, oy: number, lift: number, du: number, dv: number, glow: number, sway: Four<number> | undefined, fade: number, id: number, shadow: boolean, ahead = 0): void {
    const a = p[0], b = p[1], c = p[2], d = p[3], t = uv[0], u = uv[1], v = uv[2], w = uv[3], s = sway ?? STILL;
    const ax = ox + a[0], ay = oy - a[1] + ahead, ah = a[2] + lift, bx = ox + b[0], by = oy - b[1] + ahead, bh = b[2] + lift, cx = ox + c[0], cy = oy - c[1] + ahead, ch = c[2] + lift, dx = ox + d[0], dy = oy - d[1] + ahead, dh = d[2] + lift;
    const u0 = du + t[0], v0 = dv + t[1], u1 = du + u[0], v1 = dv + u[1], u2 = du + v[0], v2 = dv + v[1], u3 = du + w[0], v3 = dv + w[1];
    this.toPanels.base = this.rise.at(ox, oy);
    this.toPanels.quad(ax, ay, ah, bx, by, bh, cx, cy, ch, dx, dy, dh, u0, v0, u1, v1, u2, v2, u3, v3, 4 * id, s[0], s[1], s[2], s[3], glow, fade);
    if (shadow) this.toCasters.quad(ax, ay, ah, bx, by, bh, cx, cy, ch, dx, dy, dh, u0, v0, u1, v1, u2, v2, u3, v3, 4 * id, s[0], s[1], s[2], s[3], 0, 0);
  }

  /** The dark where something big meets the ground: a soft-edged patch over its footprint, from (x0, y0) to (x1, y1) on the map. */
  contact(x0: number, y0: number, x1: number, y1: number): void {
    this.toShadows.quad(x0, y0, 0, x1, y0, 0, x0, y1, 0, x1, y1, 0, -1, -1, 1, -1, -1, 1, 1, 1, 3, 0, 0, 0, 0, 0, 1);
  }

  /** A soft dark oval on the ground under something's feet. */
  blob(x: number, y: number, halfW: number): void {
    const rx = Math.max(8, halfW * 1.7), ry = Math.max(4.5, halfW * 0.9);
    this.toShadows.quad(x - rx, y - ry, 0, x + rx, y - ry, 0, x - rx, y + ry, 0, x + rx, y + ry, 0, -1, -1, 1, -1, -1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 1);
  }

  /** A light at a point: it lights the ground, the cards and the models near it (a Three.js point light, see `end`). */
  light(l: DioramaLight): void { this.lights.push(l); }

  /** A soft ball of light in the air (a lamp's halo, a firefly, a mote of dust): `size` is its radius in pixels. */
  glow(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    this.glows.ball(x, y, h + this.rise.at(x, y), size, r, g, b);
  }

  /** Fill the screen from `src` with a pass's material, into `t` (the canvas when null). */
  private pass(t: WebGLRenderTarget | null, which: 'copy' | 'blur' | 'bright' | 'ink' | 'final', src: Texture): void {
    this.mu[which].uTex.value = src;
    this.post.material = this.m[which];
    this.r.setRenderTarget(t);
    this.r.render(this.post, this.flat);
  }
  private blur(a: WebGLRenderTarget, b: WebGLRenderTarget, step: number): void {
    const dir = this.mu.blur.uDir.value;
    dir.set(step / a.width, 0); this.pass(b, 'blur', a.texture);
    dir.set(0, step / a.height); this.pass(a, 'blur', b.texture);
  }
  /** Draw a list, if anything is on it, into the target already set. */
  private draw(b: Drawn, mesh = 0, camera: Camera = this.camera): void {
    if (!b.length) return;
    b.send();
    this.r.render(must(b.meshes[mesh], 'the list\'s mesh'), camera);
  }
  /**
   * Draw lit lists (the still scenery's, then this frame's) in the scene's lights and shadows: they are the only
   * things shown in the lit scene while it is drawn.
   */
  private drawLit(lists: Drawn[], mesh = 0): void {
    let any = false;
    for (const b of lists) {
      if (!b.length) continue;
      b.send();
      must(b.meshes[mesh], 'the list\'s mesh').visible = any = true;
    }
    if (any) this.r.render(this.world, this.camera);
    for (const b of lists) { const it = b.meshes[mesh]; if (it) it.visible = false; }
  }

  /** What the graphics card did for the last frame: draw calls and triangles, and the textures and buffers it holds. */
  get info(): { calls: number; triangles: number; textures: number; geometries: number; sent: number } {
    const i = this.r.info;
    return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, sent: this.sentBytes };
  }

  /** Point the sun: its light leans `lean` east and reaches `reach` toward the viewer for each pixel it falls. */
  private aimSun(lean: number, reach: number): void {
    this.sun.matrixWorld.setPosition(-lean, 1 / COS, -reach / SIN);
    this.u.uFall.value.set(lean, reach);
  }

  /** Set lamp i from a light of the scene's, or put it out. */
  private lamp(i: number, d: DioramaLight | undefined): void {
    const l = must(this.lamps[i], 'a lamp'), at = must(this.u.uLampAt.value[i], 'a lamp\'s place');
    if (i === 0) this.u.uLampH.value = d?.h ?? 0;
    if (!d) { l.intensity = 0; l.distance = 0; at.set(0, 0, 0, 0); return; }
    this.u.uLampC.value[i]?.set(d.r, d.g, d.b);
    // it hangs over the ground its holder stands on
    const up = d.h + (d.shadow ? this.rise.at(d.shadow.x, d.shadow.y) : this.rise.at(d.x, d.y));
    l.matrixWorld.setPosition(d.x, up / COS, d.y / SIN); l.color.setRGB(d.r, d.g, d.b); l.intensity = 1;
    // its reach on the map, as far as it may be in the stretched scene (see LIT)
    l.distance = d.radius / SIN;
    // and for the shaders, its place on the map and 1 over its reach there
    at.set(d.x, d.y, up, 1 / d.radius);
  }

  /**
   * Set the scene's lights for the hour, and its lamps from the lights handed over that reach into the part of the map
   * from (x0, y0) to (x1, y1), whose middle is (mx, my). True if one of them throws shadows.
   */
  private setLights(look: DioramaLook, x0: number, y0: number, x1: number, y1: number, mx: number, my: number): boolean {
    // in the sun's shadow there is the sky's light alone; the sun brings the rest
    const a = look.ambient, t = look.shadowTint, k = look.shadowAlpha;
    this.sky.color.setRGB(a[0] * (1 - k * (1 - t[0])), a[1] * (1 - k * (1 - t[1])), a[2] * (1 - k * (1 - t[2])));
    this.sun.color.setRGB(a[0] * k * (1 - t[0]), a[1] * k * (1 - t[1]), a[2] * k * (1 - t[2]));
    // the lamps: only those whose light reaches into the view (and below it, where what stands south of the view rises
    // into it), the nearest winning when there are too many, and the nearest that may throw shadows does. Every pixel
    // works out every lamp that is lit, so one out of sight would cost as much as one in it
    const lights = this.lights.filter(l => Math.hypot(Math.max(0, x0 - l.x, l.x - x1), Math.max(0, y0 - l.y, l.y - y1)) < l.radius)
      .sort((p, q) => Math.hypot(p.x - mx, p.y - my) - p.radius - (Math.hypot(q.x - mx, q.y - my) - q.radius));
    const first = lights.findIndex(l => l.shadow !== undefined);
    let j = 1;
    for (let i = 0; i < lights.length && j < LAMPS; i++) if (i !== first) this.lamp(j++, lights[i]);
    for (; j < LAMPS; j++) this.lamp(j, undefined);
    this.lamp(0, lights[first]);
    const own = lights[first]?.shadow, ownAt = this.mu.lampCast.uOwn.value;
    if (own) ownAt.set(own.x, own.y, own.r);
    return first >= 0;
  }

  /** The hour's haze and light for the shaders, and the weather's: how hard it rains (0 indoors), the clouds, the wind. */
  private setWeather(look: DioramaLook, rain: number): void {
    const u = this.u, cam = this.cam;
    this.rains(rain > 0);
    u.uMist.value = look.mist; u.uCloud.value = look.cloud; u.uWet.value = rain; u.uWind.value = look.wind; u.uSkyC.value.fromArray(look.sky);
    const uv = u.uView.value; uv[0] = cam.x; uv[1] = cam.y; uv[2] = cam.viewW; uv[3] = cam.viewH;
    const sc = this.sky.color, su = this.sun.color;
    u.uSkyLight.value.set(sc.r, sc.g, sc.b); u.uSunLight.value.set(su.r, su.g, su.b);
    u.uPlainLight.value.set(sc.r + su.r * 0.7, sc.g + su.g * 0.7, sc.b + su.b * 0.7);
  }

  /** How far below the screen ground can lie and still show on it, because it is high, as a share of the screen's height. */
  private get belowView(): number { return this.rise.max * 1.2 / this.cam.viewH; }

  /**
   * Tell the hills which part of the map this frame can show: what lies under the corners of the screen if it is level,
   * and further down what is raised into view. A cutscene's shot may look from anywhere, so it gets all of it.
   */
  private showHills(): void {
    const { viewW, viewH, lens } = this.cam, foot = viewH * (1 + this.belowView);
    const nw = this.ground(0, 0), ne = this.ground(viewW, 0), sw = this.ground(0, foot), se = this.ground(viewW, foot);
    if (lens || !nw || !ne || !sw || !se) this.rise.show(-Infinity, -Infinity, Infinity, Infinity);
    else this.rise.show(Math.min(nw.x, sw.x) - EDGE, Math.min(nw.y, ne.y) - EDGE, Math.max(ne.x, se.x) + EDGE, Math.max(sw.y, se.y) + EDGE);
  }

  /** Draw the frame onto the canvas. `overRect` is the part of the map the 'over' picture covers (three sheets, one under the other: lit ground, glowing ground, front). */
  end(look: DioramaLook, overRect: { x: number; y: number; w: number; h: number }, time: number, frontLift: number, focus: { x: number; y: number }): void {
    const r = this.r, canvas = r.domElement, cam = this.cam, u = this.u;
    this.resize(canvas.width, canvas.height);
    const T = must(this.targets, 'the stage\'s pictures');
    r.info.reset();
    u.uTime.value = time;
    u.uFog.value.fromArray(look.fog);
    const or = u.uOverRect.value; or[0] = overRect.x; or[1] = overRect.y; or[2] = overRect.w; or[3] = overRect.h;
    u.uViewToMap.value.multiplyMatrices(UNSTRETCH, this.camera.matrixWorld);

    // the part of the map this frame can show, and below it, where what stands south of the view rises into it
    const mx = cam.x + cam.viewW / 2, my = cam.y + cam.viewH / 2;
    let x0 = cam.x - 24, x1 = cam.x + cam.viewW + 24, y0 = cam.y - 24, y1 = cam.y + cam.viewH + 160 + this.rise.max;
    // a shot that looks from lower down or from the side sees other ground: all that the sheets cover
    if (cam.lens) { x0 = Math.min(x0, overRect.x); x1 = Math.max(x1, overRect.x + overRect.w); y0 = Math.min(y0, overRect.y); y1 = Math.max(y1, overRect.y + overRect.h + 160); }

    // 1. the lights and the weather
    const cast = this.setLights(look, x0, y0, x1, y1, mx, my), rain = look.void ? 0 : look.rain;
    this.setWeather(look, rain);
    const hills = this.rise;
    this.land.ready(r, look.void, hills.length ? { at: (x, y) => hills.at(x, y), steep: (x, y) => Math.hypot(...hills.slope(x, y)) > 0.8 } : undefined);

    // 2. the ground's shadows, seen from the camera, into a picture of their own, then softened: what throws a shadow is
    // laid on the ground the way the sun throws it, and again the way the shadow lamp does, and the soft dark where
    // things meet the ground is drawn beside them
    this.aimSun(look.lean, look.reach);
    const G = 2600, gx0 = mx - G, gx1 = mx + G, gy0 = my - G, gy1 = my + G / 2, level = this.groundB, ground: Drawn = hills.length ? hills : level;
    level.length = 0;
    const lay = (ax: number, ay: number, bx: number, by: number): void => level.quad(ax, ay, 0, bx, ay, 0, ax, by, 0, bx, by, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const hole = this.hole;
    if (hills.length) { this.showHills(); hills.sun(look.lean, look.reach); }
    else if (!hole) lay(gx0, gy0, gx1, gy1);
    else { lay(gx0, gy0, gx1, hole.y0); lay(gx0, hole.y0, hole.x0, hole.y1); lay(hole.x1, hole.y0, gx1, hole.y1); lay(gx0, hole.y1, gx1, gy1); }
    level.sync();
    // high ground is drawn further up the screen than its place in this picture, so the picture shows what is below the screen too
    const k = this.belowView, below = this.below;
    u.uBelow.value = k;
    this.squeeze.set(1, 0, 0, 0, 0, 1 / (1 + k), 0, k / (1 + k), 0, 0, 1, 0, 0, 0, 0, 1);
    below.projectionMatrix.multiplyMatrices(this.squeeze, this.camera.projectionMatrix);
    below.matrixWorld.copy(this.camera.matrixWorld); below.matrixWorldInverse.copy(this.camera.matrixWorldInverse);
    const [s0, s1] = T.shadow;
    r.setRenderTarget(s0); r.setClearColor(0x000000, 0); r.clear(true, false, false);
    this.draw(hills, 3, below);
    this.draw(this.stillCasters, 0, below); this.draw(this.casters, 0, below);
    if (cast) { this.draw(this.stillCasters, 1, below); this.draw(this.casters, 1, below); }
    this.draw(this.stillShadows, 0, below); this.draw(this.shadows, 0, below);
    this.blur(s0, s1, 1.0);
    u.uShadow.value = s0.texture;

    // what the water and the wet ground show: everything standing on the stage, upside down under it
    if ((!look.void && this.land.waterIn(x0, y0, x1, y1)) || rain > 0) {
      r.setRenderTarget(T.mirror); r.setClearColor(0x000000, 0); r.clear(true, true, false);
      this.draw(this.stillPanels, 2); this.draw(this.panels, 2); this.draw(this.stillCards, 1); this.draw(this.cards, 1); this.draw(this.glows, 1);
      u.uMirror.value = T.mirror.texture;
    }

    // 3. the stage
    r.setRenderTarget(T.scene);
    r.setClearColor(this.col.fromArray(look.fog), 1);
    r.clear(true, true, false);
    const g = this.mu.ground;
    g.uRes.value.set(T.scene.width, T.scene.height);
    g.uVoid.value = look.void ? 1 : 0;
    this.drawLit([ground]);
    this.land.drawGrass(r, this.camera, overRect.y, overRect.y + overRect.h);
    // the models first; the depth of the ground and the models alone is kept aside, because only they get an inked
    // edge at the end. Sprites (characters, lamp posts) come with their own drawn outline and are left as they are
    this.drawLit([this.stillPanels, this.panels]);
    r.setRenderTarget(T.ink); r.setClearColor(this.col.setRGB(0.5, 0.5, 1), 0); r.clear(true, true, false);
    this.draw(this.stillPanels, 1); this.draw(this.panels, 1);
    this.draw(ground, 1);
    r.setRenderTarget(T.scene);
    this.drawLit([this.stillCards, this.cards]);
    // what plays over the stage lies on a sheet a little above the ground, in front of everything
    const o = overRect, front = this.frontB;
    this.mu.front.uLift.value = frontLift;
    front.length = 0;
    front.quad(o.x, o.y, 0, o.x + o.w, o.y, 0, o.x, o.y + o.h, 0, o.x + o.w, o.y + o.h, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    front.sync();
    if (hills.length) this.draw(hills, 2); else this.draw(front);
    this.draw(this.glows);

    // the picture the ink's lines go in
    const li = this.mu.ink, gridW = cam.lens?.gridW ?? cam.viewW, gridH = cam.lens?.gridH ?? cam.viewH, lw = Math.ceil(gridW), lh = Math.ceil(gridH);
    if (this.lines?.width !== lw || this.lines.height !== lh) {
      this.lines?.dispose();
      this.lines = new WebGLRenderTarget(lw, lh, { type: this.hdr ? HalfFloatType : UnsignedByteType, depthBuffer: false, generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter });
    }
    li.uScene.value = T.scene.texture; li.uInkDepth.value = T.ink.depthTexture; li.uInkId.value = T.ink.texture;
    li.uNearFar.value.set(this.camera.near, this.camera.far); li.uPx.value.set(1 / gridW, 1 / gridH);

    // 4. soft copies: one for what is out of focus, one of only the bright parts for the bloom
    const [h0, h1] = T.half, [q0, q1] = T.quarter;
    this.pass(h0, 'copy', T.scene.texture);
    this.blur(h0, h1, 1.2);
    this.pass(q0, 'bright', h0.texture);
    this.blur(q0, q1, 1.0); this.blur(q0, q1, 2.2);
    // the spell effects, solid and inked, in among everything by their depth. After the soft copies, so their flat
    // colours stay crisp: bright as fire is, it does not bloom (the lights it gives do the glowing)
    r.setRenderTarget(T.scene);
    this.toon.draw(r, this.camera, T.scene.width, T.scene.height, T.scene.height / cam.viewH, this.camD, look.ambient);

    // 5. put it together on the screen
    this.pass(this.lines, 'ink', T.scene.texture);
    const f = this.mu.final;
    f.uInkLines.value = this.lines.texture;
    f.uScene.value = T.scene.texture; f.uBlur.value = h0.texture; f.uBloom.value = q0.texture;
    f.uDepth.value = T.scene.depthTexture; f.uInkDepth.value = T.ink.depthTexture; f.uInkId.value = T.ink.texture;
    f.uNearFar.value.set(this.camera.near, this.camera.far);
    f.uPx.value.set(1 / gridW, 1 / gridH);
    // how far the focus is from the camera, along its view
    const depth = -this.v.set(focus.x, hills.at(focus.x, focus.y) / COS, focus.y / SIN).applyMatrix4(this.camera.matrixWorldInverse).z;
    f.uFocus.value.set(depth, look.dofRange, look.dofFall);
    f.uBloomK.value = look.bloom; f.uTime.value = time; f.uShaft.value = look.shaft; f.uVignette.value = look.vignette;
    f.uRain.value = rain; f.uWind.value = look.wind; f.uGrade.value.fromArray(look.grade);
    this.pass(null, 'final', T.scene.texture);
  }
}
