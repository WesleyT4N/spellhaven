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
// of their own (`world`, set by stageLights.ts); Three.js hands the stage's shaders their colours and places.
// Shadows are the stage's own (VERT_CAST), not Three.js's shadow maps, which crash some phones. The look itself is the stage's
// own shaders (stageShaders.ts), run as Three.js shader materials (stageMaterials.ts). Those that fill a whole picture, up to
// the finished one on the screen, are run by stagePasses.ts.
import {
  Box2, Color, ColorManagement, DataTexture, HalfFloatType, LinearSRGBColorSpace, RedFormat, RepeatWrapping, Scene, ShaderMaterial, Texture, UnsignedByteType, Vector2, WebGLRenderer,
  type Camera, type TextureDataType, type WebGLRenderTarget,
} from 'three';
import { must } from '../must';
import { isRecord } from '../guards';
import type { Hole, Rise } from './hills';
import { StageCamera, type Cam, type Part } from './stageCamera';
import { StageGround } from './stageGround';
import { StageLights } from './stageLights';
import { GlowList, QuadList, StillList, STRETCH, UNSTRETCH, type AtlasPoint, type Corner, type Drawn, type Four } from './stageLists';
import { noisePicture, own, pixels, shared, stageMaterials, type StageMaterials } from './stageMaterials';
import type { DioramaLight, DioramaLook } from './stageLook';
import { sheet, StagePasses } from './stagePasses';
import { StageRise } from './stageRise';
import { STANDING, thrown } from './stageSeen';
import { CARD } from './stageShaders';
import { ToonFx } from './toonFx';

export { PITCH, eachCorner, type Four } from './stageLists';

const STILL = [0, 0, 0, 0] as const;
/** The ways of the lists of casters: as the sun throws them, and as the shadow lamp does. */
const BY_SUN = 0, BY_LAMP = 1;

interface Targets {
  scene: WebGLRenderTarget; ink: WebGLRenderTarget;
  shadow: [WebGLRenderTarget, WebGLRenderTarget];
  mirror: WebGLRenderTarget;
}

export class Diorama {
  private readonly r: WebGLRenderer;
  private readonly eye = new StageCamera();
  private readonly camera = this.eye.camera;
  /** Uniforms every stage material shares, so they are set once a frame. */
  private readonly u = shared();
  /** Uniforms of single materials. */
  private readonly mu = own();
  private readonly m: StageMaterials;
  /**
   * The lit scene: the lights and the lit meshes, each hidden but while it is drawn (`draw`), so a draw of the scene draws that one mesh in Three.js's light.
   */
  private readonly world = new Scene();
  private readonly lights: StageLights;
  /** The passes that fill a whole picture: soft shadows, the soft copies, the ink's lines and the finished picture. */
  private readonly passes: StagePasses;
  /** The hills of the area shown, if it has any. */
  private readonly rise: StageRise;
  /** The ground's relief, its grass and its water. */
  private readonly land: StageGround;
  private tex: Record<string, Texture> = {};
  private src: Record<string, Texture> = {};
  private texSize: Record<string, [number, number]> = {};
  private targets: Targets | null = null;
  /** How the pictures keep their colours: brighter than white where the graphics card can. */
  private readonly colour: TextureDataType;
  private w = 0; private h = 0;
  // this frame
  private cards: QuadList; private panels: QuadList; private shadows: QuadList; private casters: QuadList; private glows: GlowList; private groundB: QuadList; private frontB: QuadList;
  // the still scenery (see `record`): filled once and drawn every frame until it changes
  private stillCards: StillList; private stillPanels: StillList; private stillShadows: StillList; private stillCasters: StillList;
  // where cards, model faces and shadows go now: this frame's lists, or the still scenery's while it is recorded
  private toCards: QuadList; private toPanels: QuadList; private toShadows: QuadList; private toCasters: QuadList;
  /** Who recorded the still scenery now held, and what it was of: the scene that drew it compares this to know whether it is still right. */
  scenery: unknown = null;
  /** Who drew the last frame. The pictures the stage holds are theirs, so whoever draws next and is not the same one hands over all of their own. */
  drawnBy: unknown = null;
  /** Bytes of pictures sent to the graphics card since the stage was made (`info.sent`): the frame timer and `npm run perf` show it a frame. */
  private sentBytes = 0;
  /** The spell effects as toon particles (toonFx.ts): a scene fills it each frame, and it is drawn after the cards. */
  readonly toon = new ToonFx(STRETCH, (x, y) => this.rise.at(x, y), (x, y) => this.eye.aside(x, y, this.rise.at(x, y)));
  // kept for reuse, so a frame makes nothing new
  private col = new Color(); private region = new Box2(); private at = new Vector2();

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
    this.colour = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float') ? HalfFloatType : UnsignedByteType;
    const m = this.m = stageMaterials(this.u, this.mu);
    this.u.uNoise.value = noisePicture();
    this.cards = new QuadList(1 << 15, [m.card, m.mirror]);
    // a model's faces are drawn twice: in colour, and into the ink's own picture
    this.panels = new QuadList(1 << 17, [m.card, m.id, m.mirror]);
    this.shadows = new QuadList(1 << 12, [m.shadow]);
    this.casters = new QuadList(1 << 16, [m.cast, m.lampCast]);
    this.groundB = new QuadList(1 << 8, [m.ground, m.idGround]);
    this.frontB = new QuadList(1 << 6, [m.front]);
    this.rise = new StageRise([m.ground, m.idGround, m.front], m.hillShade);
    this.glows = new GlowList(1 << 12, [m.glow, m.glowMirror]);
    this.stillCards = new StillList(1 << 14, [m.card, m.mirror]);
    this.stillPanels = new StillList(1 << 18, [m.card, m.id, m.mirror]);
    this.stillShadows = new StillList(1 << 12, [m.shadow]);
    this.stillCasters = new StillList(1 << 18, [m.cast, m.lampCast], [BY_SUN, BY_LAMP]);
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    this.passes = new StagePasses(r, m, this.mu, this.colour);
    const { post, flat } = this.passes;
    this.land = new StageGround(this.u, m, post, flat);

