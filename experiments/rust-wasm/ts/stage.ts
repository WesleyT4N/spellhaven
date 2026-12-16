// The HD stage: the TypeScript twin of crate/src/stage.rs, line for line, with the same GLSL (crate/shaders/).
// Like the Rust one, the town's scenery is sent to the graphics card once; only the mage and the motes are rebuilt each frame.
import VERT_WORLD from '../crate/shaders/vert_world.glsl';
import FRAG_GROUND from '../crate/shaders/frag_ground.glsl';
import FRAG_CARD from '../crate/shaders/frag_card.glsl';
import FRAG_SHADOW from '../crate/shaders/frag_shadow.glsl';
import FRAG_ID from '../crate/shaders/frag_id.glsl';
import VERT_GLOW from '../crate/shaders/vert_glow.glsl';
import FRAG_GLOW from '../crate/shaders/frag_glow.glsl';
import VERT_FULL from '../crate/shaders/vert_full.glsl';
import FRAG_COPY from '../crate/shaders/frag_copy.glsl';
import FRAG_BLUR from '../crate/shaders/frag_blur.glsl';
import FRAG_BRIGHT from '../crate/shaders/frag_bright.glsl';
import FRAG_FINAL from '../crate/shaders/frag_final.glsl';
import { F, QUAD } from './town';

export const PITCH = 36, FOV = 32;
const CORNERS = [0, 1, 2, 2, 1, 3], STILL = [0, 0, 0, 0];
const GL = WebGL2RenderingContext;

export interface Look { ambient: number[]; fog: number[]; shadowTint: number[]; shadowAlpha: number; shaft: number[]; bloom: number; dofRange: number; dofFall: number; vignette: number }
export interface Cam { x: number; y: number; viewW: number; viewH: number }
interface Prog { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }
interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }
interface Scene { t: Target; depth: WebGLTexture; inkDepth: WebGLTexture; inkId: WebGLTexture; inkFb: WebGLFramebuffer }
interface Fixed { vao: WebGLVertexArrayObject; count: number }

/** A list of numbers for the graphics card that is filled anew each frame without making anything new (Rust: a Vec kept between frames). */
class Floats {
  a = new Float32Array(1 << 14); length = 0;
  push9(a0: number, a1: number, a2: number, a3: number, a4: number, a5: number, a6: number, a7: number, a8: number): void {
    if (this.length + 9 > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a; let n = this.length;
    a[n++] = a0; a[n++] = a1; a[n++] = a2; a[n++] = a3; a[n++] = a4; a[n++] = a5; a[n++] = a6; a[n++] = a7; a[n++] = a8;
    this.length = n;
  }
  get view(): Float32Array { return this.a.subarray(0, this.length); }
}

function mul(a: Float32Array, b: Float32Array): Float32Array {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k]; o[c * 4 + r] = s; }
  return o;
}

function quadTo(list: Floats, p: number[][], uv: number[][], tex: number, sway: number[], glow: number, sh: number): void {
  for (const i of CORNERS) list.push9(p[i][0], p[i][1], p[i][2], uv[i][0], uv[i][1], tex, sway[i], glow, sh);
}

/** Four corners a quad (the baked form) to the six the card draws. */
function six(four: Float32Array): Float32Array {
  const out = new Float32Array(four.length / 4 * 6); let n = 0;
  for (let q = 0; q < four.length; q += QUAD) for (const i of CORNERS) { out.set(four.subarray(q + i * F, q + i * F + F), n); n += F; }
  return out;
}

export class Stage {
  private progs = new Map<string, Prog>(); private cur!: Prog;
  private quad: WebGLVertexArrayObject; private worldVao: WebGLVertexArrayObject; private worldBuf: WebGLBuffer;
  private glowVao: WebGLVertexArrayObject; private glowBuf: WebGLBuffer;
  private fixedPanels: Fixed | null = null; private fixedCards: Fixed | null = null; private fixedShadows: Fixed | null = null;
  private tex = new Map<string, { t: WebGLTexture; w: number; h: number }>();
  private scene: Scene | null = null; private half: Target[] = []; private quarter: Target[] = []; private shadow: Target[] = [];
  private hdr: boolean; private w = 0; private h = 0;
  private cards = new Floats(); private shadows = new Floats(); private glows = new Floats(); private one = new Floats();
  private vp: Float32Array = new Float32Array(16); private cam: Cam = { x: 0, y: 0, viewW: 640, viewH: 384 };
  private stretch = [1, 1]; private near = 1; private far = 2; private up = [0, 1, 0];

