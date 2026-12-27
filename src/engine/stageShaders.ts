// The shaders of the stage (diorama.ts): how the ground, the cards and models on it, their ink and shadows, and the finished picture
// are worked out for each pixel. They work in map pixels (x, y on the ground, h above it), as diorama.ts explains.
// Four rules keep them safe on phones, whose graphics drivers forgive less than a computer's: a picture is read with
// textureLod (its level given; none has smaller copies) wherever the reading may be skipped for some pixels, since a plain
// texture() there is undefined in GLSL ES; nothing is passed between functions in global variables; no VERT_ shader
// reads a picture (a phone's chip places the corners of one frame while it still colours the one before); and nothing
// reads a shadow map (the PowerVR driver of the Pixel 10 crashes on them): shadows are laid on the ground as shapes (VERT_CAST).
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

export const VERT_FULL = `in vec3 position; out vec2 vUV;
void main(){ vUV = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

const COMMON = `precision highp float;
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
const LIT = COMMON + `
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
    // the lit ones come first (Diorama.end), but for the shadow lamp's own place, which may be dark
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
const FLAT_AT = 'vec3 flatAt(vec2 m){ vec4 c = projectionMatrix * modelViewMatrix * vec4(m, 0.0, 1.0); return vec3(c.xy * 0.5 + c.w * 0.5, c.w); }';
const SHADE_AT = `uniform sampler2D uShadow; uniform float uBelow;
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

