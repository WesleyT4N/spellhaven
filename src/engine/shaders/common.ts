// What the stage's shaders share: the pixels of pixel art, the clouds and the haze, how the light adds up, where a corner stands
// (upright, over raised ground) and which shadow a place lies in.

/** How many point lights the stage has. */
export const LAMPS = 16;
/** How far from its foot, toward the light, a card asks whether it stands in a shadow (map pixels), so its own is not found. */
const FOOT_STEP = 8;
/** How much nearer than it stands a card on raised ground is drawn (scene units). */
const CARD_NEARER = 7;
/** How many pairs of feet the grass leans away from at once. */
export const FEET = 10;
/** Cards count as shadow id CARD (models are 1 to 255): a card is lit as a flat picture, a model's face by which way it faces. */
export const CARD = 256;

export const COMMON = `precision highp float;
uniform vec3 uFog;
uniform vec2 uArea;
uniform float uTime;
// pixel art drawn bigger than it is: each texel keeps a hard edge, softened over one screen pixel only
vec4 texAA(sampler2D t, vec2 px, vec2 w, vec2 size){
  vec2 f = fract(px);
  vec2 o = clamp((f - 1.0 + w * 0.5) / w, 0.0, 0.5) + clamp((f - w * 0.5) / w, -0.5, 0.0);
  return textureLod(t, (floor(px) + 0.5 + o) / size, 0.0);
}
float outside(vec2 m){ return max(max(-m.x, m.x - uArea.x), max(-m.y, m.y - uArea.y)); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
uniform sampler2D uNoise; uniform vec4 uMist; uniform vec4 uView; uniform float uCloud; uniform float uWet;
// soft noise that repeats, 0 to 1: broad in r, finer in g
vec2 noise(vec2 p){ return textureLod(uNoise, p, 0.0).rg; }
// how much of the sun the drifting clouds let through to a point of the map
float clouds(vec2 m){ return 1.0 - uCloud * smoothstep(0.5, 0.72, noise(m / vec2(1150.0, 900.0) + uTime * vec2(0.0065, 0.0022)).r); }
// the air between: haze toward the far side of the view, and low mist that drifts over the ground
vec3 air(vec3 c, vec3 p, float a){
  float far = clamp((uView.y + uView.w * 0.62 - p.y) / uView.w, 0.0, 1.0);
  float low = exp(-max(p.z, 0.0) / 20.0) * smoothstep(0.42, 0.78, noise(p.xy / vec2(620.0, 300.0) + uTime * vec2(0.009, 0.003)).r);
  c = mix(c, uMist.rgb * a, clamp(uMist.a * (far * far * 1.1 + low * 0.8), 0.0, 0.8));
  return c;
}
`;

/**
 * The light, from Three.js: its own uniforms for the sky (ambientLightColor), the sun or moon (directionalLights[0])
 * and the lamps (pointLights). How they add up
 * is the stage's: a card turns its face to no light (the sprites are painted with their shading), so the sky lights it,
 * the sun lights it, and a lamp lights it when it is near on the map; a model's faces do turn. Lamps reach as far in
 * every direction across the map, so their pools stay round on the screen as in the flat game; Three.js holds their
 * reach in the stretched scene (1 / SIN of it). Each lamp's place on the map and its reach there are worked out once a
 * frame (uLampAt, in the same order as Three.js's pointLights), not again for every pixel.
 * What stands in the way of the sun and of the first lamp is read off uShadow (the picture of the ground's shadows, see
 * VERT_CAST): the ground where it is, a card at its foot, a model's floor (the tower's room) where it is. A model's other faces are shaded only by which way they turn.
 */
export const LIT = COMMON + `
#include <common>
#include <lights_pars_begin>
uniform mat4 uViewToMap;
// each lamp's place on the map (x, y and height in map pixels) and 1 over its reach there; 0 for a lamp that is out
uniform vec4 uLampAt[${LAMPS}];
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
// the lamps' light at a point of the map p whose seen side faces n. leans is how the surface leans, for the light that
// rakes over it (0 when flat). A model's face turns from a light, anything else does not. dark is how much of the first
// lamp's light something stands in the way of. from is given the way most of the light comes from
vec3 lamps(vec3 p, vec3 n, vec2 leans, bool model, float dark, out vec3 from){
  vec3 sum = vec3(0.0), ways = vec3(0.0);
#if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    vec4 lamp = uLampAt[i];
    // the lit ones come first (StageLights.set), but for the shadow lamp's own place, which may be dark
    if (lamp.w <= 0.0) { if (i == 0) continue; break; }
    // out of its reach, as most pixels are of most lamps, is told without a square root
    vec3 to = lamp.xyz - p;
    float far = dot(to, to) * lamp.w * lamp.w;
    if (far >= 1.0) continue;
    float a = 1.0 - sqrt(far);
    vec3 c = pointLights[i].color * a * a;
    vec3 way = normalize(to);
    c *= clamp(1.0 + dot(leans, way.xy) * 1.9, 0.3, 2.1);
    if (model) c *= mix(smoothstep(-0.35, 0.55, dot(n, way)), 1.0, max(n.z, 0.0));
    ways += way * (c.r + c.g + c.b);
    if (i == 0) c *= 1.0 - dark;
    sum += c;
  }
#endif
  from = ways;
  return sum;
}
`;

