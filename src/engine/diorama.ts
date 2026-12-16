// The diorama: the stage that shows a flat pixel-art map as a small lit 3D scene (the "HD-2D" look), drawn with
// Three.js. The ground is a plane seen from a camera that looks down at an angle, everything standing on it is an
// upright card or a model's faces, and the picture then goes through light, shadow, ink, depth of field and bloom.
// It knows nothing of the game: a scene hands it pictures (canvases), cards, faces, lights and glows each frame
// (src/scenes/hdView.ts does that).
//
// Places are given in MAP pixels: (x, y) on the ground as the flat game has them, and h pixels above the ground.
// The stage is stretched so that at the middle of the screen one map pixel along the ground and one pixel of
// height both cover one game pixel, exactly as in the flat game; away from the middle, perspective takes over.
//
// Three.js owns the graphics card here: the renderer, the camera, the render targets, textures, buffers and every
// draw call. The look itself is the stage's own shaders (below), run as Three.js raw shader materials.
import {
  AddEquation, Box2, BufferGeometry, Camera, Color, ColorManagement, CustomBlending, DataTexture, DepthTexture, DoubleSide,
  DynamicDrawUsage, GLSL3, StaticDrawUsage, HalfFloatType, InterleavedBuffer, InterleavedBufferAttribute, LessEqualDepth,
  LinearFilter, LinearSRGBColorSpace, Matrix4, MaxEquation, Mesh, NearestFilter, NoBlending, OneFactor, OneMinusSrcAlphaFactor,
  Plane, PerspectiveCamera, PlaneGeometry, Ray, RawShaderMaterial, RedFormat, Texture, UnsignedByteType, UnsignedIntType,
  Vector2, Vector3, WebGLRenderer, WebGLRenderTarget, type IUniform, type TextureDataType,
} from 'three';

/**
 * The sun's shadow map: SUN by SUN texels over the part of the map the screen sees, each holding a height from
 * SUN_LO to SUN_LO + SUN_SPAN map pixels. SUN_REACH is the tallest a thing is reckoned to be, for the margin the
 * map needs round the screen (a tall thing's shadow, and the light on its top, lands that far off its foot).
 */
const SUN = 1024, SUN_LO = -32, SUN_SPAN = 1056, SUN_REACH = 256;