export const FRAG_GROUND = LIT + `
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc; in vec3 vSunFoot;
uniform sampler2D uGround; uniform sampler2D uOver; uniform sampler2D uBank; uniform vec2 uBankSize;
${SHADE_AT}
uniform vec4 uOverRect; uniform vec2 uRes; uniform float uVoid;
uniform sampler2D uRelief; uniform sampler2D uMirror; uniform vec3 uSkyC;
// rings where raindrops land: one drop to a cell, each at its own beat
float drops(vec2 m, float size){
  vec2 c = floor(m / size), f = m - (c + 0.5) * size;
  float k = hash(c), t = fract(uTime * 1.3 + k), beat = floor(uTime * 1.3 + k);
  f -= (vec2(hash(c + beat), hash(c.yx - beat)) - 0.5) * size * 0.5;
  f.y *= 1.3;
  return (1.0 - t) * step(abs(length(f) - t * size * 0.36), 0.8);
}
out vec4 o;
void main(){ ${UNPACK}
  vec2 m = vMap.xy;
  vec2 w0 = fwidth(m);
  vec2 t = m / 32.0, cells = uArea / 32.0;
  // off the map the tile at the edge repeats, so grass stays grass and a road runs on
  vec2 px = (clamp(floor(t), vec2(0.0), cells - 1.0) + fract(t)) * 32.0;
  // the ground's relief, worked out from its picture (FRAG_RELIEF): which way each pixel leans, and what it is made of
  vec4 rel = textureLod(uRelief, (floor(px) + 0.5) / uArea, 0.0);
  float isWater = step(0.8, rel.a), isGrass = step(0.1, rel.a) * step(rel.a, 0.4), isStone = step(0.45, rel.a) * step(rel.a, 0.7);
  vec3 col = texAA(uGround, px, w0, uArea).rgb;
  // raised ground (stageRise.ts) hands on how fast it rises along x and y (vUV). Where it is as steep as a wall it is the face
  // of a ledge, which wears a picture of its own by how high it is, with the turf hanging ragged over its lip (vMisc.z is
  // how far up the face this is, vMisc.w the steepest it gets there: where the ledge gives way to a slope its face runs out in a point)
  vec2 slope = vUV; float grade = length(slope), level = 1.0 - smoothstep(0.12, 0.6, grade), face = 0.0;
  if (grade > 0.95) {
    vec2 on = floor(vec2(abs(slope.y) > abs(slope.x) * 0.8 ? m.x : m.y, -vMap.z));
    // only turf hangs: sand and earth end in a line that is nearly even
    float hangs = mix(0.3, 1.0, step(col.r, col.g)), ends = 1.0 - smoothstep(1.0, 1.65, vMisc.w);
    float lip = mix(0.88 - hangs * (0.16 * hash(vec2(floor(on.x / 3.0), 3.0)) + 0.1 * hash(vec2(floor(on.x / 7.0), 5.0))), 0.45, ends);
    float foot = mix(0.05 + 0.06 * hash(vec2(floor(on.x / 5.0), 9.0)), 0.4, ends);
    face = step(vMisc.z, lip) * step(foot, vMisc.z);
    vec3 bank = textureLod(uBank, (on + 0.5) / uBankSize, 0.0).rgb;
    // dark under the hanging turf, and at the foot
    bank *= mix(0.62, 1.0, smoothstep(0.0, 0.14, lip - vMisc.z)) * mix(0.8, 1.0, smoothstep(0.0, 0.3, vMisc.z));
    // ... and an inked edge along both
    bank *= mix(0.4, 1.0, step(0.035, min(lip - vMisc.z, vMisc.z - foot)));
    col = mix(col, bank, face);
    isGrass *= 1.0 - face; isStone *= 1.0 - face; rel.rg = mix(rel.rg, vec2(0.5), face);
  }
#ifdef WET
  // wet ground is darker, and rain gathers in the hollows of the paving and the roads; pale sand drinks most of it
  float sand = smoothstep(0.68, 0.76, dot(col, vec3(0.3, 0.59, 0.11))) * smoothstep(1.2, 1.32, col.r / max(col.b, 0.01));
  float pool = level * uWet * (1.0 - isWater) * (1.0 - isGrass * 0.85) * (1.0 - sand * 0.8) * (0.34 + 0.66 * smoothstep(0.4, 0.54, noise(m / 210.0).r));
  col *= 1.0 - 0.42 * pool - (0.1 + 0.14 * sand) * uWet;
#endif
  vec2 ov = (m - uOverRect.xy) / uOverRect.zw;
  vec4 glow = vec4(0.0);
  vec2 w = fwidth(m);
  if (ov.x > 0.0 && ov.x < 1.0 && ov.y > 0.0 && ov.y < 1.0) {
    vec2 size = vec2(uOverRect.z, uOverRect.w * 3.0);
    vec4 lit = texAA(uOver, m - uOverRect.xy, w, size);
    col = col * (1.0 - lit.a) + lit.rgb;
    glow = texAA(uOver, m - uOverRect.xy + vec2(0.0, uOverRect.w), w, size);
  }
  // the sky, the sun where neither its shadow nor the soft dark under things' feet takes it (both from the
  // softened picture of them), and the lamps
  vec3 shade = shadeAt(vSunFoot);
  float sunHere = 1.0 - max(shade.r, shade.b);
  sunHere *= clouds(m);
  // it leans as its picture does, and as the hill it is on does
  vec2 leans = (rel.rg * 2.0 - 1.0) * (1.0 - isWater) - slope * 1.1 / (1.0 + 0.6 * grade);
  vec3 sunWay = normalize(toSun());
  sunHere *= clamp(1.0 + dot(leans, sunWay.xy) * 1.3, 0.45, 1.35);
  vec3 from;
  vec3 light = ambientLightColor + sunColour() * sunHere + lamps(vec3(m, vMap.z), vec3(0.0, 0.0, 1.0), leans, false, shade.g, from);
  col *= light;
  if (isWater > 0.5) {
    // on the game's own pixel grid, so the ripples are pixel art too
    vec2 q = floor(m) + 0.5;
    vec2 a = noise(q / vec2(150.0, 88.0) + uTime * vec2(0.021, 0.012)), b = noise(q / vec2(118.0, 70.0) - uTime * vec2(0.016, -0.019) + 0.37);
    vec2 rip = vec2(a.g + b.r, a.r + b.g) - 1.0;
    vec2 at = gl_FragCoord.xy / uRes + rip * vec2(0.022, 0.05);
    vec4 seen = textureLod(uMirror, at, 0.0);
    // the sky where nothing stands over the water, with its clouds
    vec3 sky = uSkyC * (0.94 + 0.24 * smoothstep(0.4, 0.8, noise((q + rip * 20.0) / vec2(900.0, 330.0) + uTime * 0.006).r));
    vec3 image = mix(sky, seen.rgb, seen.a);
    // near the bank the bottom shows through
    float bank = rel.b;
    vec3 body = mix(vec3(0.09, 0.37, 0.62), vec3(0.26, 0.7, 0.74), bank * bank) * light + max(col - vec3(0.19, 0.45, 0.76) * light, 0.0) * 0.5;
    float shine = clamp(0.3 + rip.y * 0.3 + seen.a * 0.16, 0.14, 0.62) * (1.0 - bank * 0.45);
    col = mix(body, image, shine);
    // thin bright lines wander over it where the ripples meet, as in shallow water in the sun
    float line = step(abs(a.g - b.g), 0.011) * step(0.4, a.r);
    col += line * (light * 0.13 + sunColour() * sunHere * 0.1);
    // foam laps along the bank, and the sun breaks up on the crests
    float lap = bank * 1.12 + 0.13 * sin(uTime * 1.1 + q.x * 0.045 + a.r * 9.0) + rip.x * 0.16;
    col = mix(col, vec3(0.86, 0.95, 0.94) * (light * 0.9 + 0.06), step(1.0, lap) * 0.75);
    float crest = step(0.36, rip.x + rip.y * 0.5) * step(0.72, hash(q + floor(uTime * 4.0)));
    col += crest * sunColour() * sunHere * vec3(1.5, 1.35, 1.0);
#ifdef WET
    col += uWet * drops(q, 26.0) * 0.22 * (light + 0.2);
#endif
  }
#ifdef WET
  if (isWater < 0.5 && pool > 0.02) {
    // what stands over the wet ground shows in it, smeared toward the viewer; a lamp makes a long streak of light
    vec2 at = gl_FragCoord.xy / uRes + leans * vec2(0.008, 0.02);
    vec4 seen = textureLod(uMirror, at, 0.0) * 0.4 + textureLod(uMirror, at + vec2(0.0, 0.014), 0.0) * 0.3 + textureLod(uMirror, at + vec2(0.0, 0.034), 0.0) * 0.3;
    vec3 image = mix(uSkyC * 0.75, seen.rgb / max(seen.a, 0.001), step(0.001, seen.a) * clamp(seen.a, 0.0, 1.0));
    col = mix(col, image, pool * (0.34 + 0.2 * isStone));
    // bright things show even in a thin film of water
    col += max(seen.rgb - 0.55, 0.0) * pool * 1.1;
    col += uWet * drops(floor(m), 34.0) * 0.16 * (light + 0.1);
  }
#endif
  col = col * (1.0 - glow.a) + glow.rgb * 1.25;
  col = air(col, vec3(m, 0.0), 1.0);
  float far = outside(m);
  col = mix(col, uFog, max(smoothstep(64.0, 520.0, far), step(0.5, uVoid) * step(-2.0, far)));
  o = vec4(col, 1.0);
}`;