/**
 * The picture of the ground's shadows (uShadow) is made as if all ground were flat, and read at the place of a point of the
 * map: `flatAt` (in a VERT_ shader) says where on the screen flat ground would show it, and `shadeAt` where in the picture that
 * is. High ground is drawn above its flat place, so the picture reaches uBelow of the screen's height further down.
 */
export const FLAT_AT = 'vec3 flatAt(vec2 m){ vec4 c = projectionMatrix * modelViewMatrix * vec4(m, 0.0, 1.0); return vec3(c.xy * 0.5 + c.w * 0.5, c.w); }';
export const SHADE_AT = `uniform sampler2D uShadow; uniform float uBelow;
vec3 shadeAt(vec3 at){ vec2 q = at.xy / at.z; return textureLod(uShadow, vec2(q.x, (q.y + uBelow) / (1.0 + uBelow)), 0.0).rgb; }`;

/**
 * Upright things stand upright on the screen. A camera that looks down leans everything that stands outward toward
 * the screen's sides (more the wider the screen, so most on a phone held sideways), and pixel art sheared like that
 * looks wrong. So each corner above the ground is moved across, in the camera's own space, to where the screen
 * shows the ground under it: a post stands straight wherever it is, and a sprite is a plain rectangle. Its depth is
 * kept, so what hides what is unchanged. `s` (the corner's depth over its foot's) goes out with every value passed
 * on, and the fragment shaders divide it back out (`vMapS`, `vUVS`), so a picture is spread across the moved shape
 * evenly, without a kink along the diagonal of a quad. Raised ground is moved the same way (its foot is the map's flat
 * plane), so what stands on it stays on it, and a hill shows its ground straight above where it would be if it were flat.
 */
/** The values a fragment shader is handed, taken back out of the weighting `straight` gave them. */
export const UNPACK = 'vec3 vMap = vMapS.xyz / vMapS.w; vec2 vUV = vUVS.xy / vUVS.z;';
export const STRAIGHT = `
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
// scene's space, so the shaders keep working in map pixels. aBase is how high the ground stands under the thing a corner
// is part of: h (vMap.z) is above that.
export const VERT_WORLD = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix; uniform float uTime;
in vec3 position; in vec2 aUV; in vec4 aMisc; in float aBase;
out vec4 vMapS; out vec3 vUVS; out vec4 vMisc;
${STRAIGHT}
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  float s;
  vec4 v = straight(modelViewMatrix, vec3(p.xy, p.z + aBase), s);
  vMapS = vec4(p * s, s); vUVS = vec3(aUV * s, s); vMisc = aMisc;
  gl_Position = projectionMatrix * v;
}`;

/**
 * The same, for what is lit (Three.js declares the matrices and the corner's place). vSunFoot and vLampFoot say where
 * on the screen the ground is a step from the corner's foot toward the sun (which stands behind) and toward the first
 * lamp: there a card asks whether it stands in a shadow. On raised ground a card is drawn as if it stood a few pixels
 * nearer than it does, so a slope that rises to one side of its foot does not cover it.
 */
export const VERT_LIT = `uniform float uTime; uniform vec4 uLampAt[${LAMPS}];
in vec2 aUV; in vec4 aMisc; in float aBase;
out vec4 vMapS; out vec3 vUVS; out vec4 vMisc; out vec3 vSunFoot; out vec3 vLampFoot; out float vBase;
${STRAIGHT}
${FLAT_AT}
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  float s;
  vec4 v = straight(modelViewMatrix, vec3(p.xy, p.z + aBase), s);
  vMapS = vec4(p * s, s); vUVS = vec3(aUV * s, s); vMisc = aMisc; vBase = aBase;
  vec2 way = uLampAt[0].xy - p.xy;
  // a model's face asks right under itself (only a floor does ask)
  float off = floor(floor(aMisc.x + 0.5) / 4.0) >= ${CARD.toFixed(1)} ? ${FOOT_STEP.toFixed(1)} : 0.0;
  vSunFoot = flatAt(p.xy - vec2(0.0, off)) * s;
  vLampFoot = flatAt(p.xy + way * min(1.0, off / max(length(way), 0.001))) * s;
  gl_Position = projectionMatrix * v;
  if (off > 0.0 && aBase > 0.0) { vec4 near = projectionMatrix * vec4(v.xy, v.z + ${CARD_NEARER.toFixed(1)}, 1.0); gl_Position.z = near.z / near.w * gl_Position.w; }
}`;