const VERT_FULL = `in vec3 position; out vec2 vUV;
void main(){ vUV = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = `precision highp float;
uniform vec4 uLightPos[16];
uniform vec3 uLightCol[16];
uniform int uLightN;
uniform vec3 uAmbient;
uniform vec3 uFog;
uniform vec2 uArea;
uniform float uTime;
uniform vec4 uShadowTint;
uniform mat4 uSun; uniform sampler2D uSunMap; uniform vec2 uSunTexel; uniform float uSunOn;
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
// the sun's shadow map (see SUN_LO): one texel says how high the topmost thing the sun meets there is, and which thing
// it is. A point is in shadow when something higher stands between it and the sun, unless that is the point's own
// model or card (so nothing shadows itself, and a wall facing away from the sun is not dark all over).
float sunAt(vec2 uv, float h, float self){
  vec4 t = texture(uSunMap, uv);
  float top = ${SUN_LO.toFixed(1)} + (t.r * 65280.0 + t.g * 255.0) / 65535.0 * ${SUN_SPAN.toFixed(1)};
  float id = floor(t.b * 255.0 + 0.5) * 256.0 + floor(t.a * 255.0 + 0.5);
  return top > h + 1.5 && abs(id - self) > 0.5 ? 1.0 : 0.0;
}
// how much of the sun a point of the map (x, y, h) is hidden from, 0 to 1, softened over one texel; self is its own shadow id
float sunShade(vec3 p, float self){
  if (uSunOn < 0.5) return 0.0;
  vec2 uv = (uSun * vec4(p, 1.0)).xy * 0.5 + 0.5;
  if (uv.x <= 0.0 || uv.x >= 1.0 || uv.y <= 0.0 || uv.y >= 1.0) return 0.0;
  vec2 t = uv / uSunTexel - 0.5, f = fract(t), b = (floor(t) + 0.5) * uSunTexel;
  float a = sunAt(b, p.z, self), c = sunAt(b + vec2(uSunTexel.x, 0.0), p.z, self);
  float d = sunAt(b + vec2(0.0, uSunTexel.y), p.z, self), e = sunAt(b + uSunTexel, p.z, self);
  return mix(mix(a, c, f.x), mix(d, e, f.x), f.y);
}
float outside(vec2 m){ return max(max(-m.x, m.x - uArea.x), max(-m.y, m.y - uArea.y)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

// Everything on the stage is given in map pixels (x, y, h); the mesh's own matrix (`STRETCH`) turns that into the
// scene's space, so the shaders keep working in map pixels.
const VERT_WORLD = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix; uniform float uTime;
in vec3 position; in vec2 aUV; in vec4 aMisc;
out vec3 vMap; out vec2 vUV; out vec4 vMisc;
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  vMap = p; vUV = aUV; vMisc = aMisc;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}`;

const FRAG_GROUND = COMMON + `
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uGround; uniform sampler2D uOver; uniform sampler2D uShadow; uniform sampler2D uWater;
uniform vec4 uOverRect; uniform vec2 uRes; uniform float uVoid;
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
  // the sun's shadow and the soft dark under things' feet, from the camera's own softened picture of them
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
  // in the sun's shadow unless it is its own (vMisc.x is its atlas plus 4 times its shadow id)
  float sh = sunShade(vMap, floor(floor(vMisc.x + 0.5) / 4.0));
  vec3 light = uAmbient * mix(vec3(1.0), uShadowTint.rgb, sh * uShadowTint.a) + pointLights(vMap);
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

/** The soft dark where things meet the ground: a patch over a footprint, or an oval under feet. */
const FRAG_SHADOW = `precision highp float;
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
out vec4 o;
void main(){
  float s;
  if (vMisc.x > 2.5) { vec2 d = abs(vUV); s = (1.0 - smoothstep(0.7, 1.0, d.x)) * (1.0 - smoothstep(0.55, 1.0, d.y)) * 0.8; } // the dark under something's whole footprint
  else { float d = length(vUV); s = smoothstep(1.0, 0.3, d) * 0.9; }
  o = vec4(s);
}`;

/** The sun's shadow on the ground plane, into the picture of the ground's shadows (which is then softened). */
const FRAG_SUN_GROUND = COMMON + `
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
out vec4 o;
void main(){ o = vec4(sunShade(vec3(vMap.xy, 0.0), 0.0)); }`;

/**
 * The sun's shadow map: everything that throws a shadow, seen along the sun's light (`uSun`). Each texel keeps the
 * height of the topmost thing there (16 bits, red and green) and its shadow id (16 bits, blue and alpha); the depth
 * test keeps the topmost. Cut out by the picture's own alpha, and swaying as the thing does.
 */
const VERT_SUN = `uniform mat4 uSun; uniform float uTime;
in vec3 position; in vec2 aUV; in vec4 aMisc;
out vec3 vMap; out vec2 vUV; out vec4 vMisc;
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  vMap = p; vUV = aUV; vMisc = aMisc;
  gl_Position = uSun * vec4(p, 1.0);
}`;
const FRAG_SUN = `precision highp float;
in vec3 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
out vec4 o;
void main(){
  float tex = floor(vMisc.x + 0.5), id = floor(tex / 4.0);
  vec4 t = mod(tex, 4.0) < 0.5 ? texture(uAtlas0, (floor(vUV) + 0.5) / uSize0) : texture(uAtlas1, (floor(vUV) + 0.5) / uSize1);
  if (t.a < 0.5) discard;
  float q = floor(clamp((vMap.z - ${SUN_LO.toFixed(1)}) / ${SUN_SPAN.toFixed(1)}, 0.0, 1.0) * 65535.0 + 0.5);
  o = vec4(floor(q / 256.0), mod(q, 256.0), floor(id / 256.0), mod(id, 256.0)) / 255.0;
}`;

// a glow faces the camera: its corners are spread in the camera's own space
const VERT_GLOW = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
in vec3 position; in vec3 aCorner; in vec3 aCol;
out vec2 vC; out vec3 vCol;
void main(){
  vC = aCorner.xy; vCol = aCol;
  vec4 v = modelViewMatrix * vec4(position, 1.0);
  v.xy += aCorner.xy * aCorner.z;
  gl_Position = projectionMatrix * v;
}`;
const FRAG_GLOW = `precision highp float;
in vec2 vC; in vec3 vCol; out vec4 o;
void main(){ float a = max(0.0, 1.0 - length(vC)); o = vec4(vCol * a * a, 0.0); }`;

const FRAG_COPY = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; out vec4 o;
void main(){ o = texture(uTex, vUV); }`;

const FRAG_BLUR = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){
  vec4 c = texture(uTex, vUV) * 0.227;
  c += (texture(uTex, vUV + uDir * 1.385) + texture(uTex, vUV - uDir * 1.385)) * 0.316;
  c += (texture(uTex, vUV + uDir * 3.231) + texture(uTex, vUV - uDir * 3.231)) * 0.0703;
  o = c;
}`;

const FRAG_BRIGHT = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform float uCut; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUV).rgb;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uCut, uCut + 0.35, l), 1.0);
}`;

