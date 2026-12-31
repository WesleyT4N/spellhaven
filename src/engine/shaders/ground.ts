// The ground's shaders: the tiles with their relief, the ledges, the water, the wet and what is drawn on it all, and the two
// that work the relief out from an area's picture when it comes on (stageGround.ts).
import { LIT, SHADE_AT, UNPACK } from './common';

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