export const FRAG_CARD = LIT + `
// the most pixels of a model's picture that are mixed into one of the screen's
const float SQUEEZED = 12.0;
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc; in vec3 vSunFoot; in vec3 vLampFoot; in float vBase;
${SHADE_AT}
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
out vec4 o;
void main(){ ${UNPACK}
  vec2 w = fwidth(vUV), acrossX = dFdx(vUV), acrossY = dFdy(vUV);
  vec4 a = texAA(uAtlas0, vUV, w, uSize0), b = texAA(uAtlas1, vUV, w, uSize1);
  vec4 t = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? a : b;
  if (t.a < 0.04) discard;
  // vMisc.w: how far a card has faded away, as a pattern of holes two pixels wide (no see-through pixels, so depth still works)
  if (vMisc.w > 0.0 && fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.7548777, 0.5698403))) < vMisc.w) discard;
  // a card stands in the shadows that lie at its foot, and a model's floor has those that lie on it; its other
  // faces are shaded by which way they turn (vMisc.x is the
  // atlas plus 4 times the model's id, and the side seen faces n)
  bool card = floor(floor(vMisc.x + 0.5) / 4.0) >= ${CARD.toFixed(1)};
  // a model is solid to its very edge: a softened one would let the grass behind shine through between it and its outline
  if (!card) t /= t.a;
  // a wall seen nearly from its end has many pixels of its picture in one of the screen's: they are mixed, about a
  // game pixel's worth, or the one that is met draws a thin dark line between two boards as a black streak
  vec2 along = dot(acrossX, acrossX) > dot(acrossY, acrossY) ? acrossX : acrossY;
  float many = length(along);
  if (!card && many > 1.5) {
    vec2 size = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? uSize0 : uSize1, reach = normalize(along) * min(many * 2.5, SQUEEZED);
    vec4 sum = vec4(0.0);
    for (int i = 0; i < int(SQUEEZED); i++) {
      vec2 at = (floor(vUV + reach * ((float(i) + 0.5) / SQUEEZED - 0.5)) + 0.5) / size;
      sum += mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? textureLod(uAtlas0, at, 0.0) : textureLod(uAtlas1, at, 0.0);
    }
    if (sum.a > 0.0) t = mix(t, sum / sum.a, smoothstep(1.5, 2.5, many));
  }
  vec3 n = -cross(dFdx(vMap), dFdy(vMap));
  vec3 un = normalize(n), sunWay = normalize(toSun());
  // a model's face takes the sun by how far it turns to it, and the sky by how far it looks up; under it all is the
  // light the ground throws back, strongest low down
  float turned = card ? 0.86 : smoothstep(-0.12, 0.75, dot(un, sunWay)) * 1.2;
  // leaves let the light through, so a tree is never as dark on its near side as a wall
  if (!card && abs(vMisc.y) > 0.01) turned = 0.42 + 0.6 * turned;
  bool asks = card || (vMap.z < 1.5 && un.z > 0.9);
  vec2 inShade = asks ? vec2(shadeAt(vSunFoot).r, shadeAt(vLampFoot).g) : vec2(0.0);
  float sunHere = turned * clouds(vMap.xy) * (1.0 - inShade.x);
  vec3 sky = ambientLightColor * (card ? 1.04 : 0.86 + 0.3 * max(un.z, 0.0));
  if (!card) sky += sunColour() * vec3(0.62, 0.5, 0.36) * (1.0 - max(un.z, 0.0)) * (0.6 + 0.4 * exp(-max(vMap.z, 0.0) / 40.0));
  vec3 from;
  vec3 light = sky + sunColour() * sunHere + lamps(vec3(vMap.xy, vMap.z + vBase), un, vec2(0.0), !card, inShade.y, from);
  // things darken where they meet the ground
  light *= mix(card ? 0.8 : 0.7, 1.0, max(smoothstep(-1.0, card ? 11.0 : 16.0, vMap.z), card ? 0.0 : smoothstep(0.3, 0.7, un.z)));
  if (card) {
    // the edge of a sprite toward the sun catches it: where the picture ends a pixel or two that way, it is lit
    vec2 size = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? uSize0 : uSize1;
    vec2 to = vec2(sunWay.x * 1.7, -2.0);
    vec2 at = (floor(vUV) + 0.5 + to) / size;
    float open = 1.0 - (mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? textureLod(uAtlas0, at, 0.0).a : textureLod(uAtlas1, at, 0.0).a);
    float inked = smoothstep(0.1, 0.3, dot(t.rgb, vec3(0.3, 0.59, 0.11)));
    light += open * inked * sunColour() * sunHere * vec3(1.1, 0.95, 0.7);
    // and at night the side toward the nearest lamps does
    float strength = length(from);
    if (strength > 0.05) {
      vec2 by = (floor(vUV) + 0.5 + vec2(from.x, -from.z) / strength * 2.0) / size;
      float lampEdge = 1.0 - (mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? textureLod(uAtlas0, by, 0.0).a : textureLod(uAtlas1, by, 0.0).a);
      light += lampEdge * inked * min(strength, 2.0) * vec3(0.5, 0.36, 0.2);
    }
  }
  // vMisc.z: 0 to 1 shines by itself; below 0 is a wall turned from the light; above 1 is a window lit from inside
  light = mix(light, max(light, vec3(1.0)) * 1.15, clamp(vMisc.z, 0.0, 1.0)) * (1.0 + min(vMisc.z, 0.0));
  vec3 col = t.rgb * light;
  float lit = max(vMisc.z - 1.0, 0.0);
  col += vec3(1.7, 1.05, 0.42) * lit * t.a * (0.3 + 0.7 * dot(t.rgb, vec3(0.3, 0.59, 0.11)));
#ifdef WET
  // rain on whatever faces the sky: a cold sheen
  col += uWet * t.a * max(normalize(n).z, 0.0) * (card ? 0.0 : 0.07) * (light + 0.1);
#endif
  col = air(col, vMap, t.a);
  col = mix(col, uFog * t.a, smoothstep(64.0, 520.0, outside(vMap.xy)));
  o = vec4(col, t.a);
}`;