    // Three.js works out where everything in a scene is again for each `render`, and a frame has two dozen. Here only
    // the lights of the lit scene move, which StageLights places
    const w = this.world;
    w.matrixAutoUpdate = w.matrixWorldAutoUpdate = false;
    this.lights = new StageLights(w, this.u, this.mu, (x, y) => this.rise.at(x, y));
    // in the order they are drawn: the still scenery before this frame's
    for (const b of [this.groundB, this.rise, this.stillPanels, this.panels, this.stillCards, this.cards]) for (const mesh of b.meshes) {
      if (mesh.material instanceof ShaderMaterial && mesh.material.lights) { mesh.visible = false; w.add(mesh); }
    }
    w.updateMatrixWorld();
    // a shader that does not build means no stage (main.ts says so)
    let bad = '';
    r.debug.onShaderError = (gl, program, vs, fs) => { bad = `${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''} ${gl.getProgramInfoLog(program) ?? ''}`.trim() || 'link failed'; };
    for (const mat of Object.values(m)) {
      post.material = mat;
      // a lit material is built for the lights it will have
      if (mat.lights) w.add(post);
      r.compile(mat.lights ? w : post, this.camera);
      w.remove(post);
      // reading the program's uniforms makes Three.js link it now, so a broken shader shows here
      const props: unknown = r.properties.get(mat), program = isRecord(props) ? props.currentProgram : undefined;
      if (isRecord(program) && typeof program.getUniforms === 'function') Reflect.apply(program.getUniforms, program, []);
      if (bad) throw new Error(`shader: ${bad}`);
    }
    post.material = m.copy;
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
  /** How many feet are down on the grass this frame. */
  private feetN = 0;

  // rain is a line in the shaders (`WET`), so a dry day does not pay for it: Three.js builds them again at the first rain, and keeps both
  private wet = false;
  private rains(on: boolean): void {
    if (on === this.wet) return;
    this.wet = on;
    for (const mat of [this.m.ground, this.m.card, this.m.final]) { mat.defines = on ? { WET: 1 } : {}; mat.needsUpdate = true; }
  }