  constructor(readonly gl: WebGL2RenderingContext) {
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(GL.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(GL.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), GL.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, GL.FLOAT, false, 0, 0);
    this.worldBuf = gl.createBuffer()!;
    this.worldVao = this.worldLayout(this.worldBuf);
    this.glowVao = gl.createVertexArray()!; this.glowBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.glowVao); gl.bindBuffer(GL.ARRAY_BUFFER, this.glowBuf);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, GL.FLOAT, false, 36, i * 12); }
    gl.bindVertexArray(null);
    gl.pixelStorei(GL.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const world = ['aPos', 'aUV', 'aMisc'];
    this.prog('ground', VERT_WORLD, FRAG_GROUND, world);
    this.prog('card', VERT_WORLD, FRAG_CARD, world);
    this.prog('shadow', VERT_WORLD, FRAG_SHADOW, world);
    this.prog('id', VERT_WORLD, FRAG_ID, world);
    this.prog('glow', VERT_GLOW, FRAG_GLOW, ['aPos', 'aCorner', 'aCol']);
    for (const [n, f] of [['copy', FRAG_COPY], ['blur', FRAG_BLUR], ['bright', FRAG_BRIGHT], ['final', FRAG_FINAL]]) this.prog(n, VERT_FULL, f, ['aPos']);
    // nothing plays over the slice's ground: an empty sheet
    this.raw('over', 1, 1, GL.RGBA, GL.RGBA, new Uint8Array(4));
  }

  private worldLayout(buf: WebGLBuffer): WebGLVertexArrayObject {
    const gl = this.gl, vao = gl.createVertexArray()!, s = F * 4;
    gl.bindVertexArray(vao); gl.bindBuffer(GL.ARRAY_BUFFER, buf);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, GL.FLOAT, false, s, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, GL.FLOAT, false, s, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, GL.FLOAT, false, s, 20);
    gl.bindVertexArray(null);
    return vao;
  }

  private prog(name: string, vs: string, fs: string, attribs: string[]): void {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[GL.VERTEX_SHADER, vs], [GL.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, GL.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(sh)}`);
      gl.attachShader(p, sh);
    }
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, GL.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    this.progs.set(name, { p, u: new Map() });
  }
  private use(name: string): void { this.cur = this.progs.get(name)!; this.gl.useProgram(this.cur.p); }
  private u(n: string): WebGLUniformLocation | null {
    const pr = this.cur;
    let l = pr.u.get(n);
    if (l === undefined) { l = this.gl.getUniformLocation(pr.p, n); pr.u.set(n, l); }
    return l;
  }

  private params(): void {
    const gl = this.gl;
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.LINEAR); gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.LINEAR);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE); gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);
  }
  private texFor(name: string): { t: WebGLTexture; w: number; h: number } {
    let e = this.tex.get(name);
    if (!e) { e = { t: this.gl.createTexture()!, w: 1, h: 1 }; this.tex.set(name, e); }
    this.gl.bindTexture(GL.TEXTURE_2D, e.t);
    return e;
  }
  /** Hand over a picture under a name: 'ground', 'atlas0', 'atlas1'. */
  picture(name: string, src: HTMLImageElement | HTMLCanvasElement): void {
    const e = this.texFor(name);
    this.gl.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA, GL.RGBA, GL.UNSIGNED_BYTE, src);
    this.params();
    e.w = src instanceof HTMLImageElement ? src.naturalWidth : src.width; e.h = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  }
  private raw(name: string, w: number, h: number, internal: number, format: number, data: Uint8Array): void {
    const e = this.texFor(name), gl = this.gl;
    gl.pixelStorei(GL.UNPACK_ALIGNMENT, 1); gl.pixelStorei(GL.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(GL.TEXTURE_2D, 0, internal, w, h, 0, format, GL.UNSIGNED_BYTE, data);
    gl.pixelStorei(GL.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.params();
    e.w = w; e.h = h;
  }
  /** Which corners of the map are water, stretched smoothly over the area. */
  grid(w: number, h: number, data: Uint8Array): void { this.raw('water', w, h, GL.R8, GL.RED, data); }

  /** The scenery that never changes, sent once (four corners a quad, as baked). */
  scenery(panels: Float32Array, cards: Float32Array, shadows: Float32Array): void {
    const mk = (four: Float32Array): Fixed | null => {
      if (!four.length) return null;
      const data = six(four), buf = this.gl.createBuffer()!, vao = this.worldLayout(buf);
      this.gl.bindBuffer(GL.ARRAY_BUFFER, buf);
      this.gl.bufferData(GL.ARRAY_BUFFER, data, GL.STATIC_DRAW);
      return { vao, count: data.length / F };
    };
    this.fixedPanels = mk(panels); this.fixedCards = mk(cards); this.fixedShadows = mk(shadows);
  }

  private target(w: number, h: number, hdr: boolean): Target {
    const gl = this.gl, tex = gl.createTexture()!, fb = gl.createFramebuffer()!;
    gl.bindTexture(GL.TEXTURE_2D, tex);
    if (hdr) gl.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA16F, w, h, 0, GL.RGBA, GL.HALF_FLOAT, null);
    else gl.texImage2D(GL.TEXTURE_2D, 0, GL.RGBA8, w, h, 0, GL.RGBA, GL.UNSIGNED_BYTE, null);
    this.params();
    gl.bindFramebuffer(GL.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }
  private nearestTex(internal: number, format: number, type: number, w: number, h: number): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!;
    gl.bindTexture(GL.TEXTURE_2D, t);
    gl.texImage2D(GL.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MIN_FILTER, GL.NEAREST); gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_MAG_FILTER, GL.NEAREST);
    gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_S, GL.CLAMP_TO_EDGE); gl.texParameteri(GL.TEXTURE_2D, GL.TEXTURE_WRAP_T, GL.CLAMP_TO_EDGE);
    return t;
  }
  private free(t: Target): void { this.gl.deleteFramebuffer(t.fb); this.gl.deleteTexture(t.tex); }

  private resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    const gl = this.gl;
    this.w = w; this.h = h;
    if (this.scene) { const s = this.scene; gl.deleteTexture(s.depth); gl.deleteTexture(s.inkDepth); gl.deleteTexture(s.inkId); gl.deleteFramebuffer(s.inkFb); this.free(s.t); this.scene = null; }
    [...this.half, ...this.quarter, ...this.shadow].forEach(t => this.free(t));
    const scene = this.target(w, h, this.hdr);
    const depth = this.nearestTex(GL.DEPTH_COMPONENT24, GL.DEPTH_COMPONENT, GL.UNSIGNED_INT, w, h);
    gl.bindFramebuffer(GL.FRAMEBUFFER, scene.fb);
    gl.framebufferTexture2D(GL.FRAMEBUFFER, GL.DEPTH_ATTACHMENT, GL.TEXTURE_2D, depth, 0);
    if (gl.checkFramebufferStatus(GL.FRAMEBUFFER) !== GL.FRAMEBUFFER_COMPLETE && this.hdr) {
      this.hdr = false; this.w = 0; gl.deleteTexture(depth); this.free(scene); this.half = []; this.quarter = []; this.shadow = [];
      return this.resize(w, h);
    }
    const inkId = this.nearestTex(GL.RGBA8, GL.RGBA, GL.UNSIGNED_BYTE, w, h);
    const inkDepth = this.nearestTex(GL.DEPTH_COMPONENT24, GL.DEPTH_COMPONENT, GL.UNSIGNED_INT, w, h);
    const inkFb = gl.createFramebuffer()!;
    gl.bindFramebuffer(GL.FRAMEBUFFER, inkFb);
    gl.framebufferTexture2D(GL.FRAMEBUFFER, GL.DEPTH_ATTACHMENT, GL.TEXTURE_2D, inkDepth, 0);
    gl.framebufferTexture2D(GL.FRAMEBUFFER, GL.COLOR_ATTACHMENT0, GL.TEXTURE_2D, inkId, 0);
    this.scene = { t: scene, depth, inkDepth, inkId, inkFb };
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.half = [this.target(hw, hh, this.hdr), this.target(hw, hh, this.hdr)];
    this.quarter = [this.target(qw, qh, this.hdr), this.target(qw, qh, this.hdr)];
    this.shadow = [this.target(hw, hh, false), this.target(hw, hh, false)];
  }

  /** Start a frame: the top-left corner of the flat game's view and its size, in game pixels. */
  begin(cam: Cam): void {
    this.cam = cam;
    this.cards.length = this.shadows.length = this.glows.length = 0;
    const th = PITCH * Math.PI / 180, sin = Math.fround(Math.sin(th)), cos = Math.fround(Math.cos(th));
    this.stretch = [1 / sin, 1 / cos];
    const f = 1 / Math.tan(FOV * Math.PI / 360), D = cam.viewH / 2 * f;
    const near = this.near = D * 0.3, far = this.far = D * 4.5, aspect = cam.viewW / cam.viewH;
    const tx = cam.x + cam.viewW / 2, tz = (cam.y + cam.viewH / 2) / sin;
    const ex = tx, ey = D * sin, ez = tz + D * cos;
    const up = this.up = [0, cos, -sin], back = [0, sin, cos];
    const view = new Float32Array([1, up[0], back[0], 0, 0, up[1], back[1], 0, 0, up[2], back[2], 0, -ex, -(up[1] * ey + up[2] * ez), -(back[1] * ey + back[2] * ez), 1]);
    const proj = new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
    this.vp = mul(proj, view);
  }

  /** A card: the part of an atlas at (u, v), w by h, drawn with its top-left at (x, y), meeting the ground at `footY`. `fade` dissolves it. */
  card(atlas: number, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, fade: number): void {
    const up = Math.max(0, Math.min(h, footY - y));
    if (up > 0) quadTo(this.cards, [[x, footY, up], [x + w, footY, up], [x, footY, 0], [x + w, footY, 0]], [[u, v], [u + w, v], [u, v + up], [u + w, v + up]], atlas, STILL, 0, fade);
    if (up < h) quadTo(this.cards, [[x, y + up, 0.4], [x + w, y + up, 0.4], [x, y + h, 0.4], [x + w, y + h, 0.4]], [[u, v + up], [u + w, v + up], [u, v + h], [u + w, v + h]], atlas, STILL, 0, fade);
  }
  /** The shadow a card throws: its standing part, laid over by the light. */
  shade(atlas: number, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, lean: number, reach: number): void {
    const up = Math.max(0, Math.min(h, footY - y));
    if (up <= 0) return;
    quadTo(this.shadows, [[x + up * lean, footY + up * reach, 0], [x + w + up * lean, footY + up * reach, 0], [x, footY, 0], [x + w, footY, 0]], [[u, v], [u + w, v], [u, v + up], [u + w, v + up]], atlas, STILL, 0, 1);
  }
  /** A soft dark oval on the ground under something's feet. */
  blob(x: number, y: number, halfW: number): void {
    const rx = Math.max(8, halfW * 1.7), ry = Math.max(4.5, halfW * 0.9);
    quadTo(this.shadows, [[x - rx, y - ry, 0], [x + rx, y - ry, 0], [x - rx, y + ry, 0], [x + rx, y + ry, 0]], [[-1, -1], [1, -1], [-1, 1], [1, 1]], 2, STILL, 0, 1);
  }
  /** A soft ball of light in the air. */
  glow(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    for (const i of CORNERS) this.glows.push9(x, y, h, i % 2 ? 1 : -1, i > 1 ? 1 : -1, size, r, g, b);
  }

  private bind(unit: number, t: WebGLTexture | null | undefined): void { this.gl.activeTexture(GL.TEXTURE0 + unit); this.gl.bindTexture(GL.TEXTURE_2D, t ?? null); }
  private size(name: string): [number, number] { const e = this.tex.get(name); return e ? [e.w, e.h] : [1, 1]; }

  private common(name: string, look: Look, time: number): void {
    const gl = this.gl;
    this.use(name);
    gl.uniformMatrix4fv(this.u('uVP'), false, this.vp);
    gl.uniform2f(this.u('uStretch'), this.stretch[0], this.stretch[1]);
    gl.uniform1f(this.u('uTime'), time);
    gl.uniform1i(this.u('uLightN'), 0);
    gl.uniform3fv(this.u('uAmbient'), look.ambient); gl.uniform3fv(this.u('uFog'), look.fog);
    const area = this.size('ground');
    gl.uniform2f(this.u('uArea'), area[0], area[1]);
    gl.uniform4f(this.u('uOverRect'), -1e6, -1e6, 1, 1);
    gl.uniform2fv(this.u('uSize0'), this.size('atlas0')); gl.uniform2fv(this.u('uSize1'), this.size('atlas1'));
    gl.uniform1i(this.u('uAtlas0'), 0); gl.uniform1i(this.u('uAtlas1'), 1); gl.uniform1i(this.u('uGround'), 2);
    gl.uniform1i(this.u('uOver'), 3); gl.uniform1i(this.u('uShadow'), 4); gl.uniform1i(this.u('uWater'), 5);
  }
  private drawList(data: Floats): void {
    const gl = this.gl;
    gl.bindVertexArray(this.worldVao); gl.bindBuffer(GL.ARRAY_BUFFER, this.worldBuf);
    gl.bufferData(GL.ARRAY_BUFFER, data.view, GL.DYNAMIC_DRAW);
    gl.drawArrays(GL.TRIANGLES, 0, data.length / F);
  }
  private drawFixed(f: Fixed | null): void { if (f) { this.gl.bindVertexArray(f.vao); this.gl.drawArrays(GL.TRIANGLES, 0, f.count); } }
  private pass(t: Target | null, name: string, src: WebGLTexture): void {
    const gl = this.gl;
    gl.bindFramebuffer(GL.FRAMEBUFFER, t ? t.fb : null);
    gl.viewport(0, 0, t ? t.w : this.w, t ? t.h : this.h);
    this.use(name);
    this.bind(0, src); gl.uniform1i(this.u('uTex'), 0);
    gl.bindVertexArray(this.quad);
  }
  private fill(): void { this.gl.drawArrays(GL.TRIANGLES, 0, 6); }
  private blur(l: Target[], step: number): void {
    const [a, b] = l;
    this.pass(b, 'blur', a.tex); this.gl.uniform2f(this.u('uDir'), step / a.w, 0); this.fill();
    this.pass(a, 'blur', b.tex); this.gl.uniform2f(this.u('uDir'), 0, step / a.h); this.fill();
  }

  /** Draw the frame onto the canvas. */
  end(look: Look, time: number, focus: { x: number; y: number }): void {
    const gl = this.gl, canvas = gl.canvas as HTMLCanvasElement;
    this.resize(canvas.width, canvas.height);
    const cam = this.cam, mx = cam.x + cam.viewW / 2, my = cam.y + cam.viewH / 2;
    this.bind(0, this.tex.get('atlas0')?.t); this.bind(1, this.tex.get('atlas1')?.t); this.bind(2, this.tex.get('ground')?.t);
    this.bind(3, this.tex.get('over')?.t); this.bind(5, this.tex.get('water')?.t);
    gl.disable(GL.DEPTH_TEST); gl.disable(GL.BLEND);

    // 1. the shadows, seen from the camera, into a picture of their own, then softened
    const s0 = this.shadow[0];
    gl.bindFramebuffer(GL.FRAMEBUFFER, s0.fb); gl.viewport(0, 0, s0.w, s0.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(GL.COLOR_BUFFER_BIT);
    this.common('shadow', look, time);
    gl.enable(GL.BLEND); gl.blendEquation(GL.MAX); gl.blendFunc(GL.ONE, GL.ONE);
    this.drawFixed(this.fixedShadows);
    if (this.shadows.length) this.drawList(this.shadows);
    gl.blendEquation(GL.FUNC_ADD); gl.disable(GL.BLEND);
    this.blur(this.shadow, 1.0);
    this.bind(0, this.tex.get('atlas0')?.t);

    // 2. the stage
    const sc = this.scene!;
    gl.bindFramebuffer(GL.FRAMEBUFFER, sc.t.fb); gl.viewport(0, 0, sc.t.w, sc.t.h);
    gl.clearColor(look.fog[0], look.fog[1], look.fog[2], 1); gl.clearDepth(1); gl.depthMask(true);
    gl.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
    gl.enable(GL.DEPTH_TEST); gl.depthFunc(GL.LEQUAL);
    this.common('ground', look, time);
    this.bind(4, s0.tex);
    gl.uniform2f(this.u('uRes'), sc.t.w, sc.t.h);
    gl.uniform4f(this.u('uShadowTint'), look.shadowTint[0], look.shadowTint[1], look.shadowTint[2], look.shadowAlpha);
    gl.uniform1f(this.u('uVoid'), 0);
    const G = 2600, ground = this.one; ground.length = 0;
    quadTo(ground, [[mx - G, my - G, 0], [mx + G, my - G, 0], [mx - G, my + G / 2, 0], [mx + G, my + G / 2, 0]], [[0, 0], [0, 0], [0, 0], [0, 0]], 0, STILL, 0, 0);
    gl.enable(GL.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 4);
    this.drawList(ground);
    gl.disable(GL.POLYGON_OFFSET_FILL);
    this.common('card', look, time);
    gl.enable(GL.BLEND); gl.blendFunc(GL.ONE, GL.ONE_MINUS_SRC_ALPHA);
    this.drawFixed(this.fixedPanels);
    gl.bindFramebuffer(GL.FRAMEBUFFER, sc.inkFb);
    gl.clearColor(0.5, 0.5, 1, 0); gl.clear(GL.COLOR_BUFFER_BIT | GL.DEPTH_BUFFER_BIT);
    gl.disable(GL.BLEND);
    this.common('id', look, time);
    gl.uniform1f(this.u('uPlain'), 0);
    this.drawFixed(this.fixedPanels);
    gl.uniform1f(this.u('uPlain'), 1);
    gl.enable(GL.POLYGON_OFFSET_FILL);
    this.drawList(ground);
    gl.disable(GL.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(GL.FRAMEBUFFER, sc.t.fb);
    this.common('card', look, time);
    gl.enable(GL.BLEND); gl.blendFunc(GL.ONE, GL.ONE_MINUS_SRC_ALPHA);
    this.drawFixed(this.fixedCards);
    if (this.cards.length) this.drawList(this.cards);
    if (this.glows.length) {
      this.use('glow');
      gl.uniformMatrix4fv(this.u('uVP'), false, this.vp);
      gl.uniform2f(this.u('uStretch'), this.stretch[0], this.stretch[1]);
      gl.uniform3f(this.u('uRight'), 1, 0, 0); gl.uniform3f(this.u('uUp'), this.up[0], this.up[1], this.up[2]);
      gl.depthMask(false); gl.blendFunc(GL.ONE, GL.ONE);
      gl.bindVertexArray(this.glowVao); gl.bindBuffer(GL.ARRAY_BUFFER, this.glowBuf);
      gl.bufferData(GL.ARRAY_BUFFER, this.glows.view, GL.DYNAMIC_DRAW);
      gl.drawArrays(GL.TRIANGLES, 0, this.glows.length / 9);
      gl.depthMask(true);
    }
    gl.disable(GL.DEPTH_TEST); gl.disable(GL.BLEND);

    // 3. soft copies: one for what is out of focus, one of only the bright parts for the bloom
    const [h0] = this.half, [q0] = this.quarter;
    this.pass(h0, 'copy', sc.t.tex); this.fill();
    this.blur(this.half, 1.2);
    this.pass(q0, 'bright', h0.tex); gl.uniform1f(this.u('uCut'), 0.78); this.fill();
    this.blur(this.quarter, 1.0); this.blur(this.quarter, 2.2);

    // 4. put it together on the screen
    this.pass(null, 'final', sc.t.tex);
    this.bind(1, h0.tex); this.bind(2, q0.tex); this.bind(3, sc.depth); this.bind(4, sc.inkDepth); this.bind(5, sc.inkId);
    gl.uniform1i(this.u('uScene'), 0); gl.uniform1i(this.u('uBlur'), 1); gl.uniform1i(this.u('uBloom'), 2);
    gl.uniform1i(this.u('uDepth'), 3); gl.uniform1i(this.u('uInkDepth'), 4); gl.uniform1i(this.u('uInkId'), 5);
    gl.uniform2f(this.u('uNearFar'), this.near, this.far);
    gl.uniform2f(this.u('uPx'), 1 / cam.viewW, 1 / cam.viewH);
    gl.uniform4f(this.u('uInk'), 0.17, 0.14, 0.24, 1);
    const vp = this.vp;
    gl.uniform3f(this.u('uFocus'), vp[3] * focus.x + vp[11] * focus.y * this.stretch[0] + vp[15], look.dofRange, look.dofFall);
    gl.uniform1f(this.u('uBloomK'), look.bloom); gl.uniform1f(this.u('uTime'), time);
    gl.uniform4fv(this.u('uShaft'), look.shaft); gl.uniform1f(this.u('uVignette'), look.vignette);
    this.fill();
    gl.bindVertexArray(null);
  }
}
