// The diorama: a WebGL2 renderer that shows a flat pixel-art map as a small lit 3D stage (the "HD-2D" look).
// The ground is a plane seen from a camera that looks down at an angle, everything standing on it is an upright
// card, and the picture then goes through light, shadow, depth of field and bloom. It knows nothing of the game:
// a scene hands it pictures (canvases), cards, lights and glows each frame (src/scenes/hdView.ts does that).
//
// Places are given in MAP pixels: (x, y) on the ground as the flat game has them, and h pixels above the ground.
// The stage is stretched so that at the middle of the screen one map pixel along the ground and one pixel of
// height both cover one game pixel, exactly as in the flat game; away from the middle, perspective takes over.

const VERT_FULL = `#version 300 es
in vec2 aPos; out vec2 vUV;
void main(){ vUV = aPos * 0.5 + 0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

const COMMON = `#version 300 es
precision highp float;
uniform vec4 uLightPos[16];
uniform vec3 uLightCol[16];
uniform int uLightN;
uniform vec3 uAmbient;
uniform vec3 uFog;
uniform vec2 uArea;
uniform float uTime;
vec3 pointLights(vec3 p){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 16; i++) {
    if (i >= uLightN) break;
    float a = max(0.0, 1.0 - length(p - uLightPos[i].xyz) / uLightPos[i].w);
    sum += uLightCol[i] * a * a;
  }
  return sum;
}
// pixel art drawn bigger than it is: each texel keeps a hard edge, softened over one screen pixel only
vec4 texAA(sampler2D t, vec2 px, vec2 w, vec2 size){
  vec2 f = fract(px);
  vec2 o = clamp((f - 1.0 + w * 0.5) / w, 0.0, 0.5) + clamp((f - w * 0.5) / w, -0.5, 0.0);
  return texture(t, (floor(px) + 0.5 + o) / size);
}
float outside(vec2 m){ return max(max(-m.x, m.x - uArea.x), max(-m.y, m.y - uArea.y)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

const VERT_WORLD = `#version 300 es
uniform mat4 uVP; uniform vec2 uStretch; uniform float uTime;
in vec3 aPos; in vec2 aUV; in vec4 aMisc;
out vec3 vMap; out vec2 vUV; out vec4 vMisc;
void main(){
  vec3 p = aPos;
  p.x += aMisc.y * sin(uTime * 1.4 + aPos.y * 0.05 + aPos.x * 0.031);
  vMap = p; vUV = aUV; vMisc = aMisc;
  gl_Position = uVP * vec4(p.x, p.z * uStretch.y, p.y * uStretch.x, 1.0);
}`;

const FRAG_GROUND = COMMON + `
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uGround; uniform sampler2D uOver; uniform sampler2D uShadow; uniform sampler2D uWater;
uniform vec4 uOverRect; uniform vec2 uRes; uniform vec4 uShadowTint; uniform float uVoid;
out vec4 o;
void main(){
  vec2 m = vMap.xy;
  vec2 w0 = fwidth(m);
  vec2 t = m / 32.0, cells = uArea / 32.0;
  float water = smoothstep(0.6, 0.85, texture(uWater, (clamp(t, vec2(0.0), cells) + 0.5) / (cells + 1.0)).r);
  // off the map the tile at the edge repeats, so grass stays grass and a road runs on
  vec2 px = (clamp(floor(t), vec2(0.0), cells - 1.0) + fract(t)) * 32.0;
  px += water * 1.3 * vec2(sin(m.y * 0.23 + uTime * 1.3), cos(m.x * 0.19 + uTime * 1.1));
  vec3 col = texAA(uGround, px, w0, uArea).rgb;
  // the sun on the water: a slow sheen and pin-point glints
  float glint = step(0.988, hash(floor(m / 2.0) + floor(uTime * 5.0) * 7.0));
  col += water * (0.07 * sin(m.x * 0.05 + m.y * 0.11 + uTime * 0.8) + 0.05 + glint * 0.9) * (0.35 + uAmbient);
  vec2 ov = (m - uOverRect.xy) / uOverRect.zw;
  vec4 glow = vec4(0.0);
  vec2 w = fwidth(m);
  if (ov.x > 0.0 && ov.x < 1.0 && ov.y > 0.0 && ov.y < 1.0) {
    vec2 size = vec2(uOverRect.z, uOverRect.w * 3.0);
    vec4 lit = texAA(uOver, m - uOverRect.xy, w, size);
    col = col * (1.0 - lit.a) + lit.rgb;
    glow = texAA(uOver, m - uOverRect.xy + vec2(0.0, uOverRect.w), w, size);
  }
  float sh = texture(uShadow, gl_FragCoord.xy / uRes).r;
  vec3 light = uAmbient * mix(vec3(1.0), uShadowTint.rgb, sh * uShadowTint.a) + pointLights(vec3(m, 0.0));
  col *= light;
  col = col * (1.0 - glow.a) + glow.rgb * 1.25;
  float far = outside(m);
  col = mix(col, uFog, max(smoothstep(64.0, 520.0, far), step(0.5, uVoid) * step(-2.0, far)));
  o = vec4(col, 1.0);
}`;

const FRAG_CARD = COMMON + `
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
out vec4 o;
void main(){
  vec2 w = fwidth(vUV);
  vec4 a = texAA(uAtlas0, vUV, w, uSize0), b = texAA(uAtlas1, vUV, w, uSize1);
  vec4 t = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? a : b;
  if (t.a < 0.04) discard;
  // vMisc.w: how far a card has faded away, as a pattern of holes two pixels wide (no see-through pixels, so depth still works)
  if (vMisc.w > 0.0 && fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.7548777, 0.5698403))) < vMisc.w) discard;
  vec3 light = uAmbient + pointLights(vMap);
  // vMisc.z: 0 to 1 shines by itself; below 0 is a wall turned from the light; above 1 is a window lit from inside
  light = mix(light, max(light, vec3(1.0)) * 1.15, clamp(vMisc.z, 0.0, 1.0)) * (1.0 + min(vMisc.z, 0.0));
  vec3 col = t.rgb * light;
  float lit = max(vMisc.z - 1.0, 0.0);
  col += vec3(1.7, 1.05, 0.42) * lit * t.a * (0.3 + 0.7 * dot(t.rgb, vec3(0.3, 0.59, 0.11)));
  col = mix(col, uFog * t.a, smoothstep(64.0, 520.0, outside(vMap.xy)));
  o = vec4(col, t.a);
}`;

/**
 * What the ink is worked out from: for each pixel of a model, which model it is (alpha, 0 for the ground) and which
 * way its face is turned (rgb). The same holes as the card shader, so the line follows what is seen.
 */
const FRAG_ID = COMMON + `
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1; uniform float uPlain;
out vec4 o;
void main(){
  if (uPlain > 0.5) { o = vec4(0.5, 0.5, 1.0, 0.0); return; }
  vec2 w = fwidth(vUV);
  vec4 a = texAA(uAtlas0, vUV, w, uSize0), b = texAA(uAtlas1, vUV, w, uSize1);
  vec4 t = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? a : b;
  if (t.a < 0.04) discard;
  if (vMisc.w > 0.0 && fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.7548777, 0.5698403))) < vMisc.w) discard;
  vec3 n = normalize(cross(dFdx(vMap), dFdy(vMap)));
  o = vec4(n * 0.5 + 0.5, floor(floor(vMisc.x + 0.5) / 4.0) / 255.0);
}`;

/** The front sheet: what plays over the stage (spell effects, marks), unlit, so it shines at night. */
const FRAG_FRONT = COMMON + `
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uOver; uniform vec4 uOverRect;
out vec4 o;
void main(){
  vec4 t = texAA(uOver, vUV, fwidth(vUV), vec2(uOverRect.z, uOverRect.w * 3.0));
  if (t.a < 0.02) discard;
  o = vec4(t.rgb * 1.2, t.a);
}`;

const FRAG_SHADOW = COMMON + `
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
out vec4 o;
void main(){
  float s;
  if (vMisc.x > 2.5) { vec2 d = abs(vUV); s = (1.0 - smoothstep(0.7, 1.0, d.x)) * (1.0 - smoothstep(0.55, 1.0, d.y)) * 0.8; } // the dark under something's whole footprint
  else if (vMisc.x > 1.5) { float d = length(vUV); s = smoothstep(1.0, 0.3, d) * 0.9; }
  else {
    vec2 w = fwidth(vUV);
    float a = texAA(uAtlas0, vUV, w, uSize0).a, b = texAA(uAtlas1, vUV, w, uSize1).a;
    s = (vMisc.x < 0.5 ? a : b) * vMisc.w;
  }
  o = vec4(s);
}`;

const VERT_GLOW = `#version 300 es
uniform mat4 uVP; uniform vec2 uStretch; uniform vec3 uRight; uniform vec3 uUp;
in vec3 aPos; in vec3 aCorner; in vec3 aCol;
out vec2 vC; out vec3 vCol;
void main(){
  vC = aCorner.xy; vCol = aCol;
  vec3 p = vec3(aPos.x, aPos.z * uStretch.y, aPos.y * uStretch.x) + (uRight * aCorner.x + uUp * aCorner.y) * aCorner.z;
  gl_Position = uVP * vec4(p, 1.0);
}`;
const FRAG_GLOW = `#version 300 es
precision highp float;
in vec2 vC; in vec3 vCol; out vec4 o;
void main(){ float a = max(0.0, 1.0 - length(vC)); o = vec4(vCol * a * a, 0.0); }`;

const FRAG_COPY = `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; out vec4 o;
void main(){ o = texture(uTex, vUV); }`;

const FRAG_BLUR = `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){
  vec4 c = texture(uTex, vUV) * 0.227;
  c += (texture(uTex, vUV + uDir * 1.385) + texture(uTex, vUV - uDir * 1.385)) * 0.316;
  c += (texture(uTex, vUV + uDir * 3.231) + texture(uTex, vUV - uDir * 3.231)) * 0.0703;
  o = c;
}`;

const FRAG_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform float uCut; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUV).rgb;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uCut, uCut + 0.35, l), 1.0);
}`;

const FRAG_FINAL = `#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene; uniform sampler2D uBlur; uniform sampler2D uBloom; uniform sampler2D uDepth; uniform sampler2D uInkDepth; uniform sampler2D uInkId;
uniform vec2 uNearFar; uniform vec2 uPx; uniform vec4 uInk; uniform vec3 uFocus; uniform float uBloomK; uniform float uTime; uniform vec4 uShaft; uniform float uVignette;
out vec4 o;
float depthAt(vec2 uv){
  float z = texture(uDepth, uv).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
float inkAt(vec2 uv){
  float z = texture(uInkDepth, uv).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
void main(){
  float d = depthAt(vUV);
  // ink: the outline of every model, drawn from its shape, on the game's own pixel grid. Three pictures of the
  // ground and the models tell it where: how far each pixel is, which model it belongs to, which way its face is turned.
  //   an outline - the pixel beside this one belongs to another model (or the ground) and this one is the farther
  //   a fold     - the same model, but the pixel beside is much nearer (an eave over a wall, one clump over the next)
  //   a crease   - the same model and the same distance, but the face turns sharply (a ridge, a corner)
  // Sprites carry their own drawn outline, and hide the line where they stand in front.
  vec2 g = (floor(vUV / uPx) + 0.5) * uPx;
  float di = inkAt(g); vec4 mi = texture(uInkId, g);
  float slack = 2.6 + di * 0.004, outline = 0.0, fold = 0.0, crease = 0.0;
  vec3 beside = vec3(1.0);
  for (int k = 0; k < 8; k++) {
    // the four pixels beside this one, then the four one further out: an outline is two pixels wide, the rest one
    vec2 at = g + (k % 4 == 0 ? vec2(uPx.x, 0.0) : k % 4 == 1 ? vec2(0.0, uPx.y) : k % 4 == 2 ? vec2(-uPx.x, 0.0) : vec2(0.0, -uPx.y)) * (k < 4 ? 1.0 : 2.0);
    float dk = inkAt(at); vec4 mk = texture(uInkId, at);
    bool other = abs(mk.a - mi.a) > 0.002;
    if (other && dk < di) { outline = 1.0; beside = min(beside, texture(uScene, at).rgb); }
    else if (k > 3) continue;
    else if (!other && di - dk > slack) { fold = max(fold, mix(0.25, 0.8, smoothstep(5.0, 22.0, di - dk))); beside = min(beside, texture(uScene, at).rgb); }
    else if (!other && k < 2 && abs(di - dk) < slack && dot(mk.rgb * 2.0 - 1.0, mi.rgb * 2.0 - 1.0) < 0.7) crease = 1.0;
  }
  float seen = step(abs(d - inkAt(vUV)), 0.75);
  vec3 shown = texture(uScene, vUV).rgb;
  // the line is a dark shade of the darker side of it, so a dark roof is outlined as clearly as a pale wall
  float line = max(outline, fold);
  vec3 inkLine = mix(shown * 0.45, min(beside, shown) * uInk.rgb, step(0.01, line));
  shown = mix(shown, inkLine, max(line * uInk.a, crease * 0.55) * seen);
  float off = d - uFocus.x;
  // sharp around what the camera looks at, soft far behind it and close in front of it
  float coc = clamp((abs(off) - uFocus.y) / (off > 0.0 ? uFocus.z : uFocus.z * 0.7), 0.0, 1.0);
  vec3 c = mix(shown, texture(uBlur, vUV).rgb, coc);
  c += texture(uBloom, vUV).rgb * uBloomK;
  // shafts of light slanting in from the top left
  vec2 p = vec2(vUV.x + (1.0 - vUV.y) * 0.45, vUV.y);
  float beams = sin(p.x * 9.0 + uTime * 0.07) * 0.5 + sin(p.x * 23.0 - uTime * 0.11) * 0.3 + sin(p.x * 41.0 + uTime * 0.05) * 0.2;
  c += uShaft.rgb * uShaft.a * smoothstep(0.15, 1.0, beams) * smoothstep(0.0, 0.9, vUV.y) * (1.0 - vUV.x * 0.6);
  // bright light rolls off instead of clipping
  vec3 x = max(c - 0.82, 0.0);
  c = c - x + 0.18 * (1.0 - exp(-x * 3.5));
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, 1.08);
  vec2 q = vUV - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.25, 0.9, dot(q, q) * 2.0);
  o = vec4(c, 1.0);
}`;

export interface DioramaLight { x: number; y: number; h: number; radius: number; r: number; g: number; b: number }
/** How the stage is lit and finished this frame. Colours are 0 to 1. */
export interface DioramaLook {
  /** The light everything gets (the sky's). */
  ambient: [number, number, number];
  /** The haze the far ground fades into, and the colour of nothing. */
  fog: [number, number, number];
  /** What shadowed ground is multiplied by, and how strong the shadows are (0 to 1). */
  shadowTint: [number, number, number]; shadowAlpha: number;
  /** How far a shadow leans east and reaches toward the viewer, in pixels for each pixel of height. */
  lean: number; reach: number;
  /** Light shafts: colour and strength. */
  shaft: [number, number, number, number];
  bloom: number;
  /** Depth of field: how far from the focus stays sharp, and over how much more it goes fully soft (map pixels of depth). */
  dofRange: number; dofFall: number;
  vignette: number;
  /** Off the map there is nothing (a room), not more ground. */
  void: boolean;
}

export interface Cam { x: number; y: number; viewW: number; viewH: number }

/** The camera: how steeply it looks down (degrees from level) and its field of view. */
export const PITCH = 36, FOV = 32;

/** A list of numbers for the graphics card that is filled anew each frame without making anything new. */
class Floats {
  a = new Float32Array(1 << 14); length = 0;
  room(n: number): void {
    if (this.length + n <= this.a.length) return;
    const b = new Float32Array(Math.max(this.a.length * 2, this.length + n));
    b.set(this.a.subarray(0, this.length)); this.a = b;
  }
  get view(): Float32Array { return this.a.subarray(0, this.length); }
}

const CORNERS = [0, 1, 2, 2, 1, 3], STILL = [0, 0, 0, 0];
const FLOATS = 9; // x, y, h, u, v, tex, sway, emissive, shadow strength

type Mat = Float32Array;
function mul(a: Mat, b: Mat): Mat {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    let s = 0;
    for (let k = 0; k < 4; k++) s += a[k * 4 + r] * b[c * 4 + k];
    o[c * 4 + r] = s;
  }
  return o;
}

interface Target { fb: WebGLFramebuffer; tex: WebGLTexture; w: number; h: number }

export class Diorama {
  readonly gl: WebGL2RenderingContext;
  private progs: Record<string, { p: WebGLProgram; u: Map<string, WebGLUniformLocation | null> }> = {};
  private quad: WebGLVertexArrayObject;
  private worldVao: WebGLVertexArrayObject; private worldBuf: WebGLBuffer;
  private glowVao: WebGLVertexArrayObject; private glowBuf: WebGLBuffer;
  private tex: Record<string, WebGLTexture> = {};
  private texSize: Record<string, [number, number]> = {};
  private scene: (Target & { depth: WebGLTexture; inkDepth: WebGLTexture; inkId: WebGLTexture; inkFb: WebGLFramebuffer }) | null = null;
  private half: Target[] = []; private quarter: Target[] = []; private shadow: Target[] = [];
  private hdr: boolean;
  private w = 0; private h = 0;
  // this frame
  private cards = new Floats(); private panels = new Floats(); private shadows = new Floats(); private glows = new Floats(); private one = new Floats(); private lights: DioramaLight[] = [];
  private vp: Mat = new Float32Array(16); private cam: Cam = { x: 0, y: 0, viewW: 640, viewH: 384 };
  private stretch: [number, number] = [1, 1]; private near = 1; private far = 2;
  private up: [number, number, number] = [0, 1, 0];

  static make(canvas: HTMLCanvasElement): Diorama | null {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, premultipliedAlpha: false });
    if (!gl) return null;
    try { return new Diorama(gl); } catch (e) { console.warn('diorama: no WebGL stage', e); return null; }
  }

  private constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    const world = ['aPos', 'aUV', 'aMisc'];
    this.prog('ground', VERT_WORLD, FRAG_GROUND, world);
    this.prog('card', VERT_WORLD, FRAG_CARD, world);
    this.prog('front', VERT_WORLD, FRAG_FRONT, world);
    this.prog('shadow', VERT_WORLD, FRAG_SHADOW, world);
    this.prog('id', VERT_WORLD, FRAG_ID, world);
    this.prog('glow', VERT_GLOW, FRAG_GLOW, ['aPos', 'aCorner', 'aCol']);
    for (const [n, f] of [['copy', FRAG_COPY], ['blur', FRAG_BLUR], ['bright', FRAG_BRIGHT], ['final', FRAG_FINAL]]) this.prog(n, VERT_FULL, f, ['aPos']);
    this.quad = gl.createVertexArray()!;
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.worldVao = gl.createVertexArray()!; this.worldBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.worldVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.worldBuf);
    const s = FLOATS * 4;
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, s, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, s, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, s, 20);
    this.glowVao = gl.createVertexArray()!; this.glowBuf = gl.createBuffer()!;
    gl.bindVertexArray(this.glowVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 36, i * 12); }
    gl.bindVertexArray(null);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  }

  private prog(name: string, vs: string, fs: string, attribs: string[]): void {
    const gl = this.gl, p = gl.createProgram()!;
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]] as const) {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src); gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`${name}: ${gl.getShaderInfoLog(sh)}`);
      gl.attachShader(p, sh);
    }
    attribs.forEach((a, i) => gl.bindAttribLocation(p, i, a));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`${name}: ${gl.getProgramInfoLog(p)}`);
    this.progs[name] = { p, u: new Map() };
  }

  private use(name: string): (u: string) => WebGLUniformLocation | null {
    const gl = this.gl, pr = this.progs[name];
    gl.useProgram(pr.p);
    return u => { if (!pr.u.has(u)) pr.u.set(u, gl.getUniformLocation(pr.p, u)); return pr.u.get(u)!; };
  }

  /** Hand over a picture (a canvas or image) under a name: 'ground', 'over', 'atlas0', 'atlas1'. Pixel art, so no mipmaps. With `rows`, only that many rows (starting at row `from`) are sent when the picture's size has not changed, and with `cols` only that many columns of them (starting at `left`). */
  picture(name: string, src: TexImageSource, w: number, h: number, rows = h, from = 0, cols = w, left = 0): void {
    const gl = this.gl;
    const t = this.tex[name] ??= gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    const had = this.texSize[name];
    if (had && had[0] === w && had[1] === h && (rows < h || cols < w)) {
      // only `rows` rows changed, starting at row `from` (and of those only `cols` columns from `left`): send those alone
      if (rows > 0) {
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, from); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, left);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, left, from, cols, rows, gl.RGBA, gl.UNSIGNED_BYTE, src);
        gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0); gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, 0);
      }
      return;
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    this.params(name === 'ground' ? gl.CLAMP_TO_EDGE : gl.CLAMP_TO_EDGE);
    this.texSize[name] = [w, h];
  }

  /** A small grid of 0 to 255 values (which corners of the map are water), stretched smoothly over the area. */
  grid(name: string, w: number, h: number, data: Uint8Array): void {
    const gl = this.gl;
    const t = this.tex[name] ??= gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, data);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    this.params(gl.CLAMP_TO_EDGE);
  }

  private params(wrap: number): void {
    const gl = this.gl;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  }

  private target(w: number, h: number, hdr: boolean): Target {
    const gl = this.gl, tex = gl.createTexture()!, fb = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (hdr) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.params(gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fb, tex, w, h };
  }

  private free(t: Target | null): void { if (t) { this.gl.deleteFramebuffer(t.fb); this.gl.deleteTexture(t.tex); } }

  /** Size the stage's own pictures for a canvas of w by h real pixels. */
  private resize(w: number, h: number): void {
    if (w === this.w && h === this.h) return;
    const gl = this.gl;
    this.w = w; this.h = h;
    if (this.scene) { gl.deleteTexture(this.scene.depth); gl.deleteTexture(this.scene.inkDepth); gl.deleteTexture(this.scene.inkId); gl.deleteFramebuffer(this.scene.inkFb); }
    [this.scene, ...this.half, ...this.quarter, ...this.shadow].forEach(t => this.free(t));
    const scene = this.target(w, h, this.hdr), depth = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, depth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE && this.hdr) {
      // a card that cannot draw to the wide-range picture: fall back to the plain one
      this.hdr = false; this.w = 0; gl.deleteTexture(depth); this.free(scene); this.scene = null; this.half = []; this.quarter = []; this.shadow = [];
      this.resize(w, h); return;
    }
    // the ink's own pictures, of the ground and the models only (see `end`): how far, and which model facing which way
    const inkDepth = gl.createTexture()!, inkId = gl.createTexture()!, inkFb = gl.createFramebuffer()!;
    gl.bindTexture(gl.TEXTURE_2D, inkId);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, inkDepth);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, inkFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, inkDepth, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, inkId, 0);
    this.scene = { ...scene, depth, inkDepth, inkId, inkFb };
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    this.half = [this.target(hw, hh, this.hdr), this.target(hw, hh, this.hdr)];
    this.quarter = [this.target(qw, qh, this.hdr), this.target(qw, qh, this.hdr)];
    this.shadow = [this.target(hw, hh, false), this.target(hw, hh, false)];
  }

  /** Start a frame: where the flat game's camera is (its top-left corner and size in game pixels). */
  begin(cam: Cam): void {
    this.cam = cam;
    this.cards.length = this.panels.length = this.shadows.length = this.glows.length = this.lights.length = 0;
    const th = PITCH * Math.PI / 180, sin = Math.sin(th), cos = Math.cos(th);
    this.stretch = [1 / sin, 1 / cos];
    const f = 1 / Math.tan(FOV * Math.PI / 360), D = cam.viewH / 2 * f;
    const near = this.near = D * 0.3, far = this.far = D * 4.5, aspect = cam.viewW / cam.viewH;
    const tx = cam.x + cam.viewW / 2, tz = (cam.y + cam.viewH / 2) / sin;
    const ex = tx, ey = D * sin, ez = tz + D * cos;
    // rows of the view matrix: right, up, back
    const up = this.up = [0, cos, -sin], back = [0, sin, cos];
    const view = new Float32Array([
      1, up[0], back[0], 0,
      0, up[1], back[1], 0,
      0, up[2], back[2], 0,
      -ex, -(up[1] * ey + up[2] * ez), -(back[1] * ey + back[2] * ez), 1,
    ]);
    const proj = new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) / (near - far), -1,
      0, 0, 2 * far * near / (near - far), 0,
    ]);
    this.vp = mul(proj, view);
  }

  /** Where a point of the map lands on the screen, in game pixels (the middle of the screen is where the flat game puts it). */
  project(x: number, y: number, h = 0): { x: number; y: number } {
    const m = this.vp, X = x, Y = h * this.stretch[1], Z = y * this.stretch[0];
    const cx = m[0] * X + m[4] * Y + m[8] * Z + m[12], cy = m[1] * X + m[5] * Y + m[9] * Z + m[13], cw = m[3] * X + m[7] * Y + m[11] * Z + m[15];
    return { x: (cx / cw * 0.5 + 0.5) * this.cam.viewW, y: (0.5 - cy / cw * 0.5) * this.cam.viewH };
  }

  /** The point of the ground under a point of the screen (game pixels), or null above the horizon. */
  ground(sx: number, sy: number): { x: number; y: number } | null {
    // solve project(x, y, 0) = (sx, sy): two linear equations in x and y
    const m = this.vp, s = this.stretch[0], nx = sx / this.cam.viewW * 2 - 1, ny = 1 - sy / this.cam.viewH * 2;
    const a1 = m[0] - nx * m[3], b1 = (m[8] - nx * m[11]) * s, c1 = nx * m[15] - m[12];
    const a2 = m[1] - ny * m[3], b2 = (m[9] - ny * m[11]) * s, c2 = ny * m[15] - m[13];
    const det = a1 * b2 - a2 * b1;
    if (Math.abs(det) < 1e-9) return null;
    const x = (c1 * b2 - c2 * b1) / det, y = (a1 * c2 - a2 * c1) / det;
    return m[3] * x + m[11] * y * s + m[15] > 0 ? { x, y } : null;
  }

  /** One quad into a list of corners, from plain numbers: nothing is made on the way, so a frame of thousands leaves no garbage. Corners are top left, top right, bottom left, bottom right. */
  private q(list: Floats, x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, x2: number, y2: number, h2: number, x3: number, y3: number, h3: number,
    u0: number, v0: number, u1: number, v1: number, u2: number, v2: number, u3: number, v3: number, tex: number, s0: number, s1: number, s2: number, s3: number, glow: number, sh: number): void {
    list.room(6 * FLOATS);
    const a = list.a; let n = list.length;
    // two triangles: corners 0 1 2, then 2 1 3
    a[n++] = x0; a[n++] = y0; a[n++] = h0; a[n++] = u0; a[n++] = v0; a[n++] = tex; a[n++] = s0; a[n++] = glow; a[n++] = sh;
    a[n++] = x1; a[n++] = y1; a[n++] = h1; a[n++] = u1; a[n++] = v1; a[n++] = tex; a[n++] = s1; a[n++] = glow; a[n++] = sh;
    a[n++] = x2; a[n++] = y2; a[n++] = h2; a[n++] = u2; a[n++] = v2; a[n++] = tex; a[n++] = s2; a[n++] = glow; a[n++] = sh;
    a[n++] = x2; a[n++] = y2; a[n++] = h2; a[n++] = u2; a[n++] = v2; a[n++] = tex; a[n++] = s2; a[n++] = glow; a[n++] = sh;
    a[n++] = x1; a[n++] = y1; a[n++] = h1; a[n++] = u1; a[n++] = v1; a[n++] = tex; a[n++] = s1; a[n++] = glow; a[n++] = sh;
    a[n++] = x3; a[n++] = y3; a[n++] = h3; a[n++] = u3; a[n++] = v3; a[n++] = tex; a[n++] = s3; a[n++] = glow; a[n++] = sh;
    list.length = n;
  }
  private quadTo(list: Floats, p: number[][], uv: number[][], tex: number, sway: number[], glow: number, sh: number): void {
    const a = p[0], b = p[1], c = p[2], d = p[3], t = uv[0], u = uv[1], v = uv[2], w = uv[3];
    this.q(list, a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2], t[0], t[1], u[0], u[1], v[0], v[1], w[0], w[1], tex, sway[0], sway[1], sway[2], sway[3], glow, sh);
  }

  /**
   * A card: the part of an atlas at (u, v), w by h pixels, standing where the flat game draws it with its top-left
   * corner at (x, y). `footY` is the line where it meets the ground: what is above it stands up, what is below
   * it lies on the ground. `atlas` is 0 or 1.
   */
  card(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, o: { sway?: number; glow?: number; lift?: number } = {}): void {
    const up = Math.max(0, Math.min(h, footY - y)), sway = o.sway ?? 0, glow = o.glow ?? 0, lift = o.lift ?? 0;
    const L = lift, x1 = x + w;
    if (up > 0) this.q(this.cards, x, footY, up + L, x1, footY, up + L, x, footY, L, x1, footY, L, u, v, u + w, v, u, v + up, u + w, v + up, atlas, sway, sway, 0, 0, glow, 0);
    if (up < h) this.q(this.cards, x, y + up, 0.4 + L, x1, y + up, 0.4 + L, x, y + h, 0.4 + L, x1, y + h, 0.4 + L, u, v + up, u + w, v + up, u, v + h, u + w, v + h, atlas, 0, 0, 0, 0, glow, 0);
  }

  /** The shadow a card throws on the ground: its standing part, laid over by the light. `strength` is 0 to 1. */
  shade(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, lean: number, reach: number, strength = 1): void {
    const up = Math.max(0, Math.min(h, footY - y));
    if (up <= 0) return;
    this.q(this.shadows, x + up * lean, footY + up * reach, 0, x + w + up * lean, footY + up * reach, 0, x, footY, 0, x + w, footY, 0, u, v, u + w, v, u, v + up, u + w, v + up, atlas, 0, 0, 0, 0, 0, strength);
  }

  /**
   * A flat piece of an atlas set anywhere on the stage: four corners (top left, top right, bottom left, bottom
   * right), each [x, y, h] with its [u, v]. Walls and roofs are made of these. `glow` is as for a card; below 0
   * darkens it (a wall turned from the light), above 1 lights it like a window. With `shadow` it throws one.
   * `sway` moves each corner in the wind, and `fade` (0 to 1) dissolves it. `id` (1 to 255) says which model it is part
   * of: the ink outlines each model against its neighbours.
   */
  panel(atlas: 0 | 1, p: number[][], uv: number[][], o: { glow?: number; shadow?: { lean: number; reach: number }; sway?: number[]; fade?: number; id?: number } = {}): void {
    this.quadTo(this.panels, p, uv, atlas + 4 * (o.id ?? 1), o.sway ?? STILL, o.glow ?? 0, o.fade ?? 0);
    const s = o.shadow;
    if (s) this.quadTo(this.shadows, p.map(q => [q[0] + q[2] * s.lean, q[1] + q[2] * s.reach, 0]), uv, atlas, STILL, 0, 1);
  }

  /**
   * One face of a model, without making anything: its corners `p` (each [x, y back, h]) set down at (ox, oy) and
   * raised by `lift`, wearing its `uv` moved by (du, dv). `glow`, `sway`, `fade` and `id` are as for `panel`; with
   * `shadow` it throws one, leaning by `lean` and `reach`.
   */
  face(p: number[][], uv: number[][], ox: number, oy: number, lift: number, du: number, dv: number, glow: number, sway: number[] | undefined, fade: number, id: number, shadow: boolean, lean: number, reach: number): void {
    const a = p[0], b = p[1], c = p[2], d = p[3], t = uv[0], u = uv[1], v = uv[2], w = uv[3], s = sway ?? STILL;
    const ax = ox + a[0], ay = oy - a[1], ah = a[2] + lift, bx = ox + b[0], by = oy - b[1], bh = b[2] + lift, cx = ox + c[0], cy = oy - c[1], ch = c[2] + lift, dx = ox + d[0], dy = oy - d[1], dh = d[2] + lift;
    const u0 = du + t[0], v0 = dv + t[1], u1 = du + u[0], v1 = dv + u[1], u2 = du + v[0], v2 = dv + v[1], u3 = du + w[0], v3 = dv + w[1];
    this.q(this.panels, ax, ay, ah, bx, by, bh, cx, cy, ch, dx, dy, dh, u0, v0, u1, v1, u2, v2, u3, v3, 4 * id, s[0], s[1], s[2], s[3], glow, fade);
    if (shadow) this.q(this.shadows, ax + ah * lean, ay + ah * reach, 0, bx + bh * lean, by + bh * reach, 0, cx + ch * lean, cy + ch * reach, 0, dx + dh * lean, dy + dh * reach, 0, u0, v0, u1, v1, u2, v2, u3, v3, 0, 0, 0, 0, 0, 0, 1);
  }

  /** The dark where something big meets the ground: a soft-edged patch over its footprint, from (x0, y0) to (x1, y1) on the map. */
  contact(x0: number, y0: number, x1: number, y1: number): void {
    this.q(this.shadows, x0, y0, 0, x1, y0, 0, x0, y1, 0, x1, y1, 0, -1, -1, 1, -1, -1, 1, 1, 1, 3, 0, 0, 0, 0, 0, 1);
  }

  /** A soft dark oval on the ground under something's feet. */
  blob(x: number, y: number, halfW: number): void {
    const rx = Math.max(8, halfW * 1.7), ry = Math.max(4.5, halfW * 0.9);
    this.q(this.shadows, x - rx, y - ry, 0, x + rx, y - ry, 0, x - rx, y + ry, 0, x + rx, y + ry, 0, -1, -1, 1, -1, -1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 1);
  }

  /** A light at a point: it lights the ground and the cards near it. */
  light(l: DioramaLight): void { this.lights.push(l); }

  /** A soft ball of light in the air (a lamp's halo, a firefly, a mote of dust): `size` is its radius in pixels. */
  glow(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    const l = this.glows; l.room(54);
    const a = l.a; let n = l.length;
    for (let k = 0; k < 6; k++) { const i = CORNERS[k]; a[n++] = x; a[n++] = y; a[n++] = h; a[n++] = i % 2 ? 1 : -1; a[n++] = i > 1 ? 1 : -1; a[n++] = size; a[n++] = r; a[n++] = g; a[n++] = b; }
    l.length = n;
  }

  /** Draw the frame onto the canvas. `overRect` is the part of the map the 'over' picture covers (three sheets, one under the other: lit ground, glowing ground, front). */
  end(look: DioramaLook, overRect: { x: number; y: number; w: number; h: number }, time: number, frontLift: number, focus: { x: number; y: number }): void {
    const gl = this.gl, canvas = gl.canvas as HTMLCanvasElement;
    this.resize(canvas.width, canvas.height);
    const scene = this.scene!, cam = this.cam;
    const area = this.texSize.ground ?? [1, 1];
    // the nearest lights win when there are too many
    const mx = cam.x + cam.viewW / 2, my = cam.y + cam.viewH / 2;
    const lights = this.lights.sort((a, b) => Math.hypot(a.x - mx, a.y - my) - a.radius - (Math.hypot(b.x - mx, b.y - my) - b.radius)).slice(0, 16);
    const lp = new Float32Array(64), lc = new Float32Array(48);
    lights.forEach((l, i) => { lp.set([l.x, l.y, l.h, l.radius], i * 4); lc.set([l.r, l.g, l.b], i * 3); });
    const bind = (unit: number, t: WebGLTexture | undefined): void => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t ?? null); };
    const common = (name: string): ((u: string) => WebGLUniformLocation | null) => {
      const u = this.use(name);
      gl.uniformMatrix4fv(u('uVP'), false, this.vp);
      gl.uniform2f(u('uStretch'), this.stretch[0], this.stretch[1]);
      gl.uniform1f(u('uTime'), time);
      gl.uniform4fv(u('uLightPos'), lp); gl.uniform3fv(u('uLightCol'), lc); gl.uniform1i(u('uLightN'), lights.length);
      gl.uniform3fv(u('uAmbient'), look.ambient); gl.uniform3fv(u('uFog'), look.fog);
      gl.uniform2f(u('uArea'), area[0], area[1]);
      gl.uniform4f(u('uOverRect'), overRect.x, overRect.y, overRect.w, overRect.h);
      gl.uniform2fv(u('uSize0'), this.texSize.atlas0 ?? [1, 1]); gl.uniform2fv(u('uSize1'), this.texSize.atlas1 ?? [1, 1]);
      gl.uniform1i(u('uAtlas0'), 0); gl.uniform1i(u('uAtlas1'), 1); gl.uniform1i(u('uGround'), 2); gl.uniform1i(u('uOver'), 3); gl.uniform1i(u('uShadow'), 4); gl.uniform1i(u('uWater'), 5);
      return u;
    };
    bind(0, this.tex.atlas0); bind(1, this.tex.atlas1); bind(2, this.tex.ground); bind(3, this.tex.over); bind(5, this.tex.water);
    const drawWorld = (data: Floats): void => {
      gl.bindVertexArray(this.worldVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.worldBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.view, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, data.length / FLOATS);
    };
    const pass = (t: Target | null, name: string, src: WebGLTexture): ((u: string) => WebGLUniformLocation | null) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t ? t.fb : null);
      gl.viewport(0, 0, t ? t.w : this.w, t ? t.h : this.h);
      const u = this.use(name);
      bind(0, src); gl.uniform1i(u('uTex'), 0);
      gl.bindVertexArray(this.quad);
      return u;
    };
    const fill = (): void => gl.drawArrays(gl.TRIANGLES, 0, 6);
    const blur = (a: Target, b: Target, step: number): void => {
      gl.uniform2f(pass(b, 'blur', a.tex)('uDir'), step / a.w, 0); fill();
      gl.uniform2f(pass(a, 'blur', b.tex)('uDir'), 0, step / a.h); fill();
    };
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

    // 1. the shadows, seen from the camera, into a picture of their own, then softened
    const [s0, s1] = this.shadow;
    gl.bindFramebuffer(gl.FRAMEBUFFER, s0.fb); gl.viewport(0, 0, s0.w, s0.h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.shadows.length) {
      common('shadow');
      gl.enable(gl.BLEND); gl.blendEquation(gl.MAX); gl.blendFunc(gl.ONE, gl.ONE);
      drawWorld(this.shadows);
      gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND);
      blur(s0, s1, 1.0);
      bind(0, this.tex.atlas0);
    }

    // 2. the stage
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fb); gl.viewport(0, 0, scene.w, scene.h);
    gl.clearColor(look.fog[0], look.fog[1], look.fog[2], 1); gl.clearDepth(1);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    let u = common('ground');
    bind(4, s0.tex);
    gl.uniform2f(u('uRes'), scene.w, scene.h);
    gl.uniform4f(u('uShadowTint'), look.shadowTint[0], look.shadowTint[1], look.shadowTint[2], look.shadowAlpha);
    gl.uniform1f(u('uVoid'), look.void ? 1 : 0);
    const G = 2600, gx0 = mx - G, gx1 = mx + G, gy0 = my - G, gy1 = my + G / 2;
    const ground = this.one; ground.length = 0;
    this.quadTo(ground, [[gx0, gy0, 0], [gx1, gy0, 0], [gx0, gy1, 0], [gx1, gy1, 0]], [[0, 0], [0, 0], [0, 0], [0, 0]], 0, STILL, 0, 0);
    // the ground is pushed a hair back, so a model's face lying on it (a room's floor) always wins and never flickers with it
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 4);
    drawWorld(ground);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    // the models first; the depth of the ground and the models alone is kept aside, because only they get an inked
    // edge at the end. Sprites (characters, lamp posts) come with their own drawn outline and are left as they are
    if (this.panels.length) {
      common('card');
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      drawWorld(this.panels);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.inkFb);
    gl.clearColor(0.5, 0.5, 1, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    u = common('id');
    gl.uniform1f(u('uPlain'), 0);
    if (this.panels.length) gl.drawArrays(gl.TRIANGLES, 0, this.panels.length / FLOATS); // still in the buffer
    gl.uniform1f(u('uPlain'), 1);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    drawWorld(ground);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, scene.fb);
    if (this.cards.length) {
      common('card');
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      drawWorld(this.cards);
    }
    // what plays over the stage lies on a sheet a little above the ground, in front of everything
    u = common('front');
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const r = overRect, front = this.one, L = frontLift; front.length = 0;
    this.quadTo(front, [[r.x, r.y + L, L], [r.x + r.w, r.y + L, L], [r.x, r.y + r.h + L, L], [r.x + r.w, r.y + r.h + L, L]],
      [[0, 2 * r.h], [r.w, 2 * r.h], [0, 3 * r.h], [r.w, 3 * r.h]], 0, STILL, 0, 0);
    drawWorld(front);
    if (this.glows.length) {
      u = this.use('glow');
      gl.uniformMatrix4fv(u('uVP'), false, this.vp);
      gl.uniform2f(u('uStretch'), this.stretch[0], this.stretch[1]);
      gl.uniform3f(u('uRight'), 1, 0, 0); gl.uniform3f(u('uUp'), this.up[0], this.up[1], this.up[2]);
      gl.enable(gl.DEPTH_TEST); gl.depthMask(false); gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindVertexArray(this.glowVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.glowBuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.glows.view, gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, this.glows.length / 9);
      gl.depthMask(true);
    }
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);

    // 3. soft copies: one for what is out of focus, one of only the bright parts for the bloom
    const [h0, h1] = this.half, [q0, q1] = this.quarter;
    pass(h0, 'copy', scene.tex); fill();
    blur(h0, h1, 1.2);
    gl.uniform1f(pass(q0, 'bright', h0.tex)('uCut'), 0.78); fill();
    blur(q0, q1, 1.0); blur(q0, q1, 2.2);

    // 4. put it together on the screen
    u = pass(null, 'final', scene.tex);
    bind(1, h0.tex); bind(2, q0.tex); bind(3, scene.depth); bind(4, scene.inkDepth); bind(5, scene.inkId);
    gl.uniform1i(u('uScene'), 0); gl.uniform1i(u('uBlur'), 1); gl.uniform1i(u('uBloom'), 2); gl.uniform1i(u('uDepth'), 3); gl.uniform1i(u('uInkDepth'), 4); gl.uniform1i(u('uInkId'), 5);
    gl.uniform2f(u('uNearFar'), this.near, this.far);
    gl.uniform2f(u('uPx'), 1 / cam.viewW, 1 / cam.viewH);
    gl.uniform4f(u('uInk'), 0.17, 0.14, 0.24, 1); // the line: this shade of the colour it outlines, and how solid
    gl.uniform3f(u('uFocus'), this.vp[3] * focus.x + this.vp[11] * focus.y * this.stretch[0] + this.vp[15], look.dofRange, look.dofFall);
    gl.uniform1f(u('uBloomK'), look.bloom); gl.uniform1f(u('uTime'), time);
    gl.uniform4fv(u('uShaft'), look.shaft); gl.uniform1f(u('uVignette'), look.vignette);
    fill();
    gl.bindVertexArray(null);
  }
}