/**
 * What the ink is worked out from: for each pixel of a model, which model it is (alpha, 0 for the ground) and which
 * way its face is turned (rgb). The same holes as the card shader, so the line follows what is seen.
 */
export const FRAG_ID = COMMON + `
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

/** The front sheet lies uLift above the ground, and that much nearer, so each pixel of it shows where the flat game has it. */
export const VERT_FRONT = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix; uniform float uLift;
in vec3 position;
out vec4 vMapS;
${STRAIGHT}
void main(){
  float s;
  vec4 v = straight(modelViewMatrix, vec3(position.x, position.y + uLift, position.z + uLift), s);
  vMapS = vec4(position * s, s);
  gl_Position = projectionMatrix * v;
}`;
/** The front sheet: what plays over the stage (spell effects, marks), unlit, so it shines at night. */
export const FRAG_FRONT = COMMON + `
in vec4 vMapS;
uniform sampler2D uOver; uniform vec4 uOverRect;
out vec4 o;
void main(){
  vec2 at = vMapS.xy / vMapS.w - uOverRect.xy, w = fwidth(at);
  if (at.x < 0.0 || at.y < 0.0 || at.x > uOverRect.z || at.y > uOverRect.w) discard;
  vec4 t = texAA(uOver, at + vec2(0.0, 2.0 * uOverRect.w), w, vec2(uOverRect.z, uOverRect.w * 3.0));
  if (t.a < 0.02) discard;
  o = vec4(t.rgb * 1.2, t.a);
}`;

/** The soft dark where things meet the ground: a patch over a footprint, or an oval under feet. */
export const FRAG_SHADOW = `precision highp float;
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
out vec4 o;
void main(){ ${UNPACK}
  float s;
  if (vMisc.x > 2.5) { vec2 d = abs(vUV); s = (1.0 - smoothstep(0.7, 1.0, d.x)) * (1.0 - smoothstep(0.55, 1.0, d.y)) * 0.8; } // the dark under something's whole footprint
  else { float d = length(vUV); s = smoothstep(1.0, 0.3, d) * 0.9; }
  o = vec4(0.0, 0.0, s, 0.0);
}`;

/**
 * What throws a shadow, laid flat on the ground the way the light throws it, into the picture of the ground's shadows
 * (which is then softened): red is the sun's shadow, green the first lamp's, blue the soft dark of FRAG_SHADOW. The sun's
 * light moves uFall across the map for each pixel it falls. A lamp's goes from the lamp through the corner to the ground:
 * its place is divided by w, how far the corner is below the lamp, and what is above the lamp has w below 0 and is cut off.
 * All ground is flat here (see shadeAt), so heights are those above it: uLampH is the lamp's own.
 */
export const VERT_CAST = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix; uniform float uTime;
#ifdef LAMP
uniform vec4 uLampAt[${LAMPS}]; uniform float uLampH;
#else
uniform vec2 uFall;
#endif
in vec3 position; in vec2 aUV; in vec4 aMisc;
out vec2 vMap; out vec2 vUV; out vec4 vMisc;
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  vMap = p.xy; vUV = aUV; vMisc = aMisc;
#ifdef LAMP
  vec3 lamp = vec3(uLampAt[0].xy, uLampH);
  vec4 at = vec4(p.xy * lamp.z - lamp.xy * p.z, 0.0, lamp.z - p.z);
#else
  vec4 at = vec4(p.xy + p.z * uFall, 0.0, 1.0);
#endif
  gl_Position = projectionMatrix * modelViewMatrix * at;
}`;
/** Cut out by the picture's own alpha. The thing that holds the lamp (uOwn: its place and how wide) throws no shadow in its own light. */
export const FRAG_CAST = `precision highp float;
in vec2 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
#ifdef LAMP
uniform vec3 uOwn;
#endif
out vec4 o;
void main(){
#ifdef LAMP
  if (length(vMap - uOwn.xy) < uOwn.z) discard;
#endif
  vec4 t = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? textureLod(uAtlas0, (floor(vUV) + 0.5) / uSize0, 0.0) : textureLod(uAtlas1, (floor(vUV) + 0.5) / uSize1, 0.0);
  if (t.a < 0.5) discard;
#ifdef LAMP
  o = vec4(0.0, 1.0, 0.0, 0.0);
#else
  o = vec4(1.0, 0.0, 0.0, 0.0);
#endif
}`;

/** Where the hills keep the sun off the ground (stageRise.ts), laid flat into the same picture. */
export const VERT_HILL_SHADE = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
in vec3 position; in vec4 aShade; out float vShade;
void main(){ vShade = aShade.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0); }`;
export const FRAG_HILL_SHADE = `precision highp float;
in float vShade; out vec4 o;
void main(){ o = vec4(vShade, 0.0, 0.0, 0.0); }`;

// a glow faces the camera: its corners are spread in the camera's own space (from where it stands up straight, as a lamp's post does)
export const VERT_GLOW = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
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
export const FRAG_GLOW = `precision highp float;
in vec2 vC; in vec3 vCol; out vec4 o;
void main(){ float a = max(0.0, 1.0 - length(vC)); o = vec4(vCol * a * a, 0.0); }`;

