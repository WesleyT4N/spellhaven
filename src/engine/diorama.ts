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
// draw call, and the light. The sky, the sun or moon, and every lamp, fire and window are Three.js lights in a scene
// of their own (`world`); Three.js works out their shadow maps and hands the stage's shaders their colours, places
// and shadows. The look itself is the stage's own shaders (below), run as Three.js shader materials.
import {
  AddEquation, AmbientLight, Box2, Box3, BufferGeometry, Camera, Color, ColorManagement, CustomBlending, DataTexture, DepthTexture,
  DirectionalLight, DoubleSide, DynamicDrawUsage, GLSL3, StaticDrawUsage, HalfFloatType, InterleavedBuffer, InterleavedBufferAttribute,
  LessEqualDepth, LinearFilter, LinearSRGBColorSpace, Matrix4, MaxEquation, Mesh, NearestFilter, NoBlending, OneFactor,
  OneMinusSrcAlphaFactor, BasicShadowMap, Plane, PerspectiveCamera, PlaneGeometry, PointLight, Ray, RawShaderMaterial, RedFormat,
  Scene, ShaderMaterial, Texture, UniformsLib, UniformsUtils, UnsignedByteType, UnsignedIntType, Vector2, Vector3, Vector4, WebGLRenderer,
  WebGLRenderTarget, type IUniform, type TextureDataType,
} from 'three';
import { must } from '../must';
import { isRecord } from '../guards';
import type { Figure } from './figureFile';
import { Figures, type FigureOpts } from './figures';
import { ToonFx } from './toonFx';

/**
 * The sun's shadow map is SUN by SUN texels over the part of the map the screen sees. SUN_REACH is the tallest a thing
 * is reckoned to be, for the room the map needs round the screen (a tall thing's top shows above the screen's bottom
 * edge, and its shadow lands that far off its foot). LAMPS is how many point lights the stage has; LAMP is the size of
 * each face of the one lamp's shadow map (a cube: six faces).
 */
const SUN = 1024, SUN_REACH = 256, LAMPS = 16, LAMP = 256;
/** How much nearer its lamp a point is looked up in the lamp's shadow map (scene units), so nothing shadows itself. */
const LAMP_BIAS = 4;
/** Cards count as shadow id CARD (models are 1 to 255): a card is lit as a flat picture, a model's face by which way it faces. */
const CARD = 256;
/** The layer of the scene that only the shadow maps see: what throws a shadow. */
const CASTS = 1;

/** The camera: how steeply it looks down (degrees from level) and its field of view. */
export const PITCH = 36, FOV = 14;

const TH = PITCH * Math.PI / 180, SIN = Math.sin(TH), COS = Math.cos(TH);

