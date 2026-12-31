// The shaders of what stands on the stage: cards and models, the ink's own picture of the models, the sheet that floats in front, the
// balls of light, and all of it upside down in the water.
import { CARD, COMMON, LIT, SHADE_AT, STRAIGHT, UNPACK } from './common';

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