export const FRAG_COPY = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; out vec4 o;
void main(){ o = texture(uTex, vUV); }`;

export const FRAG_BLUR = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){
  vec4 c = texture(uTex, vUV) * 0.227;
  c += (texture(uTex, vUV + uDir * 1.385) + texture(uTex, vUV - uDir * 1.385)) * 0.316;
  c += (texture(uTex, vUV + uDir * 3.231) + texture(uTex, vUV - uDir * 3.231)) * 0.0703;
  o = c;
}`;

export const FRAG_BRIGHT = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform float uCut; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUV).rgb;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uCut, uCut + 0.35, l), 1.0);
}`;

/**
 * How far the ground or model at a place of the ink's own picture is from the camera, and whether that place is a crack: two
 * faces of a model that share an edge can leave a pixel of the screen open between them, with the model on both sides.
 */
const INK_AT = `float inkAt(vec2 uv){
  float z = textureLod(uInkDepth, uv, 0.0).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
bool crack(vec2 uv, float far, vec2 px){
  float edge = far - 2.6 - far * 0.004;
  return max(inkAt(uv - vec2(px.x, 0.0)), inkAt(uv + vec2(px.x, 0.0))) < edge || max(inkAt(uv - vec2(0.0, px.y)), inkAt(uv + vec2(0.0, px.y))) < edge;
}`;

/**
 * The ink's lines, on the game's own pixel grid: one pixel of this picture is one game pixel, so the many looks round
 * each one are taken once and not for every pixel of the screen. rgb is the darker colour beside the line; a is how
 * strong the line is: 0 for none, 0.25 for a crease, and from 0.5 up for an outline or a fold (half its strength over 0.5).
 */
export const FRAG_INK = `precision highp float;
uniform sampler2D uScene; uniform sampler2D uInkDepth; uniform sampler2D uInkId; uniform vec2 uNearFar; uniform vec2 uPx;
out vec4 o;
${INK_AT}
void main(){
  // ink: the outline of every model, drawn from its shape, on the game's own pixel grid. Three pictures of the
  // ground and the models tell it where: how far each pixel is, which model it belongs to, which way its face is turned.
  //   an outline - the pixel beside this one belongs to another model (or the ground) and this one is the farther
  //   a fold     - the same model, but the pixel beside is much nearer (an eave over a wall, one clump over the next)
  //   a crease   - the same model and the same distance, but the face turns sharply (a ridge, a corner)
  // Sprites carry their own drawn outline, and hide the line where they stand in front.
  vec2 g = (floor(gl_FragCoord.xy) + 0.5) * uPx;
  float di = inkAt(g);
  vec2 one = 1.0 / vec2(textureSize(uInkDepth, 0));
  if (crack(g, di, one)) { g += one; di = inkAt(g); }
  vec4 mi = textureLod(uInkId, g, 0.0);
  float slack = 2.6 + di * 0.004, outline = 0.0, fold = 0.0, crease = 0.0;
  vec3 beside = vec3(1.0);
  for (int k = 0; k < 8; k++) {
    // the four pixels beside this one, then the four one further out: an outline is two pixels wide, the rest one
    vec2 at = g + (k % 4 == 0 ? vec2(uPx.x, 0.0) : k % 4 == 1 ? vec2(0.0, uPx.y) : k % 4 == 2 ? vec2(-uPx.x, 0.0) : vec2(0.0, -uPx.y)) * (k < 4 ? 1.0 : 2.0);
    float dk = inkAt(at); vec4 mk = textureLod(uInkId, at, 0.0);
    bool other = abs(mk.a - mi.a) > 0.002;
    if (other && dk < di) { outline = 1.0; beside = min(beside, textureLod(uScene, at, 0.0).rgb); }
    else if (k > 3) continue;
    else if (!other && di - dk > slack) { fold = max(fold, mix(0.25, 0.8, smoothstep(5.0, 22.0, di - dk))); beside = min(beside, textureLod(uScene, at, 0.0).rgb); }
    else if (!other && k < 2 && abs(di - dk) < slack && dot(mk.rgb * 2.0 - 1.0, mi.rgb * 2.0 - 1.0) < 0.7) crease = 1.0;
  }
  float line = max(outline, fold);
  o = vec4(beside, line > 0.01 ? 0.5 + 0.5 * max(line, crease * 0.55) : crease * 0.25);
}`;

export const FRAG_FINAL = `precision highp float;
in vec2 vUV;
uniform sampler2D uScene; uniform sampler2D uBlur; uniform sampler2D uBloom; uniform sampler2D uDepth; uniform sampler2D uInkDepth; uniform sampler2D uInkId; uniform sampler2D uInkLines;
uniform vec2 uNearFar; uniform vec2 uPx; uniform vec3 uInk; uniform vec3 uFocus; uniform float uBloomK; uniform float uTime; uniform vec4 uShaft; uniform float uVignette;
uniform float uRain; uniform float uWind; uniform vec4 uGrade;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// one sheet of falling rain: thin streaks on the game's pixel grid, more of them the harder it rains, slanting the way the wind blows
float rain(vec2 g, float size, float speed, float seed){
  vec2 p = vec2(g.x + g.y * (0.16 + uWind * 0.56), g.y);
  float col = floor(p.x / size);
  float y = p.y + uTime * speed * (0.8 + 0.4 * hash(vec2(col, seed)));
  float row = floor(y / 120.0), k = hash(vec2(col, row + seed * 7.0));
  float at = fract(y / 120.0), streak = 0.05 + 0.1 * k;
  return step(0.9 - 0.5 * uRain, k) * step(abs(p.x - (col + 0.2 + 0.6 * hash(vec2(row, col))) * size), 0.55) * smoothstep(streak, 0.0, abs(at - 0.5));
}
out vec4 o;
float depthAt(vec2 uv){
  float z = texture(uDepth, uv).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
${INK_AT}
void main(){
  float d = depthAt(vUV);
  vec3 shown = texture(uScene, vUV).rgb;
  // the ink's lines, worked out a game pixel at a time (FRAG_INK)
  vec4 ink = textureLod(uInkLines, (floor(vUV / uPx) + 0.5) / vec2(textureSize(uInkLines, 0)), 0.0);
  vec2 mid = (floor(vUV / uPx) + 0.5) * uPx, one = 1.0 / vec2(textureSize(uInkDepth, 0)), on = mid;
  float here = inkAt(vUV), seen = step(abs(d - here), 0.75), nearest = inkAt(mid), next = inkAt(mid + one);
  if (next < nearest) { nearest = next; on = mid + one; } // the middle itself may be a crack
  // a model's edge runs across the middle of a game pixel, and the line starts at the next one: what shows of the
  // things behind in this one is part of the line too, or a sliver of grass would run between the two
  float behind = here - nearest;
  bool open = behind > 2.6 + here * 0.004;
  if (open && d > nearest && crack(vUV, here, one)) shown = textureLod(uScene, on, 0.0).rgb;
  else if (open) {
    float other = step(0.002, abs(textureLod(uInkId, vUV, 0.0).a - textureLod(uInkId, on, 0.0).a));
    ink = vec4(textureLod(uScene, on, 0.0).rgb, 0.5 + 0.5 * max(other, mix(0.25, 0.8, smoothstep(5.0, 22.0, behind))));
  }
  // the line belongs to the nearer of its two sides: what stands behind that one (the grass at the back of a house) is
  // drawn over, and only what stands in front of it hides the line
  if (ink.a > 0.45 && seen < 0.5) {
    for (int k = 0; k < 8; k++) {
      vec2 at = mid + (k % 4 == 0 ? vec2(uPx.x, 0.0) : k % 4 == 1 ? vec2(0.0, uPx.y) : k % 4 == 2 ? vec2(-uPx.x, 0.0) : vec2(0.0, -uPx.y)) * (k < 4 ? 1.0 : 2.0);
      nearest = min(nearest, inkAt(at));
    }
    seen = step(nearest + 0.75, d);
  }
  // the line is a dark shade of the darker side of it, so a dark roof is outlined as clearly as a pale wall
  vec3 inkLine = mix(shown * 0.45, min(ink.rgb, shown) * uInk, step(0.45, ink.a));
  shown = mix(shown, inkLine, (ink.a > 0.45 ? ink.a * 2.0 - 1.0 : ink.a * 2.2) * seen);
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
#ifdef WET
  { vec2 g = floor(vUV / uPx); c += uRain * (rain(g, 17.0, 760.0, 1.0) * 0.34 + rain(g, 9.0, 560.0, 2.0) * 0.17) * vec3(0.72, 0.85, 1.0); }
#endif
  // the grade: cool in the dark parts, warm in the light ones, and a little more reach between them
  { float g = dot(c, vec3(0.3, 0.59, 0.11));
    c *= mix(vec3(1.0 - uGrade.x * 0.5, 1.0, 1.0 + uGrade.x), vec3(1.0 + uGrade.y, 1.0 + uGrade.y * 0.25, 1.0 - uGrade.y), smoothstep(0.12, 0.72, g));
    c = mix(c, c * c * (3.0 - 2.0 * min(c, vec3(1.0))), uGrade.z * step(c, vec3(1.0))); }
  // bright light rolls off instead of clipping
  vec3 x = max(c - 0.82, 0.0);
  c = c - x + 0.18 * (1.0 - exp(-x * 3.5));
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, 1.08);
  vec2 q = vUV - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.25, 0.9, dot(q, q) * 2.0);
  o = vec4(c, 1.0);
}`;

const RELIEF = `precision highp float;
in vec2 vUV; uniform sampler2D uGround; uniform vec2 uArea; out vec4 o;
vec3 px(vec2 p){ return textureLod(uGround, (clamp(p, vec2(0.0), uArea - 1.0) + 0.5) / uArea, 0.0).rgb; }
`;
/** How far the picture of the ground is searched for the bank, to each side of a pixel, in steps of BANK_STEP pixels. */
const BANK_STEPS = 7, BANK_STEP = 2;
/**
 * Where the water is, for the relief: r is 1 on a pixel of water, and g is how far along its own row the nearest dry pixel
 * is (0 to 1 for none to BANK_STEPS steps, 1 also when there is none so near). FRAG_RELIEF looks up and down these for the
 * nearest of all, which takes far fewer looks than searching all round each pixel.
 */
export const FRAG_BANKS = RELIEF + `uniform sampler2D uWater;
float wet(vec2 p){
  vec3 c = px(p);
  float tile = textureLod(uWater, (clamp(p / 32.0, vec2(0.0), uArea / 32.0) + 0.5) / (uArea / 32.0 + 1.0), 0.0).r;
  return step(0.12, tile) * step(c.r * 1.35, c.b) * step(c.g * 1.12, c.b);
}
void main(){
  vec2 p = floor(vUV * uArea);
  float here = wet(p), far = here * ${(BANK_STEPS + 1).toFixed(1)};
  for (int k = 1; k <= ${BANK_STEPS}; k++) {
    float d = float(k), dry = 1.0 - min(wet(p - vec2(d * ${BANK_STEP.toFixed(1)}, 0.0)), wet(p + vec2(d * ${BANK_STEP.toFixed(1)}, 0.0)));
    far = min(far, mix(${(BANK_STEPS + 1).toFixed(1)}, d, dry));
  }
  o = vec4(here, far / ${(BANK_STEPS + 1).toFixed(1)}, 0.0, 1.0);
}`;
/**
 * The ground's relief, made once for each area from its picture: the paving, the stones and the tufts are painted
 * lighter where they stand up, so the way the paint gets lighter is the way the ground leans (rg). a is what the pixel is
 * made of (0 earth, 0.25 grass, 0.6 stone, 1 water), and b, for water, how near the bank is (from FRAG_BANKS).
 */
export const FRAG_RELIEF = RELIEF + `uniform sampler2D uBanks;
float up(vec2 p){ return dot(px(p), vec3(0.3, 0.59, 0.11)); }
vec2 banks(vec2 p){ return textureLod(uBanks, (clamp(p, vec2(0.0), uArea - 1.0) + 0.5) / uArea, 0.0).rg; }
void main(){
  vec2 p = floor(vUV * uArea);
  vec3 c = px(p);
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b));
  float made = c.g > c.r * 1.12 && c.g > c.b * 1.08 ? 0.25 : hi - lo < 0.22 * hi + 0.06 ? 0.6 : 0.0;
  // close by, and a little further out so a whole stone is rounded and not just its rim
  vec2 g = vec2(up(p - vec2(1.0, 0.0)) - up(p + vec2(1.0, 0.0)), up(p - vec2(0.0, 1.0)) - up(p + vec2(0.0, 1.0)));
  g += 0.6 * vec2(up(p - vec2(3.0, 0.0)) - up(p + vec2(3.0, 0.0)), up(p - vec2(0.0, 3.0)) - up(p + vec2(0.0, 3.0)));
  g *= made > 0.5 ? -1.0 : -0.7;
  // the nearest dry pixel of all is so far along its row, and so many rows away
  float near = ${(BANK_STEPS + 1).toFixed(1)};
  for (int k = -${BANK_STEPS}; k <= ${BANK_STEPS}; k++) {
    float d = float(k);
    near = min(near, length(vec2(banks(p + vec2(0.0, d * ${BANK_STEP.toFixed(1)})).g * ${(BANK_STEPS + 1).toFixed(1)}, d)));
  }
  float isWater = step(0.5, banks(p).r);
  float bank = isWater * clamp(1.0 - (near * ${BANK_STEP.toFixed(1)} - 1.0) / ${(BANK_STEPS * BANK_STEP).toFixed(1)}, 0.0, 1.0) * step(near, ${BANK_STEPS.toFixed(1)});
  o = vec4(clamp(g, -1.0, 1.0) * 0.5 + 0.5, bank, max(made, isWater));
}`;

/** Everything on the stage turned upside down under the ground, as still water and wet stone show it: drawn small, lit simply. */
export const VERT_MIRROR = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix; uniform float uTime; uniform float uWet;
in vec3 position; in vec2 aUV; in vec4 aMisc; in float aBase;
out vec4 vMapS; out vec3 vUVS; out vec4 vMisc;
${STRAIGHT}
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  float s;
  // still water lies at 0; in the rain the wet ground it stands on is the mirror
  vec4 v = straight(modelViewMatrix, vec3(p.xy, (uWet > 0.0 ? aBase : -aBase) - p.z), s);
  vMapS = vec4(p * s, s); vUVS = vec3(aUV * s, s); vMisc = aMisc;
  gl_Position = projectionMatrix * v;
}`;
export const FRAG_MIRROR = COMMON + `
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1; uniform vec3 uPlainLight;
out vec4 o;
void main(){ ${UNPACK}
  if (vMap.z < 1.0) discard;
  vec4 t = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? textureLod(uAtlas0, (floor(vUV) + 0.5) / uSize0, 0.0) : textureLod(uAtlas1, (floor(vUV) + 0.5) / uSize1, 0.0);
  if (t.a < 0.4) discard;
  vec3 light = mix(uPlainLight, vec3(1.0), clamp(vMisc.z, 0.0, 1.0)) * (1.0 + min(vMisc.z, 0.0));
  o = vec4(t.rgb * light + vec3(1.7, 1.05, 0.42) * max(vMisc.z - 1.0, 0.0) * dot(t.rgb, vec3(0.3, 0.59, 0.11)), 1.0);
}`;
/** A glow upside down in the water: as VERT_GLOW, under the ground, drawn out toward the viewer. */
export const VERT_GLOW_MIRROR = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
in vec3 position; in vec3 aCorner; in vec3 aCol;
out vec2 vC; out vec3 vCol;
${STRAIGHT}
void main(){
  vC = aCorner.xy; vCol = aCol * 1.5;
  float s;
  vec4 v = straight(modelViewMatrix, vec3(position.xy, -position.z), s);
  v.xy += aCorner.xy * aCorner.z * vec2(0.7, 2.6);
  gl_Position = projectionMatrix * v;
}`;

/**
 * The meadow (meadow.ts): tufts of grass standing on the lawn, each the colour of the ground it grows from. The wind
 * goes over them in gusts, they lean away from whoever walks through, and lie down under what is drawn on the ground (a
 * dug plot, a rune, a warning), so nothing the player must see is hidden.
 */
export const VERT_MEADOW = `precision highp float;
uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
uniform float uTime; uniform float uWind;
uniform vec4 uLampAt[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; uniform vec3 uFeet[${FEET}]; uniform vec3 uSkyLight;
in vec3 position; in vec4 aTuft; in vec2 aFrom;
out vec2 vT; out vec3 vP; out vec4 vRoot; out vec3 vFoot; out vec3 vLit; out float vSun; out float vLie;
${STRAIGHT}
${FLAT_AT}
// the broad soft noise of the stage's noise picture, worked out here
float broad(vec2 p, float n){
  vec2 q = p * n, i = floor(q), f = q - i; f = f * f * (3.0 - 2.0 * f);
  vec4 x = mod(vec4(i.x, i.x + 1.0, i.x, i.x + 1.0), n), y = mod(vec4(i.y, i.y, i.y + 1.0, i.y + 1.0), n);
  vec4 h = fract(sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453);
  return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
void main(){
  // aTuft: which side (0 or 1), top (1) or foot (0), which picture, and how tall (all 0 to 255)
  float side = aTuft.x, top = aTuft.y, tall = aTuft.w / 16.0;
  // position.z is how high the ground stands under it
  vec2 root = position.xy; float base = position.z;
  float lie = 0.0;
  vec2 g = root / vec2(520.0, 380.0) - uTime * vec2(0.055, 0.012);
  float blow = smoothstep(0.42, 0.8, broad(g, 5.0) * 0.55 + broad(g, 11.0) * 0.3 + broad(g, 23.0) * 0.15);
  float lean = (0.6 + 3.4 * blow) * (0.7 + 0.3 * sin(uTime * 3.1 + root.x * 0.13 + root.y * 0.07)) + sin(uTime * 1.7 + root.x * 0.21) * 0.5;
  // a storm presses it all down one way and shakes it
  lean = mix(lean, sign(uWind) * (4.2 + 2.4 * blow + 1.1 * sin(uTime * 7.3 + root.x * 0.09 + root.y * 0.05)), abs(uWind));
  float push = 0.0;
  for (int i = 0; i < ${FEET}; i++) {
    vec2 d = (root - uFeet[i].xy) * vec2(1.0, 1.5);
    float k = max(0.0, 1.0 - length(d) / max(uFeet[i].z, 0.001)) * step(0.001, uFeet[i].z);
    push += sign(d.x + 0.01) * k * 7.0; lie = max(lie, k * 0.62);
  }
  // a shorter tuft, or one lying down, is the same picture sunk into the ground, so its pixels stay the size they are
  float h = tall - lie * 11.0;
  vec3 p = vec3(root.x + (side - 0.5) * 16.0 + top * (lean * tall / 8.0 + push), root.y, h - (1.0 - top) * 14.0);
  float s;
  vec4 v = straight(modelViewMatrix, vec3(p.xy, p.z + base), s);
  gl_Position = projectionMatrix * v;
  vP = p;
  vT = vec2((floor(aTuft.z + 0.5) + side) * 16.0, (1.0 - top) * 14.0);
  // what it is lit by, worked out at its foot. The pixels add what has to be read from a picture
  vFoot = flatAt(root); vRoot = vec4(root, aFrom); vLie = lie;
  vSun = mix(0.72, 1.16 + blow * 0.22, top);
  vLit = uSkyLight * mix(0.8, 1.0, top);
  for (int i = 0; i < ${LAMPS}; i++) {
    float a = max(0.0, 1.0 - length(vec3(root, base) - uLampAt[i].xyz) * uLampAt[i].w) * step(0.000001, uLampAt[i].w);
    vLit += uLampC[i] * a * a * mix(0.7, 1.15, top);
  }
}`;
export const FRAG_MEADOW = COMMON + `
in vec2 vT; in vec3 vP; in vec4 vRoot; in vec3 vFoot; in vec3 vLit; in float vSun; in float vLie;
uniform sampler2D uTufts; uniform vec2 uTuftSize; uniform sampler2D uGround; uniform sampler2D uOver; uniform vec4 uOverRect;
${SHADE_AT}
uniform vec3 uSunLight;
out vec4 o;
void main(){
  // where something is drawn on the ground at its foot the tuft lies down: its picture sinks, as in VERT_MEADOW
  vec2 ov = (vRoot.xy - uOverRect.xy) / uOverRect.zw;
  float drawn = 0.0;
  if (all(greaterThan(ov, vec2(0.0))) && all(lessThan(ov, vec2(1.0))))
    drawn = textureLod(uOver, vec2(ov.x, ov.y / 3.0), 0.0).a + textureLod(uOver, vec2(ov.x, (ov.y + 1.0) / 3.0), 0.0).a;
  float row = vT.y - max(0.0, clamp(drawn * 2.0, 0.0, 1.0) - vLie) * 11.0;
  if (row < 0.0) discard;
  vec4 t = textureLod(uTufts, (floor(vec2(vT.x, row)) + 0.5) / uTuftSize, 0.0);
  if (t.a < 0.5) discard;
  vec3 shade = shadeAt(vFoot);
  float sun = (1.0 - max(shade.r, shade.b)) * clouds(vRoot.xy);
  vec3 col = textureLod(uGround, (vRoot.zw + 0.5) / uArea, 0.0).rgb * (vLit + uSunLight * sun * vSun) * mix(vec3(0.5, 0.62, 0.74), vec3(1.5, 1.42, 0.98), t.r);
  col = air(col, vP, 1.0);
  col = mix(col, uFog, smoothstep(64.0, 520.0, outside(vP.xy)));
  o = vec4(col, 1.0);
}`;