const VERT_FULL = `in vec3 position; out vec2 vUV;
void main(){ vUV = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = `precision highp float;
uniform vec3 uFog;
uniform vec2 uArea;
uniform float uTime;
// pixel art drawn bigger than it is: each texel keeps a hard edge, softened over one screen pixel only
vec4 texAA(sampler2D t, vec2 px, vec2 w, vec2 size){
  vec2 f = fract(px);
  vec2 o = clamp((f - 1.0 + w * 0.5) / w, 0.0, 0.5) + clamp((f - w * 0.5) / w, -0.5, 0.0);
  return texture(t, (floor(px) + 0.5 + o) / size);
}
float outside(vec2 m){ return max(max(-m.x, m.x - uArea.x), max(-m.y, m.y - uArea.y)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

/**
 * The light, from Three.js: its own uniforms for the sky (ambientLightColor), the sun or moon (directionalLights[0])
 * and the lamps (pointLights), and its own shadow maps and their lookups (getShadow, getPointShadow). How they add up
 * is the stage's: no surface turns its face to a light (the sprites are painted with their shading), so the sky lights
 * everything, the sun lights what it can see, and a lamp lights what is near it on the map. Lamps reach as far in
 * every direction across the map, so their pools stay round on the screen as in the flat game; Three.js holds their
 * reach in the stretched scene (1 / SIN of it). Each lamp's place on the map and its reach there are worked out once a
 * frame (uLampAt, in the same order as Three.js's pointLights), not again for every pixel.
 * A model's face turned away from a light is not tested against its shadow map: the map cannot tell the face's own
 * model from another, and every wall facing the camera would be dark under its own roof (the sun stands behind).
 */
const LIT = COMMON + `
#include <common>
#include <packing>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
uniform mat4 uViewToMap;
// each lamp's place on the map (x, y and height in map pixels) and 1 over its reach there; 0 for a lamp that is out
uniform vec4 uLampAt[${LAMPS}];
// how much of the sun reaches a point (0 to 1); with test false the light is taken as it is
float sunLit(bool test){
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
  if (test) return getShadow(directionalShadowMap[0], directionalLightShadows[0].shadowMapSize, directionalLightShadows[0].shadowIntensity,
    directionalLightShadows[0].shadowBias, directionalLightShadows[0].shadowRadius, vDirectionalShadowCoord[0]);
#endif
  return 1.0;
}
// which way the sun is, in map pixels
vec3 toSun(){
#if NUM_DIR_LIGHTS > 0
  return (uViewToMap * vec4(directionalLights[0].direction, 0.0)).xyz;
#else
  return vec3(0.0, 0.0, 1.0);
#endif
}
vec3 sunColour(){
#if NUM_DIR_LIGHTS > 0
  return directionalLights[0].color;
#else
  return vec3(0.0);
#endif
}
// the lamps' light at a point of the map p whose seen side faces n; with always the lamp's shadow is tested whichever way it faces
vec3 lamps(vec3 p, vec3 n, bool always){
  vec3 sum = vec3(0.0);
#if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    vec4 lamp = uLampAt[i];
    if (lamp.w <= 0.0) continue;
    vec3 at = lamp.xyz;
    float a = 1.0 - length(p - at) * lamp.w;
    if (a <= 0.0) continue;
    vec3 c = pointLights[i].color * a * a;
#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
    // looked up a little nearer the lamp, so a card is not darkened by itself
    vec3 back = vPointShadowCoord[0].xyz / vPointShadowCoord[0].w;
    back -= normalize(back) * ${LAMP_BIAS.toFixed(1)};
    if (i == 0 && (always || dot(n, at - p) > 0.0)) c *= getPointShadow(pointShadowMap[0], pointLightShadows[0].shadowMapSize, pointLightShadows[0].shadowIntensity,
      pointLightShadows[0].shadowBias, pointLightShadows[0].shadowRadius, vec4(back, 1.0), pointLightShadows[0].shadowCameraNear, pointLightShadows[0].shadowCameraFar);
#endif
    sum += c;
  }
#endif
  return sum;
}
`;

/**
 * Upright things stand upright on the screen. A camera that looks down leans everything that stands outward toward
 * the screen's sides (more the wider the screen, so most on a phone held sideways), and pixel art sheared like that
 * looks wrong. So each corner above the ground is moved across, in the camera's own space, to where the screen
 * shows the ground under it: a post stands straight wherever it is, and a sprite is a plain rectangle. Its depth is
 * kept, so what hides what is unchanged. `s` (the corner's depth over its foot's) goes out with every value passed
 * on, and the fragment shaders divide it back out (`vMapS`, `vUVS`), so a picture is spread across the moved shape
 * evenly, without a kink along the diagonal of a quad. The lights' shadow maps (LIGHT_VIEW) see things as they are.
 */
/** The values a fragment shader is handed, taken back out of the weighting `straight` gave them. */
const UNPACK = 'vec3 vMap = vMapS.xyz / vMapS.w; vec2 vUV = vUVS.xy / vUVS.z;';
const STRAIGHT = `
vec4 straight(mat4 toView, vec3 p, out float s){
  vec4 v = toView * vec4(p, 1.0);
  vec4 f = toView * vec4(p.xy, 0.0, 1.0);
  s = 1.0;
  // the ground's own corners lie far out, some behind the camera: what lies on the ground needs no moving
  if (p.z == 0.0 || f.z > -1.0) return v;
  v.x = f.x * v.z / f.z;
  s = v.z / f.z;
  return v;
}`;

// Everything on the stage is given in map pixels (x, y, h); the mesh's own matrix (`STRETCH`) turns that into the
// scene's space, so the shaders keep working in map pixels.
const VERT_WORLD = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix; uniform float uTime;
in vec3 position; in vec2 aUV; in vec4 aMisc;
out vec4 vMapS; out vec3 vUVS; out vec4 vMisc;
${STRAIGHT}
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  float s = 1.0;
#ifdef LIGHT_VIEW
  vec4 v = modelViewMatrix * vec4(p, 1.0);
#else
  vec4 v = straight(modelViewMatrix, p, s);
#endif
  vMapS = vec4(p * s, s); vUVS = vec3(aUV * s, s); vMisc = aMisc;
  gl_Position = projectionMatrix * v;
}`;

/** The same, for what is lit: Three.js declares the matrices and the corner's place, and it is set on the shadow maps too. */
const VERT_LIT = `#include <common>
#include <shadowmap_pars_vertex>
uniform float uTime;
in vec2 aUV; in vec4 aMisc;
out vec4 vMapS; out vec3 vUVS; out vec4 vMisc;
${STRAIGHT}
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  float s;
  vec4 v = straight(viewMatrix * modelMatrix, p, s);
  vMapS = vec4(p * s, s); vUVS = vec3(aUV * s, s); vMisc = aMisc;
  // the shadow maps are looked up where the corner really is (getShadow divides by w, and so does lamps())
  vec4 worldPosition = modelMatrix * vec4(p, 1.0);
#ifdef USE_SHADOWMAP
#if NUM_DIR_LIGHT_SHADOWS > 0
  vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * worldPosition * s;
#endif
#if NUM_POINT_LIGHT_SHADOWS > 0
  vPointShadowCoord[0] = pointShadowMatrix[0] * worldPosition * s;
#endif
#endif
  gl_Position = projectionMatrix * v;
}`;

const FRAG_GROUND = LIT + `
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
uniform sampler2D uGround; uniform sampler2D uOver; uniform sampler2D uShadow; uniform sampler2D uWater;
uniform vec4 uOverRect; uniform vec2 uRes; uniform float uVoid;
out vec4 o;
void main(){ ${UNPACK}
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
  col += water * (0.07 * sin(m.x * 0.05 + m.y * 0.11 + uTime * 0.8) + 0.05 + glint * 0.9) * (0.35 + ambientLightColor + sunColour());
  vec2 ov = (m - uOverRect.xy) / uOverRect.zw;
  vec4 glow = vec4(0.0);
  vec2 w = fwidth(m);
  if (ov.x > 0.0 && ov.x < 1.0 && ov.y > 0.0 && ov.y < 1.0) {
    vec2 size = vec2(uOverRect.z, uOverRect.w * 3.0);
    vec4 lit = texAA(uOver, m - uOverRect.xy, w, size);
    col = col * (1.0 - lit.a) + lit.rgb;
    glow = texAA(uOver, m - uOverRect.xy + vec2(0.0, uOverRect.w), w, size);
  }
  // the sky, the sun where neither its shadow nor the soft dark under things' feet takes it (both from the camera's
  // own softened picture of them), and the lamps
  float sh = texture(uShadow, gl_FragCoord.xy / uRes).r;
  vec3 light = ambientLightColor + sunColour() * (1.0 - sh) + lamps(vec3(m, 0.0), vec3(0.0, 0.0, 1.0), true);
  col *= light;
  col = col * (1.0 - glow.a) + glow.rgb * 1.25;
  float far = outside(m);
  col = mix(col, uFog, max(smoothstep(64.0, 520.0, far), step(0.5, uVoid) * step(-2.0, far)));
  o = vec4(col, 1.0);
}`;

const FRAG_CARD = LIT + `
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
out vec4 o;
void main(){ ${UNPACK}
  vec2 w = fwidth(vUV);
  vec4 a = texAA(uAtlas0, vUV, w, uSize0), b = texAA(uAtlas1, vUV, w, uSize1);
  vec4 t = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? a : b;
  if (t.a < 0.04) discard;
  // vMisc.w: how far a card has faded away, as a pattern of holes two pixels wide (no see-through pixels, so depth still works)
  if (vMisc.w > 0.0 && fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.7548777, 0.5698403))) < vMisc.w) discard;
  // a card always meets the shadows that fall on it; a model's face only those of lights it faces (vMisc.x is the
  // atlas plus 4 times the shadow id, and the side seen faces n)
  bool card = floor(floor(vMisc.x + 0.5) / 4.0) >= ${CARD.toFixed(1)};
  vec3 n = -cross(dFdx(vMap), dFdy(vMap));
  vec3 light = ambientLightColor + sunColour() * sunLit(card || dot(n, toSun()) > 0.0) + lamps(vMap, n, card);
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
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1; uniform float uPlain;
out vec4 o;
void main(){ ${UNPACK}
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
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
uniform sampler2D uOver; uniform vec4 uOverRect;
out vec4 o;
void main(){ ${UNPACK}
  vec4 t = texAA(uOver, vUV, fwidth(vUV), vec2(uOverRect.z, uOverRect.w * 3.0));
  if (t.a < 0.02) discard;
  o = vec4(t.rgb * 1.2, t.a);
}`;

/** The soft dark where things meet the ground: a patch over a footprint, or an oval under feet. */
const FRAG_SHADOW = `precision highp float;
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
out vec4 o;
void main(){ ${UNPACK}
  float s;
  if (vMisc.x > 2.5) { vec2 d = abs(vUV); s = (1.0 - smoothstep(0.7, 1.0, d.x)) * (1.0 - smoothstep(0.55, 1.0, d.y)) * 0.8; } // the dark under something's whole footprint
  else { float d = length(vUV); s = smoothstep(1.0, 0.3, d) * 0.9; }
  o = vec4(s);
}`;

/** The sun's shadow on the ground plane, into the picture of the ground's shadows (which is then softened). */
const FRAG_SUN_GROUND = LIT + `
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
out vec4 o;
void main(){ ${UNPACK} o = vec4(1.0 - sunLit(true)); }`;

/**
 * What throws a shadow, as the shadow maps see it (Three.js draws it from each light): cut out by the picture's own
 * alpha, and swaying as the thing does. Only its depth counts.
 */
const FRAG_DEPTH = `precision highp float;
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
#ifdef OWN
uniform vec3 uOwn;
#endif
out vec4 o;
void main(){ ${UNPACK}
#ifdef OWN
  if (length(vMap.xy - uOwn.xy) < uOwn.z) discard;
#endif
  float tex = floor(vMisc.x + 0.5);
  vec4 t = mod(tex, 4.0) < 0.5 ? texture(uAtlas0, (floor(vUV) + 0.5) / uSize0) : texture(uAtlas1, (floor(vUV) + 0.5) / uSize1);
  if (t.a < 0.5) discard;
  o = vec4(1.0);
}`;

// a glow faces the camera: its corners are spread in the camera's own space (from where it stands up straight, as a lamp's post does)
const VERT_GLOW = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
in vec3 position; in vec3 aCorner; in vec3 aCol;
out vec2 vC; out vec3 vCol;
${STRAIGHT}
void main(){
  vC = aCorner.xy; vCol = aCol;
  float s;
  vec4 v = straight(modelViewMatrix, position, s);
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
  // the toon effects are drawn after the soft copy, so it has none of them: where one is (it leaves the scene's alpha
  // at 0, everything else at 1) the picture stays sharp, or an effect out of focus would vanish into the copy
  coc *= texture(uScene, vUV).a;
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
  /** Off the map there is nothing (a room), not more ground. */
  void: boolean;
}

export interface Cam { x: number; y: number; viewW: number; viewH: number }

/** From map pixels (x, y, h) to the scene's space: x stays, h goes up and y goes back, each stretched (see the top). */
const STRETCH = new Matrix4().set(1, 0, 0, 0, 0, 0, 1 / COS, 0, 0, 1 / SIN, 0, 0, 0, 0, 0, 1);
const UNSTRETCH = STRETCH.clone().invert();
/** How far back along its light the sun stands from the middle of the map (any distance well past the map will do). */
const SUN_FAR = 10000;
const GROUND = new Plane(new Vector3(0, 1, 0), 0);

const CORNERS = [0, 1, 2, 2, 1, 3] as const, STILL = [0, 0, 0, 0] as const;
/** Four of a thing, one for each corner of a quad: top left, top right, bottom left, bottom right. */
export type Four<T> = readonly [T, T, T, T];
/** A corner in map pixels, [x, y, h], and a place on an atlas, [u, v]. */
export type Corner = readonly [number, number, number];
export type AtlasPoint = readonly [number, number];
/** Each of a quad's four corners, as `f` makes it from the same corner of `q`. */
export function eachCorner<T, U>(q: Four<T>, f: (t: T) => U): [U, U, U, U] { return [f(q[0]), f(q[1]), f(q[2]), f(q[3])]; }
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
  constructor(private stride: number, private attrs: Array<[string, number, number]>, size: number, mats: ShaderMaterial[], readonly kept = false) {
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
    this.geo.setDrawRange(0, 0);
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
// uniforms, each kept with its own type so the code that sets them needs no casts
const num = (value = 0): { value: number } => ({ value });
const vec2 = (): { value: Vector2 } => ({ value: new Vector2(1, 1) });
const vec3 = (): { value: Vector3 } => ({ value: new Vector3() });
const vec4 = (value = [0, 0, 0, 0]): { value: number[] } => ({ value });
const tex = (): { value: Texture | null } => ({ value: null });
/** The uniforms every stage material shares. */
const shared = () => ({
  uTime: num(), uFog: vec3(), uArea: vec2(), uOverRect: vec4(), uSize0: vec2(), uSize1: vec2(), uViewToMap: { value: new Matrix4() },
  uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector4()) },
  uAtlas0: tex(), uAtlas1: tex(), uGround: tex(), uOver: tex(), uShadow: tex(), uWater: tex(),
});
/** The uniforms of the materials with some of their own, as the frame sets them. */
const own = () => ({
  ground: { uRes: vec2(), uVoid: num() },
  lampDepth: { uOwn: vec3() },
  copy: { uTex: tex() },
  blur: { uTex: tex(), uDir: vec2() },
  bright: { uTex: tex(), uCut: num(0.78) },
  final: {
    uTex: tex(), uScene: tex(), uBlur: tex(), uBloom: tex(), uDepth: tex(), uInkDepth: tex(), uInkId: tex(),
    uNearFar: vec2(), uPx: vec2(), uInk: vec4([0.17, 0.14, 0.24, 1]), uFocus: vec3(), uBloomK: num(), uTime: num(), uShaft: vec4(), uVignette: num(),
  },
});
const PREMULT = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
const DEPTH = { depthTest: true, depthWrite: true, depthFunc: LessEqualDepth };
/** The ground is pushed a hair back, so a model's face lying on it (a room's floor) always wins and never flickers with it. */
const BEHIND = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 };

function shader(vertexShader: string, fragmentShader: string, uniforms: Uniforms, o: Record<string, unknown> = {}): RawShaderMaterial {
  return new RawShaderMaterial({ vertexShader, fragmentShader, uniforms, glslVersion: GLSL3, side: DoubleSide, depthTest: false, depthWrite: false, blending: NoBlending, ...o });
}
/** A material lit by the scene's Three.js lights: Three.js hands it their uniforms and shadow maps. */
function lit(fragmentShader: string, uniforms: Uniforms, o: Record<string, unknown> = {}, vertexShader = VERT_LIT): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader, fragmentShader, uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...uniforms }, lights: true, toneMapped: false,
    glslVersion: GLSL3, side: DoubleSide, depthTest: false, depthWrite: false, blending: NoBlending, ...o,
  });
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


export class Diorama {
  private readonly r: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(FOV, 1, 1, 2);
  /** The camera for passes that fill the screen: their shader ignores it. */
  private readonly flat = new Camera();
  /** Uniforms every stage material shares, so they are set once a frame. */
  private readonly u = shared();
  /** Uniforms of single materials. */
  private readonly mu = own();
  private readonly m: Record<'ground' | 'card' | 'id' | 'idGround' | 'front' | 'shadow' | 'depth' | 'lampDepth' | 'sunGround' | 'glow' | 'copy' | 'blur' | 'bright' | 'final', ShaderMaterial>;
  /**
   * The lit scene: the lights, what throws shadows (on the CASTS layer, which only the shadow maps see), and the lit
   * meshes, each hidden but while it is drawn (`draw`), so a draw of the scene draws that one mesh in Three.js's light.
   */
  private readonly world = new Scene();
  private readonly sky = new AmbientLight(0xffffff, 1);
  private readonly sun = new DirectionalLight(0xffffff, 1);
  /** The lamps: always LAMPS of them, so the shaders never change; those not lit this frame are dark. The first may throw shadows. */
  private readonly lamps: PointLight[] = [];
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
  /** Bytes of pictures sent to the graphics card since the stage was made (`info.sent`): the frame timer and `npm run perf` show it a frame. */
  private sentBytes = 0;
  private lights: DioramaLight[] = [];
  /** The spell effects as toon particles (toonFx.ts): a scene fills it each frame, and it is drawn after the cards. */
  readonly toon = new ToonFx(STRETCH);
  /** The live 3D figures on the stage (figures.ts): made when a scene first shows one. */
  private figures: Figures | null = null;
  /** How far the camera stands from the middle of the view, in scene units: the particles size themselves by it. */
  private camD = 100;
  private cam: Cam = { x: 0, y: 0, viewW: 640, viewH: 384 };
  // kept for reuse, so a frame makes nothing new
  private v = new Vector3(); private col = new Color(); private ray = new Ray(); private region = new Box2(); private at = new Vector2();
  private box = new Box3(); private corner = new Vector3();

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
    // the shadow maps are drawn once a frame, at the first lit draw (`end` asks for them)
    // one hard shadow lookup a pixel, as the pixel art wants: the soft kinds take five, too slow on phones
    r.shadowMap.enabled = true; r.shadowMap.type = BasicShadowMap; r.shadowMap.autoUpdate = false;
    this.hdr = r.extensions.has('EXT_color_buffer_float') || r.extensions.has('EXT_color_buffer_half_float');
    const u = this.u, mu = this.mu;
    this.m = {
      ground: lit(FRAG_GROUND, { ...u, ...mu.ground }, { ...DEPTH, ...BEHIND }),
      card: lit(FRAG_CARD, u, { ...DEPTH, ...PREMULT }),
      id: shader(VERT_WORLD, FRAG_ID, { ...u, uPlain: num(0) }, DEPTH),
      idGround: shader(VERT_WORLD, FRAG_ID, { ...u, uPlain: num(1) }, { ...DEPTH, ...BEHIND }),
      front: shader(VERT_WORLD, FRAG_FRONT, u, PREMULT),
      // shadows overlap without getting darker: the darkest wins
      shadow: shader(VERT_WORLD, FRAG_SHADOW, u, { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor }),
      // what throws a shadow, into the lights' shadow maps (the lamp's leaves out the thing that holds it)
      depth: shader(VERT_WORLD, FRAG_DEPTH, u, { ...DEPTH, defines: { LIGHT_VIEW: 1 } }),
      lampDepth: shader(VERT_WORLD, FRAG_DEPTH, { ...u, ...mu.lampDepth }, { ...DEPTH, defines: { OWN: 1, LIGHT_VIEW: 1 } }),
      sunGround: lit(FRAG_SUN_GROUND, u, { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor }),
      glow: shader(VERT_GLOW, FRAG_GLOW, {}, { depthTest: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }),
      copy: shader(VERT_FULL, FRAG_COPY, mu.copy),
      blur: shader(VERT_FULL, FRAG_BLUR, mu.blur),
      bright: shader(VERT_FULL, FRAG_BRIGHT, mu.bright),
      final: shader(VERT_FULL, FRAG_FINAL, mu.final),
    };
    const m = this.m;
    this.cards = new Batch(FLOATS, WORLD, 1 << 15, [m.card]);
    // a model's faces are drawn twice: in colour, and into the ink's own picture
    this.panels = new Batch(FLOATS, WORLD, 1 << 17, [m.card, m.id]);
    this.shadows = new Batch(FLOATS, WORLD, 1 << 12, [m.shadow]);
    this.casters = new Batch(FLOATS, WORLD, 1 << 16, [m.depth]);
    this.groundB = new Batch(FLOATS, WORLD, 6 * FLOATS, [m.ground, m.idGround, m.sunGround]);
    this.frontB = new Batch(FLOATS, WORLD, 6 * FLOATS, [m.front]);
    this.glows = new Batch(9, [['position', 3, 0], ['aCorner', 3, 3], ['aCol', 3, 6]], 1 << 12, [m.glow]);
    this.stillCards = new Batch(FLOATS, WORLD, 1 << 14, [m.card], true);
    this.stillPanels = new Batch(FLOATS, WORLD, 1 << 18, [m.card, m.id], true);
    this.stillShadows = new Batch(FLOATS, WORLD, 1 << 12, [m.shadow], true);
    this.stillCasters = new Batch(FLOATS, WORLD, 1 << 18, [m.depth], true);
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    this.post = new Mesh(new PlaneGeometry(2, 2), m.copy);
    this.post.frustumCulled = false;

    // the lights. The sun's shadow camera looks along its light with north up the map, and sees only what throws shadows
    const w = this.world, sun = this.sun, sh = sun.shadow;
    sun.castShadow = true; sh.mapSize.set(SUN, SUN); sh.radius = 0;
    sh.camera.up.set(0, 0, -1); sh.camera.layers.set(CASTS);
    w.add(this.sky, sun, sun.target);
    for (let i = 0; i < LAMPS; i++) {
      const l = new PointLight(0xffffff, 0, 0, 0);
      if (i === 0) {
        // the one lamp that throws shadows: its map is drawn only on frames it is lit
        l.castShadow = true; l.shadow.mapSize.set(LAMP, LAMP); l.shadow.camera.layers.set(CASTS); l.shadow.autoUpdate = false; l.shadow.needsUpdate = true;
      }
      this.lamps.push(l); w.add(l);
    }
    for (const b of [this.casters, this.stillCasters]) for (const mesh of b.meshes) {
      mesh.layers.set(CASTS); mesh.castShadow = true; mesh.customDepthMaterial = m.depth; mesh.customDistanceMaterial = m.lampDepth;
      w.add(mesh);
    }
    // in the order they are drawn: the still scenery before this frame's
    for (const b of [this.groundB, this.stillPanels, this.panels, this.stillCards, this.cards]) for (const mesh of b.meshes) {
      if (mesh.material instanceof ShaderMaterial && mesh.material.lights) { mesh.visible = false; w.add(mesh); }
    }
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
    this.slot(name).value = t;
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
      default: throw new Error(`the stage has no picture called ${name}`);
    }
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
    this.toon.begin(); this.figures?.begin();
    this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
    const f = 1 / Math.tan(FOV * Math.PI / 360), D = cam.viewH / 2 * f, c = this.camera;
    this.camD = D;
    c.near = D * 0.3; c.far = D * 4.5; c.aspect = cam.viewW / cam.viewH;
    c.updateProjectionMatrix();
    // the camera stands D back from the middle of the view and looks down at it, PITCH degrees below level
    const tx = cam.x + cam.viewW / 2, tz = (cam.y + cam.viewH / 2) / SIN;
    c.position.set(tx, D * SIN, tz + D * COS);
    c.lookAt(tx, 0, tz);
    c.updateMatrixWorld();
  }

  /**
   * Where a point of the map lands on the screen, in game pixels (the middle of the screen is where the flat game puts
   * it). As the shaders draw it (`STRAIGHT`): straight above the point of the ground under it.
   */
  project(x: number, y: number, h = 0): { x: number; y: number } {
    const sx = this.v.set(x, 0, y / SIN).project(this.camera).x;
    const sy = this.v.set(x, h / COS, y / SIN).project(this.camera).y;
    return { x: (sx * 0.5 + 0.5) * this.cam.viewW, y: (0.5 - sy * 0.5) * this.cam.viewH };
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
    const c = this.stillCards, p = this.stillPanels, s = this.stillShadows, k = this.stillCasters;
    c.length = p.length = s.length = k.length = 0;
    this.toCards = c; this.toPanels = p; this.toShadows = s; this.toCasters = k;
    try { draw(); } finally {
      this.toCards = this.cards; this.toPanels = this.panels; this.toShadows = this.shadows; this.toCasters = this.casters;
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
  private quadTo(list: Batch, p: Four<Corner>, uv: Four<AtlasPoint>, tex: number, sway: Four<number>, glow: number, sh: number): void {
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
    const L = lift, x1 = x + w, tex = atlas + 4 * CARD;
    if (up > 0) this.q(this.toCards, x, footY, up + L, x1, footY, up + L, x, footY, L, x1, footY, L, u, v, u + w, v, u, v + up, u + w, v + up, tex, sway, sway, 0, 0, glow, 0);
    if (up < h) this.q(this.toCards, x, y + up, 0.4 + L, x1, y + up, 0.4 + L, x, y + h, 0.4 + L, x1, y + h, 0.4 + L, u, v + up, u + w, v + up, u, v + h, u + w, v + h, tex, 0, 0, 0, 0, glow, 0);
  }

  /**
   * The shadow a card throws: the part of an atlas at (u, v) (its own picture, or one without its health bar)
   * standing just where the card stands, for the lights' shadow maps. It shadows the ground, models and other cards;
   * the card itself is never darkened by it (it stands in the same plane, and the maps allow for that).
   */
  shade(atlas: 0 | 1, u: number, v: number, w: number, h: number, x: number, y: number, footY: number, o: { sway?: number; lift?: number } = {}): void {
    const up = Math.max(0, Math.min(h, footY - y)), sway = o.sway ?? 0, L = o.lift ?? 0;
    if (up <= 0) return;
    this.q(this.toCasters, x, footY, up + L, x + w, footY, up + L, x, footY, L, x + w, footY, L, u, v, u + w, v, u, v + up, u + w, v + up, atlas + 4 * CARD, sway, sway, 0, 0, 0, 0);
  }

  /**
   * A flat piece of an atlas set anywhere on the stage: four corners (top left, top right, bottom left, bottom
   * right), each [x, y, h] with its [u, v]. Walls and roofs are made of these. `glow` is as for a card; below 0
   * darkens it (a wall turned from the light), above 1 lights it like a window. With `shadow` it throws one.
   * `sway` moves each corner in the wind, and `fade` (0 to 1) dissolves it. `id` (1 to 255) says which model it is part
   * of: the ink outlines each model against its neighbours.
   */
  panel(atlas: 0 | 1, p: Four<Corner>, uv: Four<AtlasPoint>, o: { glow?: number; shadow?: boolean; sway?: Four<number>; fade?: number; id?: number } = {}): void {
    const tex = atlas + 4 * (o.id ?? 1), sway = o.sway ?? STILL;
    this.quadTo(this.toPanels, p, uv, tex, sway, o.glow ?? 0, o.fade ?? 0);
    if (o.shadow) this.quadTo(this.toCasters, p, uv, tex, sway, 0, 0);
  }

  /**
   * One face of a model, without making anything: its corners `p` (each [x, y back, h]) set down at (ox, oy) and
   * raised by `lift`, wearing its `uv` moved by (du, dv). `glow`, `sway`, `fade` and `id` are as for `panel`; with
   * `shadow` it goes on the sun's shadow map too.
   */
  face(p: Four<Corner>, uv: Four<AtlasPoint>, ox: number, oy: number, lift: number, du: number, dv: number, glow: number, sway: Four<number> | undefined, fade: number, id: number, shadow: boolean): void {
    const a = p[0], b = p[1], c = p[2], d = p[3], t = uv[0], u = uv[1], v = uv[2], w = uv[3], s = sway ?? STILL;
    const ax = ox + a[0], ay = oy - a[1], ah = a[2] + lift, bx = ox + b[0], by = oy - b[1], bh = b[2] + lift, cx = ox + c[0], cy = oy - c[1], ch = c[2] + lift, dx = ox + d[0], dy = oy - d[1], dh = d[2] + lift;
    const u0 = du + t[0], v0 = dv + t[1], u1 = du + u[0], v1 = dv + u[1], u2 = du + v[0], v2 = dv + v[1], u3 = du + w[0], v3 = dv + w[1];
    this.q(this.toPanels, ax, ay, ah, bx, by, bh, cx, cy, ch, dx, dy, dh, u0, v0, u1, v1, u2, v2, u3, v3, 4 * id, s[0], s[1], s[2], s[3], glow, fade);
    if (shadow) this.q(this.toCasters, ax, ay, ah, bx, by, bh, cx, cy, ch, dx, dy, dh, u0, v0, u1, v1, u2, v2, u3, v3, 4 * id, s[0], s[1], s[2], s[3], 0, 0);
  }

  /** A character as a 3D figure standing at (x, y): `bones` is its pose, twelve numbers a bone. `id` (1 to 255) is its number for the ink, as for `panel`. */
  figure(f: Figure, x: number, y: number, bones: Float32Array, id: number, o: FigureOpts = {}): void {
    this.figures ??= new Figures({
      world: this.world, stretch: STRETCH, cos: COS, sin: SIN, lit: LIT, straight: STRAIGHT, shared: this.u,
      litMaterial: (vertex, fragment, uniforms, more) => lit(fragment, uniforms, more, vertex),
    });
    this.figures.add(f, x, y, bones, id, o);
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

  /** A light at a point: it lights the ground, the cards and the models near it (a Three.js point light, see `end`). */
  light(l: DioramaLight): void { this.lights.push(l); }

  /** A soft ball of light in the air (a lamp's halo, a firefly, a mote of dust): `size` is its radius in pixels. */
  glow(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void {
    const l = this.glows; l.room(54);
    const a = l.a; let n = l.length;
    for (const i of CORNERS) { a[n++] = x; a[n++] = y; a[n++] = h; a[n++] = i % 2 ? 1 : -1; a[n++] = i > 1 ? 1 : -1; a[n++] = size; a[n++] = r; a[n++] = g; a[n++] = b; }
    l.length = n;
  }

  /** Fill the screen from `src` with a pass's material, into `t` (the canvas when null). */
  private pass(t: WebGLRenderTarget | null, which: 'copy' | 'blur' | 'bright' | 'final', src: Texture): void {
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
  private draw(b: Batch, mesh = 0): void {
    if (!b.length) return;
    if (mesh === 0 && b !== this.groundB && (!b.kept || b.dirty)) { b.sync(); b.dirty = false; }
    this.r.render(must(b.meshes[mesh], 'the list\'s mesh'), this.camera);
  }
  /**
   * Draw lit lists (the still scenery's, then this frame's) in the scene's lights and shadows: they are the only
   * things shown in the lit scene while it is drawn.
   */
  private drawLit(lists: Batch[], mesh = 0): void {
    let any = false;
    for (const b of lists) {
      if (!b.length) continue;
      if (mesh === 0 && b !== this.groundB && (!b.kept || b.dirty)) { b.sync(); b.dirty = false; }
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

  /**
   * Point the sun: its light leans `lean` east and reaches `reach` toward the viewer for each pixel it falls, and its
   * shadow camera covers what the screen may see (`rect`, with room for tall things) in texels of a fixed size for
   * each size of screen, moving only by whole texels, so shadow edges do not crawl as the camera moves.
   */
  private aimSun(rect: { x: number; y: number; w: number; h: number }, lean: number, reach: number): void {
    const sun = this.sun, c = sun.shadow.camera, d = this.v.set(lean, -1 / COS, reach / SIN);
    // how far the light goes in the scene for each pixel of height it falls
    const perH = d.length();
    d.multiplyScalar(-SUN_FAR / perH);
    sun.position.copy(d); sun.target.position.set(0, 0, 0);
    sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
    c.position.copy(d); c.lookAt(0, 0, 0); c.updateMatrixWorld();
    // what may be seen, in the light's own view
    const box = this.box.makeEmpty();
    for (let k = 0; k < 8; k++) {
      const x = k & 1 ? rect.x + rect.w + 8 : rect.x - 8, y = k & 2 ? rect.y + rect.h + SUN_REACH : rect.y - 8, h = k & 4 ? SUN_REACH : -32;
      box.expandByPoint(this.corner.set(x, h / COS, y / SIN).applyMatrix4(c.matrixWorldInverse));
    }
    const tx = (box.max.x - box.min.x) / (SUN - 2), ty = (box.max.y - box.min.y) / (SUN - 2);
    c.left = Math.floor(box.min.x / tx) * tx; c.right = c.left + tx * SUN;
    c.bottom = Math.floor(box.min.y / ty) * ty; c.top = c.bottom + ty * SUN;
    // a thing up to SUN_REACH tall may stand between the sun and what is seen
    c.near = -box.max.z - SUN_REACH * perH; c.far = -box.min.z + 8;
    c.updateProjectionMatrix();
    // a card stands nearly edge-on to the sun, so one texel of the map spans a stretch of its height: a point is lit
    // unless something stands more than that much higher between it and the sun
    sun.shadow.bias = -(2 + 1.5 * tx / Math.max(reach, 0.08)) * perH / (c.far - c.near);
  }

  /** Set lamp i from a light of the scene's, or put it out. */
  private lamp(i: number, d: DioramaLight | undefined): void {
    const l = must(this.lamps[i], 'a lamp'), at = must(this.u.uLampAt.value[i], 'a lamp\'s place');
    if (!d) { l.intensity = 0; l.distance = 0; at.set(0, 0, 0, 0); return; }
    l.position.set(d.x, d.h / COS, d.y / SIN); l.color.setRGB(d.r, d.g, d.b); l.intensity = 1;
    // its reach on the map, as far as it may be in the stretched scene (see LIT)
    l.distance = d.radius / SIN;
    // and for the shaders, its place on the map and 1 over its reach there
    at.set(d.x, d.y, d.h, 1 / d.radius);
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

    // 1. the lights. In the sun's shadow there is the sky's light alone; the sun brings the rest
    const a = look.ambient, t = look.shadowTint, k = look.shadowAlpha;
    this.sky.color.setRGB(a[0] * (1 - k * (1 - t[0])), a[1] * (1 - k * (1 - t[1])), a[2] * (1 - k * (1 - t[2])));
    this.sun.color.setRGB(a[0] * k * (1 - t[0]), a[1] * k * (1 - t[1]), a[2] * k * (1 - t[2]));
    // the lamps: only those whose light reaches into the view (and below it, where what stands south of the view rises
    // into it), the nearest winning when there are too many, and the nearest that may throw shadows does. Every pixel
    // works out every lamp that is lit, so one out of sight would cost as much as one in it
    const mx = cam.x + cam.viewW / 2, my = cam.y + cam.viewH / 2;
    const x0 = cam.x - 24, x1 = cam.x + cam.viewW + 24, y0 = cam.y - 24, y1 = cam.y + cam.viewH + 160;
    const lights = this.lights.filter(l => Math.hypot(Math.max(0, x0 - l.x, l.x - x1), Math.max(0, y0 - l.y, l.y - y1)) < l.radius)
      .sort((p, q) => Math.hypot(p.x - mx, p.y - my) - p.radius - (Math.hypot(q.x - mx, q.y - my) - q.radius));
    const first = lights.findIndex(l => l.shadow !== undefined);
    let j = 1;
    const shadowLamp = must(this.lamps[0], 'the lamp that throws shadows');
    for (let i = 0; i < lights.length && j < LAMPS; i++) if (i !== first) this.lamp(j++, lights[i]);
    for (; j < LAMPS; j++) this.lamp(j, undefined);
    this.lamp(0, lights[first]);
    const own = lights[first]?.shadow, ownAt = this.mu.lampDepth.uOwn.value;
    if (own) ownAt.set(own.x, own.y, own.r);

    // 2. the shadow maps, drawn by Three.js at the first lit draw: everything that throws a shadow, seen from the sun
    // and from the shadow lamp. With nothing to throw one, the maps are left as they are and not used
    const figures = this.figures, casting = this.casters.length > 0 || this.stillCasters.length > 0 || (figures?.casting ?? 0) > 0, shadows = this.shadows.length > 0 || this.stillShadows.length > 0;
    this.casters.sync();
    if (this.stillCasters.dirty) { this.stillCasters.sync(); this.stillCasters.dirty = false; }
    this.sun.shadow.intensity = casting ? 1 : 0;
    shadowLamp.shadow.intensity = casting && first >= 0 ? 1 : 0;
    shadowLamp.shadow.needsUpdate = casting && first >= 0;
    r.shadowMap.needsUpdate = casting;
    if (casting) this.aimSun(overRect, look.lean, look.reach);
    figures?.aim(look.lean, look.reach);
    // the ground's shadows, seen from the camera, into a picture of their own, then softened: the sun's shadow on the
    // ground plane, and the soft dark where things meet the ground
    const G = 2600, gx0 = mx - G, gx1 = mx + G, gy0 = my - G, gy1 = my + G / 2, ground = this.groundB;
    ground.length = 0;
    this.q(ground, gx0, gy0, 0, gx1, gy0, 0, gx0, gy1, 0, gx1, gy1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    ground.sync();
    const [s0, s1] = T.shadow;
    r.setRenderTarget(s0); r.setClearColor(0x000000, 0); r.clear(true, false, false);
    if (casting) this.drawLit([ground], 2);
    this.draw(this.stillShadows); this.draw(this.shadows);
    if (casting || shadows) this.blur(s0, s1, 1.0);
    u.uShadow.value = s0.texture;

    // 3. the stage
    r.setRenderTarget(T.scene);
    r.setClearColor(this.col.fromArray(look.fog), 1);
    r.clear(true, true, false);
    const g = this.mu.ground;
    g.uRes.value.set(T.scene.width, T.scene.height);
    g.uVoid.value = look.void ? 1 : 0;
    this.drawLit([ground]);
    // the models first; the depth of the ground and the models alone is kept aside, because only they get an inked
    // edge at the end. Sprites (characters, lamp posts) come with their own drawn outline and are left as they are
    this.drawLit([this.stillPanels, this.panels]);
    figures?.drawLit(r, this.camera);
    r.setRenderTarget(T.ink); r.setClearColor(this.col.setRGB(0.5, 0.5, 1), 0); r.clear(true, true, false);
    this.draw(this.stillPanels, 1); this.draw(this.panels, 1);
    figures?.drawInk(r, this.camera);
    this.draw(ground, 1);
    r.setRenderTarget(T.scene);
    this.drawLit([this.stillCards, this.cards]);
    // what plays over the stage lies on a sheet a little above the ground, in front of everything
    const o = overRect, L = frontLift, front = this.frontB;
    front.length = 0;
    this.q(front, o.x, o.y + L, L, o.x + o.w, o.y + L, L, o.x, o.y + o.h + L, L, o.x + o.w, o.y + o.h + L, L, 0, 2 * o.h, o.w, 2 * o.h, 0, 3 * o.h, o.w, 3 * o.h, 0, 0, 0, 0, 0, 0, 0);
    this.draw(front);
    this.draw(this.glows);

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
    const f = this.mu.final;
    f.uScene.value = T.scene.texture; f.uBlur.value = h0.texture; f.uBloom.value = q0.texture;
    f.uDepth.value = T.scene.depthTexture; f.uInkDepth.value = T.ink.depthTexture; f.uInkId.value = T.ink.texture;
    f.uNearFar.value.set(this.camera.near, this.camera.far);
    f.uPx.value.set(1 / cam.viewW, 1 / cam.viewH);
    // how far the focus is from the camera, along its view
    const depth = -this.v.set(focus.x, 0, focus.y / SIN).applyMatrix4(this.camera.matrixWorldInverse).z;
    f.uFocus.value.set(depth, look.dofRange, look.dofFall);
    f.uBloomK.value = look.bloom; f.uTime.value = time; f.uShaft.value = look.shaft; f.uVignette.value = look.vignette;
    this.pass(null, 'final', T.scene.texture);
  }
}