const FRAG_FINAL = `precision highp float;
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

const TH = PITCH * Math.PI / 180, SIN = Math.sin(TH), COS = Math.cos(TH);
/** From map pixels (x, y, h) to the scene's space: x stays, h goes up and y goes back, each stretched (see the top). */
const STRETCH = new Matrix4().set(1, 0, 0, 0, 0, 0, 1 / COS, 0, 0, 1 / SIN, 0, 0, 0, 0, 0, 1);
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

const CORNERS = [0, 1, 2, 2, 1, 3], STILL = [0, 0, 0, 0];
const FLOATS = 9; // x, y, h, u, v, tex, sway, emissive, shadow strength
const WORLD: Array<[string, number, number]> = [['position', 3, 0], ['aUV', 2, 3], ['aMisc', 4, 5]];

/**
 * A list of corners for the graphics card that is filled anew each frame without making anything new, and the
 * Three.js meshes that draw it (one for each material it is drawn with). Only the part filled this frame is sent.
 */
class Batch {
  a: Float32Array; length = 0;
  private geo!: BufferGeometry; private buf!: InterleavedBuffer;
  readonly meshes: Mesh[];
  /** Filled and sent only now and then (still scenery), not anew each frame. */
  dirty = false;
  constructor(private stride: number, private attrs: Array<[string, number, number]>, size: number, mats: RawShaderMaterial[], readonly kept = false) {
    this.a = new Float32Array(size);
    this.build();
    this.meshes = mats.map(m => {
      const mesh = new Mesh(this.geo, m);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrix.copy(STRETCH); mesh.matrixWorldNeedsUpdate = true;
      return mesh;
    });
  }
  private build(): void {
    this.buf = new InterleavedBuffer(this.a, this.stride).setUsage(this.kept ? StaticDrawUsage : DynamicDrawUsage);
    this.geo = new BufferGeometry();
    for (const [name, size, at] of this.attrs) this.geo.setAttribute(name, new InterleavedBufferAttribute(this.buf, size, at));
  }
  /** Make room for `n` more numbers. A buffer on the graphics card cannot grow, so a bigger list gets a new one. */
  room(n: number): void {
    if (this.length + n <= this.a.length) return;
    const b = new Float32Array(Math.max(this.a.length * 2, this.length + n));
    b.set(this.a.subarray(0, this.length)); this.a = b;
    this.geo.dispose(); this.build();
    for (const m of this.meshes) m.geometry = this.geo;
  }
  /** Send what was filled this frame, and draw only that. */
  sync(): void {
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.length); this.buf.needsUpdate = true;
    this.geo.setDrawRange(0, this.length / this.stride);
  }
}

type Uniforms = Record<string, IUniform>;
const PREMULT = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
const DEPTH = { depthTest: true, depthWrite: true, depthFunc: LessEqualDepth };
/** The ground is pushed a hair back, so a model's face lying on it (a room's floor) always wins and never flickers with it. */
const BEHIND = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 };

function shader(vertexShader: string, fragmentShader: string, uniforms: Uniforms, o: Record<string, unknown> = {}): RawShaderMaterial {
  return new RawShaderMaterial({ vertexShader, fragmentShader, uniforms, glslVersion: GLSL3, side: DoubleSide, depthTest: false, depthWrite: false, blending: NoBlending, ...o });
}

/** A picture for the stage: pixel art, so no mipmaps; sent as it is drawn (no flip), with its alpha multiplied in. */
function pixels<T extends Texture>(t: T, premultiply = true): T {
  t.flipY = false; t.premultiplyAlpha = premultiply; t.generateMipmaps = false;
  t.minFilter = LinearFilter; t.magFilter = LinearFilter;
  return t;
}

interface Targets {
  scene: WebGLRenderTarget; ink: WebGLRenderTarget;
  half: [WebGLRenderTarget, WebGLRenderTarget]; quarter: [WebGLRenderTarget, WebGLRenderTarget]; shadow: [WebGLRenderTarget, WebGLRenderTarget];
}

/** Which shader texture each named picture is. */
const SLOT: Record<string, string> = { atlas0: 'uAtlas0', atlas1: 'uAtlas1', ground: 'uGround', over: 'uOver', water: 'uWater' };

export class Diorama {
  private readonly r: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 2);
  /** The camera for passes that fill the screen: their shader ignores it. */
  private readonly flat = new Camera();
  /** Uniforms every stage material shares, so they are set once a frame. */
  private readonly u: Uniforms;
  private readonly m: Record<'ground' | 'card' | 'id' | 'idGround' | 'front' | 'shadow' | 'sun' | 'sunGround' | 'glow' | 'copy' | 'blur' | 'bright' | 'final', RawShaderMaterial>;
  private readonly post: Mesh;
  private tex: Record<string, Texture> = {};
  private src: Record<string, Texture> = {};
  private texSize: Record<string, [number, number]> = {};
  private targets: Targets | null = null;
  private hdr: boolean;
  private w = 0; private h = 0;
  // this frame
  private cards: Batch; private panels: Batch; private shadows: Batch; private casters: Batch; private glows: Batch; private groundB: Batch; private frontB: Batch;
  // the still scenery (see `record`): filled once and drawn every frame until it changes
  private stillCards: Batch; private stillPanels: Batch; private stillShadows: Batch; private stillCasters: Batch;
  // where cards, model faces and shadows go now: this frame's lists, or the still scenery's while it is recorded
  private toCards: Batch; private toPanels: Batch; private toShadows: Batch; private toCasters: Batch;
  /** Who recorded the still scenery now held, and what it was of: the scene that drew it compares this to know whether it is still right. */
  scenery: unknown = null;
  /**
   * The shadow id of the card made last: cards count from 256 up, after the models' 1 to 255. The still scenery's
   * cards take theirs when it is recorded, and each frame's cards count on from the last of those (`stillTop`).
   */
  private cardId = 255; private stillTop = 255;
  /** Bytes of pictures sent to the graphics card since the stage was made (`info.sent`): the frame timer and `npm run perf` show it a frame. */
  private sentBytes = 0;
  /** The sun's shadow map (see SUN) and the matrix that takes map pixels onto it. */
  private readonly sunT: WebGLRenderTarget; private readonly sunM = new Matrix4();
  private lights: DioramaLight[] = [];
  private cam: Cam = { x: 0, y: 0, viewW: 640, viewH: 384 };
  private lp = new Float32Array(64); private lc = new Float32Array(48);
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
    const v2 = (): IUniform => ({ value: new Vector2(1, 1) }), v3 = (): IUniform => ({ value: new Vector3() }), v4 = (): IUniform => ({ value: [0, 0, 0, 0] });
    const u: Uniforms = this.u = {
      uTime: { value: 0 }, uLightPos: { value: this.lp }, uLightCol: { value: this.lc }, uLightN: { value: 0 },
      uAmbient: v3(), uFog: v3(), uArea: v2(), uOverRect: v4(), uSize0: v2(), uSize1: v2(),
      uAtlas0: { value: null }, uAtlas1: { value: null }, uGround: { value: null }, uOver: { value: null }, uShadow: { value: null }, uWater: { value: null },
      uShadowTint: v4(), uSun: { value: this.sunM }, uSunMap: { value: null }, uSunTexel: { value: new Vector2(1 / SUN, 1 / SUN) }, uSunOn: { value: 0 },
    };
    this.sunT = new WebGLRenderTarget(SUN, SUN, { type: UnsignedByteType, depthBuffer: true, stencilBuffer: false, generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter });
    u.uSunMap.value = this.sunT.texture;
    const tex = (): IUniform => ({ value: null });
    this.m = {
      ground: shader(VERT_WORLD, FRAG_GROUND, { ...u, uRes: v2(), uVoid: { value: 0 } }, { ...DEPTH, ...BEHIND }),
      card: shader(VERT_WORLD, FRAG_CARD, u, { ...DEPTH, ...PREMULT }),
      id: shader(VERT_WORLD, FRAG_ID, { ...u, uPlain: { value: 0 } }, DEPTH),
      idGround: shader(VERT_WORLD, FRAG_ID, { ...u, uPlain: { value: 1 } }, { ...DEPTH, ...BEHIND }),
      front: shader(VERT_WORLD, FRAG_FRONT, u, PREMULT),
      // shadows overlap without getting darker: the darkest wins
      shadow: shader(VERT_WORLD, FRAG_SHADOW, u, { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor }),
      // the sun's shadow map: the topmost thing wins
      sun: shader(VERT_SUN, FRAG_SUN, u, DEPTH),
      sunGround: shader(VERT_WORLD, FRAG_SUN_GROUND, u, { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor }),
      glow: shader(VERT_GLOW, FRAG_GLOW, {}, { depthTest: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }),
      copy: shader(VERT_FULL, FRAG_COPY, { uTex: tex() }),
      blur: shader(VERT_FULL, FRAG_BLUR, { uTex: tex(), uDir: v2() }),
      bright: shader(VERT_FULL, FRAG_BRIGHT, { uTex: tex(), uCut: { value: 0.78 } }),
      final: shader(VERT_FULL, FRAG_FINAL, {
        uTex: tex(), uScene: tex(), uBlur: tex(), uBloom: tex(), uDepth: tex(), uInkDepth: tex(), uInkId: tex(),
        uNearFar: v2(), uPx: v2(), uInk: { value: [0.17, 0.14, 0.24, 1] }, uFocus: v3(), uBloomK: { value: 0 }, uTime: { value: 0 }, uShaft: v4(), uVignette: { value: 0 },
      }),
    };
    const m = this.m;
    this.cards = new Batch(FLOATS, WORLD, 1 << 15, [m.card]);
    // a model's faces are drawn twice: in colour, and into the ink's own picture
    this.panels = new Batch(FLOATS, WORLD, 1 << 17, [m.card, m.id]);
    this.shadows = new Batch(FLOATS, WORLD, 1 << 12, [m.shadow]);
    this.casters = new Batch(FLOATS, WORLD, 1 << 16, [m.sun]);
    this.groundB = new Batch(FLOATS, WORLD, 6 * FLOATS, [m.ground, m.idGround, m.sunGround]);
    this.frontB = new Batch(FLOATS, WORLD, 6 * FLOATS, [m.front]);
    this.glows = new Batch(9, [['position', 3, 0], ['aCorner', 3, 3], ['aCol', 3, 6]], 1 << 12, [m.glow]);
    this.stillCards = new Batch(FLOATS, WORLD, 1 << 14, [m.card], true);
    this.stillPanels = new Batch(FLOATS, WORLD, 1 << 18, [m.card, m.id], true);
    this.stillShadows = new Batch(FLOATS, WORLD, 1 << 12, [m.shadow], true);
    this.stillCasters = new Batch(FLOATS, WORLD, 1 << 18, [m.sun], true);
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    this.post = new Mesh(new PlaneGeometry(2, 2), m.copy);
    this.post.frustumCulled = false;
    // a shader that does not build means no stage (main.ts says so)
    let bad = '';
    r.debug.onShaderError = (gl, program, vs, fs) => { bad = `${gl.getShaderInfoLog(vs) ?? ''} ${gl.getShaderInfoLog(fs) ?? ''} ${gl.getProgramInfoLog(program) ?? ''}`.trim() || 'link failed'; };
    for (const mat of Object.values(m)) {
      this.post.material = mat;
      r.compile(this.post, this.camera);
      (r.properties.get(mat) as { currentProgram?: { getUniforms(): unknown } }).currentProgram?.getUniforms();
      if (bad) throw new Error(`shader: ${bad}`);
    }
    this.post.material = m.copy;
  }

  /** Hand over a picture (a canvas or image) under a name: 'ground', 'over', 'atlas0', 'atlas1'. Pixel art, so no mipmaps. With `rows`, only that many rows (starting at row `from`) are sent when the picture's size has not changed, and with `cols` only that many columns of them (starting at `left`). */
  picture(name: string, src: TexImageSource, w: number, h: number, rows = h, from = 0, cols = w, left = 0): void {
    let t = this.tex[name];
    const had = this.texSize[name], same = !!t && had[0] === w && had[1] === h;
    if (same && t.image === src && (rows < h || cols < w)) {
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
    if (!same) {
      // a texture keeps the size it was made with: a new size needs a new one
      t?.dispose();
      t = this.tex[name] = pixels(new Texture(src));
      this.texSize[name] = [w, h];
      this.u[SLOT[name]].value = t;
      if (name === 'atlas0') (this.u.uSize0.value as Vector2).set(w, h);
      if (name === 'atlas1') (this.u.uSize1.value as Vector2).set(w, h);
      if (name === 'ground') (this.u.uArea.value as Vector2).set(w, h);
    }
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
    this.u[SLOT[name]].value = t;
  }

  /** Size the stage's own pictures for a canvas of w by h real pixels. */
  private resize(w: number, h: number): void {
    if (w === this.w && h === this.h && this.targets) return;
    this.w = w; this.h = h;
    this.r.setSize(w, h, false);
    const old = this.targets;
    if (old) for (const t of [old.scene, old.ink, ...old.half, ...old.quarter, ...old.shadow]) t.dispose();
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
    };
  }

  /** Start a frame: where the flat game's camera is (its top-left corner and size in game pixels). */
  begin(cam: Cam): void {
    this.cam = cam;
    this.cards.length = this.panels.length = this.shadows.length = this.casters.length = this.glows.length = this.lights.length = 0;
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    this.cardId = this.stillTop;
    const f = 1 / Math.tan(FOV * Math.PI / 360), D = cam.viewH / 2 * f, c = this.camera;
    c.near = D * 0.3; c.far = D * 4.5; c.aspect = cam.viewW / cam.viewH;
    c.updateProjectionMatrix();
    // the camera stands D back from the middle of the view and looks down at it, PITCH degrees below level
    const tx = cam.x + cam.viewW / 2, tz = (cam.y + cam.viewH / 2) / SIN;
    c.position.set(tx, D * SIN, tz + D * COS);
    c.lookAt(tx, 0, tz);
    c.updateMatrixWorld();
  }

  /** Where a point of the map lands on the screen, in game pixels (the middle of the screen is where the flat game puts it). */
  project(x: number, y: number, h = 0): { x: number; y: number } {
    const p = this.v.set(x, h / COS, y / SIN).project(this.camera);
    return { x: (p.x * 0.5 + 0.5) * this.cam.viewW, y: (0.5 - p.y * 0.5) * this.cam.viewH };
  }

  /** The point of the ground under a point of the screen (game pixels), or null above the horizon. */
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
    const c = this.stillCards, p = this.stillPanels, s = this.stillShadows, k = this.stillCasters, before = this.cardId;
    c.length = p.length = s.length = k.length = 0;
    this.toCards = c; this.toPanels = p; this.toShadows = s; this.toCasters = k;
    this.cardId = 255;
    try { draw(); } finally {
      this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
      this.stillTop = this.cardId; this.cardId = Math.max(before, this.stillTop);
    }
    c.dirty = p.dirty = s.dirty = k.dirty = true;
    this.scenery = owner;
  }

  /** One quad into a list of corners, from plain numbers: nothing is made on the way, so a frame of thousands leaves no garbage. Corners are top left, top right, bottom left, bottom right. */
  private q(list: Batch, x0: number, y0: number, h0: number, x1: number, y1: number, h1: number, x2: number, y2: number, h2: number, x3: number, y3: number, h3: number,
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
  private quadTo(list: Batch, p: number[][], uv: number[][], tex: number, sway: number[], glow: number, sh: number): void {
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
    const L = lift, x1 = x + w, tex = atlas + 4 * ++this.cardId;
    if (up > 0) this.q(this.toCards, x, footY, up + L, x1, footY, up + L, x, footY, L, x1, footY, L, u, v, u + w, v, u, v + up, u + w, v + up, tex, sway, sway, 0, 0, glow, 0);
    if (up < h) this.q(this.toCards, x, y + up, 0.4 + L, x1, y + up, 0.4 + L, x, y + h, 0.4 + L, x1, y + h, 0.4 + L, u, v + up, u + w, v + up, u, v + h, u + w, v + h, tex, 0, 0, 0, 0, glow, 0);
  }

  /**
   * The shadow the card made last throws: the part of an atlas at (u, v) (its own picture, or one without its health
   * bar) standing just where the card stands, for the sun's shadow map. It shadows the ground, models and other cards,
   * never the card itself.
   */
  shade(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, o: { sway?: number; lift?: number } = {}): void {
    const up = Math.max(0, Math.min(h, footY - y)), sway = o.sway ?? 0, L = o.lift ?? 0;
    if (up <= 0) return;
    this.q(this.toCasters, x, footY, up + L, x + w, footY, up + L, x, footY, L, x + w, footY, L, u, v, u + w, v, u, v + up, u + w, v + up, atlas + 4 * this.cardId, sway, sway, 0, 0, 0, 0);
  }

  /**
   * A flat piece of an atlas set anywhere on the stage: four corners (top left, top right, bottom left, bottom
   * right), each [x, y, h] with its [u, v]. Walls and roofs are made of these. `glow` is as for a card; below 0
   * darkens it (a wall turned from the light), above 1 lights it like a window. With `shadow` it throws one.
   * `sway` moves each corner in the wind, and `fade` (0 to 1) dissolves it. `id` (1 to 255) says which model it is part
   * of: the ink outlines each model against its neighbours.
   */
  panel(atlas: 0 | 1, p: number[][], uv: number[][], o: { glow?: number; shadow?: boolean; sway?: number[]; fade?: number; id?: number } = {}): void {
    const tex = atlas + 4 * (o.id ?? 1), sway = o.sway ?? STILL;
    this.quadTo(this.toPanels, p, uv, tex, sway, o.glow ?? 0, o.fade ?? 0);
    if (o.shadow) this.quadTo(this.toCasters, p, uv, tex, sway, 0, 0);
  }

  /**
   * One face of a model, without making anything: its corners `p` (each [x, y back, h]) set down at (ox, oy) and
   * raised by `lift`, wearing its `uv` moved by (du, dv). `glow`, `sway`, `fade` and `id` are as for `panel`; with
   * `shadow` it goes on the sun's shadow map too.
   */
  face(p: number[][], uv: number[][], ox: number, oy: number, lift: number, du: number, dv: number, glow: number, sway: number[] | undefined, fade: number, id: number, shadow: boolean): void {
    const a = p[0], b = p[1], c = p[2], d = p[3], t = uv[0], u = uv[1], v = uv[2], w = uv[3], s = sway ?? STILL;
    const ax = ox + a[0], ay = oy - a[1], ah = a[2] + lift, bx = ox + b[0], by = oy - b[1], bh = b[2] + lift, cx = ox + c[0], cy = oy - c[1], ch = c[2] + lift, dx = ox + d[0], dy = oy - d[1], dh = d[2] + lift;
    const u0 = du + t[0], v0 = dv + t[1], u1 = du + u[0], v1 = dv + u[1], u2 = du + v[0], v2 = dv + v[1], u3 = du + w[0], v3 = dv + w[1];
    this.q(this.toPanels, ax, ay, ah, bx, by, bh, cx, cy, ch, dx, dy, dh, u0, v0, u1, v1, u2, v2, u3, v3, 4 * id, s[0], s[1], s[2], s[3], glow, fade);
    if (shadow) this.q(this.toCasters, ax, ay, ah, bx, by, bh, cx, cy, ch, dx, dy, dh, u0, v0, u1, v1, u2, v2, u3, v3, 4 * id, s[0], s[1], s[2], s[3], 0, 0);
  }

  /** The dark where something big meets the ground: a soft-edged patch over its footprint, from (x0, y0) to (x1, y1) on the map. */
  contact(x0: number, y0: number, x1: number, y1: number): void {
    this.q(this.toShadows, x0, y0, 0, x1, y0, 0, x0, y1, 0, x1, y1, 0, -1, -1, 1, -1, -1, 1, 1, 1, 3, 0, 0, 0, 0, 0, 1);
  }

  /** A soft dark oval on the ground under something's feet. */
  blob(x: number, y: number, halfW: number): void {
    const rx = Math.max(8, halfW * 1.7), ry = Math.max(4.5, halfW * 0.9);
    this.q(this.toShadows, x - rx, y - ry, 0, x + rx, y - ry, 0, x - rx, y + ry, 0, x + rx, y + ry, 0, -1, -1, 1, -1, -1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 1);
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

  /** Fill the screen from `src` with a pass's material, into `t` (the canvas when null). */
  private pass(t: WebGLRenderTarget | null, m: RawShaderMaterial, src: Texture): void {
    m.uniforms.uTex.value = src;
    this.post.material = m;
    this.r.setRenderTarget(t);
    this.r.render(this.post, this.flat);
  }
  private blur(a: WebGLRenderTarget, b: WebGLRenderTarget, step: number): void {
    const m = this.m.blur, dir = m.uniforms.uDir.value as Vector2;
    dir.set(step / a.width, 0); this.pass(b, m, a.texture);
    dir.set(0, step / a.height); this.pass(a, m, b.texture);
  }
  /** Draw a list, if anything is on it, into the target already set. */
  private draw(b: Batch, mesh = 0): void {
    if (!b.length) return;
    if (mesh === 0 && b !== this.groundB && (!b.kept || b.dirty)) { b.sync(); b.dirty = false; }
    this.r.render(b.meshes[mesh], this.camera);
  }

  /** What the graphics card did for the last frame: draw calls and triangles, and the textures and buffers it holds. */
  get info(): { calls: number; triangles: number; textures: number; geometries: number; sent: number } {
    const i = this.r.info;
    return { calls: i.render.calls, triangles: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, sent: this.sentBytes };
  }

  /**
   * Point the sun's shadow map: a point (x, y, h) of the map lands on it where its shadow falls on the ground,
   * (x + h * lean, y + h * reach), and the higher the point the nearer the sun. It covers the part of the map the
   * screen sees (`rect`) with room round it for tall things, in texels of a fixed size for each size of screen, and
   * moves only by whole texels, so shadow edges do not crawl as the camera moves.
   */
  private aimSun(rect: { x: number; y: number; w: number; h: number }, lean: number, reach: number): void {
    const W = rect.w + SUN_REACH * 1.2, H = rect.h + SUN_REACH * 0.5, tx = W / SUN, ty = H / SUN;
    const x0 = Math.floor((rect.x - SUN_REACH * 0.6) / tx) * tx, y0 = Math.floor((rect.y - 8) / ty) * ty;
    this.sunM.set(
      2 / W, 0, 2 * lean / W, -2 * x0 / W - 1,
      0, 2 / H, 2 * reach / H, -2 * y0 / H - 1,
      0, 0, -2 / SUN_SPAN, 1 + 2 * SUN_LO / SUN_SPAN,
      0, 0, 0, 1,
    );
  }

  /** Draw the frame onto the canvas. `overRect` is the part of the map the 'over' picture covers (three sheets, one under the other: lit ground, glowing ground, front). */
  end(look: DioramaLook, overRect: { x: number; y: number; w: number; h: number }, time: number, frontLift: number, focus: { x: number; y: number }): void {
    const r = this.r, canvas = r.domElement, cam = this.cam, u = this.u, m = this.m;
    this.resize(canvas.width, canvas.height);
    const T = this.targets!;
    r.info.reset();
    // the nearest lights win when there are too many
    const mx = cam.x + cam.viewW / 2, my = cam.y + cam.viewH / 2;
    const lights = this.lights.sort((a, b) => Math.hypot(a.x - mx, a.y - my) - a.radius - (Math.hypot(b.x - mx, b.y - my) - b.radius));
    const n = Math.min(16, lights.length), lp = this.lp, lc = this.lc;
    for (let i = 0; i < n; i++) { const l = lights[i]; lp[i * 4] = l.x; lp[i * 4 + 1] = l.y; lp[i * 4 + 2] = l.h; lp[i * 4 + 3] = l.radius; lc[i * 3] = l.r; lc[i * 3 + 1] = l.g; lc[i * 3 + 2] = l.b; }
    u.uLightN.value = n; u.uTime.value = time;
    (u.uAmbient.value as Vector3).fromArray(look.ambient); (u.uFog.value as Vector3).fromArray(look.fog);
    const or = u.uOverRect.value as number[]; or[0] = overRect.x; or[1] = overRect.y; or[2] = overRect.w; or[3] = overRect.h;

    const st = u.uShadowTint.value as number[]; st[0] = look.shadowTint[0]; st[1] = look.shadowTint[1]; st[2] = look.shadowTint[2]; st[3] = look.shadowAlpha;

    // 1. the sun's shadow map: everything that throws a shadow, seen along the light
    const casting = this.casters.length > 0 || this.stillCasters.length > 0, shadows = this.shadows.length > 0 || this.stillShadows.length > 0;
    u.uSunOn.value = casting ? 1 : 0;
    if (casting) {
      this.aimSun(overRect, look.lean, look.reach);
      r.setRenderTarget(this.sunT); r.setClearColor(0x000000, 0); r.clear(true, true, false);
      this.draw(this.stillCasters); this.draw(this.casters);
    }
    // the ground's shadows, seen from the camera, into a picture of their own, then softened: the sun's shadow on the
    // ground plane, and the soft dark where things meet the ground
    const G = 2600, gx0 = mx - G, gx1 = mx + G, gy0 = my - G, gy1 = my + G / 2, ground = this.groundB;
    ground.length = 0;
    this.q(ground, gx0, gy0, 0, gx1, gy0, 0, gx0, gy1, 0, gx1, gy1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    ground.sync();
    const [s0, s1] = T.shadow;
    r.setRenderTarget(s0); r.setClearColor(0x000000, 0); r.clear(true, false, false);
    if (casting) this.draw(ground, 2);
    this.draw(this.stillShadows); this.draw(this.shadows);
    if (casting || shadows) this.blur(s0, s1, 1.0);
    u.uShadow.value = s0.texture;

    // 2. the stage
    r.setRenderTarget(T.scene);
    r.setClearColor(this.col.fromArray(look.fog), 1);
    r.clear(true, true, false);
    const g = m.ground.uniforms;
    (g.uRes.value as Vector2).set(T.scene.width, T.scene.height);
    g.uVoid.value = look.void ? 1 : 0;
    this.draw(ground, 0);
    // the models first; the depth of the ground and the models alone is kept aside, because only they get an inked
    // edge at the end. Sprites (characters, lamp posts) come with their own drawn outline and are left as they are
    this.draw(this.stillPanels); this.draw(this.panels);
    r.setRenderTarget(T.ink); r.setClearColor(this.col.setRGB(0.5, 0.5, 1), 0); r.clear(true, true, false);
    this.draw(this.stillPanels, 1); this.draw(this.panels, 1);
    this.draw(ground, 1);
    r.setRenderTarget(T.scene);
    this.draw(this.stillCards); this.draw(this.cards);
    // what plays over the stage lies on a sheet a little above the ground, in front of everything
    const o = overRect, L = frontLift, front = this.frontB;
    front.length = 0;
    this.q(front, o.x, o.y + L, L, o.x + o.w, o.y + L, L, o.x, o.y + o.h + L, L, o.x + o.w, o.y + o.h + L, L, 0, 2 * o.h, o.w, 2 * o.h, 0, 3 * o.h, o.w, 3 * o.h, 0, 0, 0, 0, 0, 0, 0);
    this.draw(front);
    this.draw(this.glows);

    // 3. soft copies: one for what is out of focus, one of only the bright parts for the bloom
    const [h0, h1] = T.half, [q0, q1] = T.quarter;
    this.pass(h0, m.copy, T.scene.texture);
    this.blur(h0, h1, 1.2);
    this.pass(q0, m.bright, h0.texture);
    this.blur(q0, q1, 1.0); this.blur(q0, q1, 2.2);

    // 4. put it together on the screen
    const f = m.final.uniforms;
    f.uScene.value = T.scene.texture; f.uBlur.value = h0.texture; f.uBloom.value = q0.texture;
    f.uDepth.value = T.scene.depthTexture; f.uInkDepth.value = T.ink.depthTexture; f.uInkId.value = T.ink.texture;
    (f.uNearFar.value as Vector2).set(this.camera.near, this.camera.far);
    (f.uPx.value as Vector2).set(1 / cam.viewW, 1 / cam.viewH);
    // how far the focus is from the camera, along its view
    const depth = -this.v.set(focus.x, 0, focus.y / SIN).applyMatrix4(this.camera.matrixWorldInverse).z;
    (f.uFocus.value as Vector3).set(depth, look.dofRange, look.dofFall);
    f.uBloomK.value = look.bloom; f.uTime.value = time; f.uShaft.value = look.shaft; f.uVignette.value = look.vignette;
    this.pass(null, m.final, T.scene.texture);
  }
}