  /** Another area's ground came on: its grass is planted before the next picture is drawn, unless what was planted for the same `ground` is still kept. */
  replant(ground: object): void { this.land.replant(ground); }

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
    if (old) for (const t of [old.scene, old.ink, ...old.shadow, old.mirror]) t.dispose();
    this.passes.resize(w, h);
    const colour = this.colour, hw = w >> 1, hh = h >> 1;
    this.targets = {
      scene: sheet(w, h, colour, true),
      // the ink's own picture, of the ground and the models only (see `end`): how far, and which model facing which way
      ink: sheet(w, h, UnsignedByteType, true, true),
      shadow: [sheet(hw, hh, UnsignedByteType), sheet(hw, hh, UnsignedByteType)],
      mirror: sheet(hw, hh, colour, true),
    };
  }

  /** Start a frame: where the flat game's camera is (its top-left corner and size in game pixels). */
  begin(cam: Cam): void {
    this.eye.begin(cam);
    this.cards.length = this.panels.length = this.shadows.length = this.casters.length = this.glows.length = 0;
    this.lights.begin();
    this.cards.filled = this.panels.filled = this.shadows.filled = this.casters.filled = this.glows.filled = true;
    for (let i = 0; i < this.feetN; i++) this.u.uFeet.value[i]?.set(0, 0, 0);
    this.feetN = 0;
    this.toon.begin();
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
  }

  /**
   * Where a point of the map lands on the screen, in game pixels: straight above the point of the ground under it, `h` above
   * that ground (or above the ground at `by` on the map's y, for what stands there but is given further on).
   */
  project(x: number, y: number, h = 0, by = y): { x: number; y: number } { return this.eye.project(x, y, h + this.rise.at(x, by)); }
  /** The point of flat ground under a point of the screen (game pixels), or null above the horizon. */
  ground(sx: number, sy: number): { x: number; y: number } | null { return this.eye.ground(sx, sy); }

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
    for (const list of [c, p, s, k]) list.recorded();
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

  /** A light at a point: it lights the ground, the cards and the models near it (a Three.js point light, see StageLights). */
  light(l: DioramaLight): void { this.lights.add(l); }

  /** A soft ball of light in the air (a lamp's halo, a firefly, a mote of dust): `size` is its radius in pixels. */
  glow(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    this.glows.ball(x, y, h + this.rise.at(x, y), size, r, g, b);
  }

  /** Draw a list, if anything is on it, into the target already set. */
  private draw(b: Drawn, mesh = 0, camera: Camera = this.camera): void {
    if (!b.length) return;
    b.send();
    const it = must(b.meshes[mesh], 'the list\'s mesh');
    if (it.geometry.drawRange.count) this.r.render(it, camera);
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
      const it = must(b.meshes[mesh], 'the list\'s mesh');
      if (it.geometry.drawRange.count) it.visible = any = true;
    }
    if (any) this.r.render(this.world, this.camera);
    for (const b of lists) { const it = b.meshes[mesh]; if (it) it.visible = false; }
  }

  /** What the graphics card did for the last frame: draw calls and triangles, and the textures and buffers it holds. */
  get info(): { calls: number; triangles: number; textures: number; geometries: number; sent: number } {
    const i = this.r.info;
    return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, sent: this.sentBytes };
  }

  /** Of the still scenery, draw only what may show, or throw a shadow that may, in the part of the map this frame can show. */
  private showStill(seen: Part, look: DioramaLook): void {
    this.stillPanels.show(seen, STANDING); this.stillCards.show(seen, STANDING); this.stillShadows.show(seen, STILL);
    this.stillCasters.show(seen, thrown(look.lean, look.reach), BY_SUN);
    // the shadow lamp lights nothing past its reach (1 over its place's w), and what throws a shadow in it stands between the two
    const l = this.u.uLampAt.value[0];
    if (!l?.w) return;
    const far = 1 / l.w;
    this.stillCasters.show({ x0: l.x - far, y0: l.y - far, x1: l.x + far, y1: l.y + far }, STILL, BY_LAMP);
  }

  /** Draw the frame onto the canvas. `overRect` is the part of the map the 'over' picture covers (three sheets, one under the other: lit ground, glowing ground, front). `frontLift` is how far above the ground the front sheet floats, null when there is nothing on it. */
  end(look: DioramaLook, overRect: { x: number; y: number; w: number; h: number }, time: number, frontLift: number | null, focus: { x: number; y: number }): void {
    const r = this.r, canvas = r.domElement, eye = this.eye, cam = eye.cam, u = this.u;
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
    const cast = this.lights.set(look, { x0, y0, x1, y1 }, mx, my), rain = look.void ? 0 : look.rain;
    this.rains(rain > 0);
    this.lights.weather(look, rain, cam);
    const hills = this.rise;
    this.land.ready(r, look.void, hills.length ? { at: (x, y) => hills.at(x, y), steep: (x, y) => { const [gx, gy] = hills.slope(x, y); return Math.hypot(gx, gy) > 0.8; } } : undefined);

    // 2. the ground's shadows, seen from the camera, into a picture of their own, then softened: what throws a shadow is
    // laid on the ground the way the sun throws it, and again the way the shadow lamp does, and the soft dark where
    // things meet the ground is drawn beside them
    this.lights.aimSun(look.lean, look.reach);
    const G = 2600, gx0 = mx - G, gx1 = mx + G, gy0 = my - G, gy1 = my + G / 2, level = this.groundB, ground: Drawn = hills.length ? hills : level;
    level.length = 0;
    const lay = (ax: number, ay: number, bx: number, by: number): void => level.quad(ax, ay, 0, bx, ay, 0, ax, by, 0, bx, by, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const hole = this.hole, seen = eye.seen(hills.max);
    if (hills.length) { hills.show(seen); hills.sun(look.lean, look.reach); }
    else if (!hole) lay(gx0, gy0, gx1, gy1);
    else { lay(gx0, gy0, gx1, hole.y0); lay(gx0, hole.y0, hole.x0, hole.y1); lay(hole.x1, hole.y0, gx1, hole.y1); lay(gx0, hole.y1, gx1, gy1); }
    level.sync();
    this.showStill(seen, look);
    // high ground is drawn further up the screen than its place in this picture, so the picture shows what is below the screen too
    const k = eye.under(hills.max), below = eye.below;
    u.uBelow.value = k; eye.lookBelow(k);
    const [s0, s1] = T.shadow;
    r.setRenderTarget(s0); r.setClearColor(0x000000, 0); r.clear(true, false, false);
    this.draw(hills, 3, below);
    this.draw(this.stillCasters, 0, below); this.draw(this.casters, 0, below);
    if (cast) { this.draw(this.stillCasters, 1, below); this.draw(this.casters, 1, below); }
    this.draw(this.stillShadows, 0, below); this.draw(this.shadows, 0, below);
    this.passes.blur(s0, s1, 1.0);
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
    // the models first, then the ground, then its grass: the ground is the dearest of them to work out, and what a model
    // hides of it is passed over
    this.drawLit([this.stillPanels, this.panels]);
    this.drawLit([ground]);
    this.land.drawGrass(r, this.camera, seen, STANDING);
    // the depth of the ground and the models alone is kept aside, because only they get an inked edge at the end.
    // Sprites (characters, lamp posts) come with their own drawn outline and are left as they are
    r.setRenderTarget(T.ink); r.setClearColor(this.col.setRGB(0.5, 0.5, 1), 0); r.clear(true, true, false);
    this.draw(this.stillPanels, 1); this.draw(this.panels, 1);
    this.draw(ground, 1);
    r.setRenderTarget(T.scene);
    this.drawLit([this.stillCards, this.cards]);
    // what plays over the stage lies on a sheet a little above the ground, in front of everything. It is as big as the
    // screen and most frames have nothing on it, so then it is not drawn
    if (frontLift !== null) {
      const o = overRect, front = this.frontB;
      this.mu.front.uLift.value = frontLift;
      front.length = 0;
      front.quad(o.x, o.y, 0, o.x + o.w, o.y, 0, o.x, o.y + o.h, 0, o.x + o.w, o.y + o.h, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
      front.sync();
      if (hills.length) this.draw(hills, 2); else this.draw(front);
    }
    this.draw(this.glows);

    // 4. soft copies of the stage, and then the spell effects, solid and inked, in among everything by their depth. They come
    // after the soft copies so their flat colours stay crisp: bright as fire is, it does not bloom (the lights it gives do the glowing)
    this.passes.soften(T.scene);
    r.setRenderTarget(T.scene);
    this.toon.tallGrass.within(seen, STANDING);
    this.toon.draw(r, this.camera, T.scene.width, T.scene.height, T.scene.height / cam.viewH, eye.far, look.ambient);

    // 5. put it together on the screen, in focus as far from the camera as the focus is
    this.passes.finish(T.scene, T.ink, this.camera, cam, look, rain, time, eye.depth(focus.x, focus.y, hills.at(focus.x, focus.y)));
  }
}
