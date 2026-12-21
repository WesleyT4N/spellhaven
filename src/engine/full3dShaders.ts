// The look of the full 3D stage (full3d.ts), as shaders: everything is drawn in three flat tones (lit, base, shade)
// with crisp edges between them, lit by the sun or moon, its shadow map and up to LAMPS lamps, and faded into the haze.
//
// Places are in the stage's world: x across the map, y up, z down the map, in map pixels.
//
// Every solid thing leaves a number in the picture's alpha: what it is (8 a thing) plus which inked part of it. The
// ink pass draws a line wherever two neighbours' numbers differ. Numbers under 8 (grass, sprites, particles, the
// sky) never get a line of their own.

export const LAMPS = 16;

/** What every shader knows. */
const HEAD = `precision highp float; precision highp int; precision highp sampler2DShadow;
uniform float uTime; uniform vec3 uEye; uniform mat4 uViewProj; uniform float uNight; uniform float uBack;
`;

/** The light and the air. */
const LIGHT = `
uniform vec3 uSun; uniform vec3 uLit; uniform vec3 uShade; uniform vec3 uHorizon; uniform vec2 uHaze;
uniform sampler2DShadow uShadowMap; uniform mat4 uShadowMat; uniform float uShadowOn; uniform vec4 uShadowAt;
uniform vec4 uLampAt[${LAMPS}]; uniform vec3 uLampCol[${LAMPS}]; uniform int uLampN;
// how far toward the sun a point's shadow is looked up from: a figure clears its own height, so a hat leaves its wearer's face in the light
float gClear = 0.0;
// how much of the sun reaches a point: 0 or 1, with an edge a pixel wide
float sunAt(vec3 p, vec3 n){
  if (uShadowOn < 0.5) return 1.0;
  vec4 q = uShadowMat * vec4(p + n * 1.6 + uSun * gClear, 1.0);
  vec3 s = q.xyz * 0.5 + 0.5;
  float e = uShadowAt.x * 0.75;
  float v = texture(uShadowMap, s + vec3(-e, -e * 0.4, 0.0)) + texture(uShadowMap, s + vec3(e * 0.4, -e, 0.0)) + texture(uShadowMap, s + vec3(e, e * 0.4, 0.0)) + texture(uShadowMap, s + vec3(-e * 0.4, e, 0.0));
  float far = smoothstep(0.42, 0.5, max(abs(s.x - 0.5), abs(s.y - 0.5)));
  return mix(smoothstep(0.3, 0.7, v * 0.25), 1.0, far);
}
// the lamps, in rings of light: near, further off, and the last of it
vec3 lampsAt(vec3 p, vec3 n){
  vec3 sum = vec3(0.0);
  for (int i = 0; i < uLampN; i++) {
    vec3 d = uLampAt[i].xyz - p; float r = length(d) * uLampAt[i].w;
    if (r >= 1.0) continue;
    float w = 0.03, k = 0.30 * smoothstep(0.0, w, 0.98 - r) + 0.30 * smoothstep(0.0, w, 0.68 - r) + 0.42 * smoothstep(0.0, w, 0.38 - r);
    float t = dot(n, normalize(d));
    sum += uLampCol[i] * k * mix(0.35, 1.0, smoothstep(-0.05, 0.05, t));
  }
  // several lamps, or one very near, never burn a colour out
  return sum * 1.05 / (1.0 + 0.55 * max(sum.r, max(sum.g, sum.b)));
}
vec3 hazed(vec3 c, vec3 p){ return mix(c, uHorizon, smoothstep(uHaze.x, uHaze.y, distance(p, uEye))); }
`;
/** A colour in its three tones, lit (a pixel shader's: the edge between two tones is a pixel wide). */
const CEL = `
vec3 cel(vec3 li, vec3 ba, vec3 da, vec3 p, vec3 n, float shine){
  float l = dot(n, uSun), w = max(fwidth(l), 0.002);
  float on = clamp((l - 0.05) / w + 0.5, 0.0, 1.0);
  if (on > 0.0) on *= sunAt(p, n);
  float hi = clamp((l - 0.78) / w + 0.5, 0.0, 1.0) * on;
  vec3 c = mix(da * uShade, mix(ba, li, hi) * uLit, on);
  c += mix(ba, li, 0.4) * lampsAt(p, n) * mix(1.0, 0.16, on * min(1.0, dot(uLit, vec3(0.34))));
  // what shines by itself (a window, a flame) is warmer after dark
  return mix(c, max(ba, li) * mix(vec3(1.0), vec3(1.18, 0.92, 0.58), uNight), shine);
}
`;
/** The number a thing leaves for the ink. */
const NUMBER = `float numbered(float thing, float part){ return (floor(thing + 0.5) * 8.0 + mod(floor(part + 0.5), 8.0)) / 255.0; }
`;
/** What stands between the camera and the mage is cut away in a round window over him. */
const WINDOW = `uniform vec4 uWindow;
void cut(){
  if (uWindow.z > 0.5 && 1.0 / gl_FragCoord.w < uWindow.w && distance(gl_FragCoord.xy, uWindow.xy) < uWindow.z) discard;
}
`;
/** Soft noise from a picture: .r and .g smooth noise at two sizes, .b how far a cobble's edge is, .a which cobble it is. */
const NOISE = `uniform sampler2D uNoise;
`;
/** The lawn's colour at a point, shared by the ground and the grass standing on it. */
const LAWN = `
void lawn(vec2 p, out vec3 li, out vec3 ba, out vec3 da){
  float a = texture(uNoise, p / 610.0).r, b = texture(uNoise, p / 260.0 + 0.37).g;
  float t = a * 0.7 + b * 0.3;
  vec3 x = vec3(0.40, 0.64, 0.27), y = vec3(0.49, 0.71, 0.29), z = vec3(0.60, 0.77, 0.33);
  float w = 0.012;
  ba = mix(x, y, smoothstep(0.44 - w, 0.44 + w, t)); ba = mix(ba, z, smoothstep(0.57 - w, 0.57 + w, t));
  li = ba * 1.08 + vec3(0.03, 0.03, 0.0); da = ba * vec3(0.55, 0.66, 0.72);
}
`;

// ---------------------------------------------------------------- the ground
export const GROUND_VERT = `${HEAD}
in vec3 position; in vec3 aN;
out vec3 vP; out vec3 vN;
void main(){ vP = position; vN = aN; gl_Position = uViewProj * vec4(position, 1.0); }`;
export const GROUND_FRAG = `${HEAD}${LIGHT}${CEL}${NUMBER}${WINDOW}${NOISE}${LAWN}
in vec3 vP; in vec3 vN;
uniform sampler2D uKindsA; uniform sampler2D uKindsB; uniform vec3 uGrid; uniform float uSea; uniform float uRock;
uniform sampler2D uOver; uniform vec4 uOverRect; uniform float uPlain; uniform vec4 uRoom;
out vec4 o;
void main(){
  // a room's floor ends at its walls, with nothing beyond
  if (uRoom.z > uRoom.x && (vP.x < uRoom.x || vP.z < uRoom.y || vP.x > uRoom.z || vP.z > uRoom.w)) { o = vec4(uHorizon, 0.0); return; }
  if (uRock > 0.5 && vP.y > 9.0) cut();
  vec2 p = vP.xz;
  vec4 nz = texture(uNoise, p / 170.0), nf = texture(uNoise, p / 61.0);
  // the edges between one kind of ground and the next wander
  vec2 q = p + (vec2(nz.r, nz.g) - 0.5) * 20.0 + (vec2(nf.g, nf.r) - 0.5) * 7.0;
  vec2 uv = (q / 32.0 + uGrid.z + 0.5) / uGrid.xy;
  vec4 a = texture(uKindsA, uv), b = texture(uKindsB, uv);
  float k[9]; k[0] = a.r; k[1] = a.g; k[2] = a.b; k[3] = a.a; k[4] = b.r; k[5] = b.g; k[6] = b.b; k[7] = b.a;
  k[8] = max(0.0, 1.0 - a.r - a.g - a.b - a.a - b.r - b.g - b.b - b.a);
  int top = 0; float best = -1.0, next = -1.0;
  for (int i = 0; i < 9; i++) { if (k[i] > best) { next = best; best = k[i]; top = i; } else if (k[i] > next) next = k[i]; }
  float gap = best - next, fw = max(fwidth(q.x) + fwidth(q.y), 0.02), away = distance(vP, uEye), near = 1.0 - smoothstep(520.0, 900.0, away - uBack);
  vec3 n = normalize(vN), li, ba, da;
  vec3 gl, gb, gd; lawn(p, gl, gb, gd);
  if (top == 0) { li = gl; ba = gb; da = gd; }
  else if (top == 1 || top == 3) { // earth, and the bed of still water
    ba = vec3(0.76, 0.60, 0.41); float t = nz.g * 0.6 + nf.r * 0.4;
    ba *= 1.0 - 0.09 * smoothstep(0.49, 0.51, t); ba += vec3(0.05, 0.05, 0.03) * smoothstep(0.615, 0.63, nz.r);
    float peb = smoothstep(5.2, 5.9, texture(uNoise, p / 256.0).b * 16.0) * step(0.86, texture(uNoise, p / 256.0).a); // a few pebbles
    ba = mix(ba, vec3(0.86, 0.77, 0.64), peb * near);
    if (top == 3) ba = vec3(0.62, 0.55, 0.40);
    li = ba * 1.08; da = ba * vec3(0.60, 0.58, 0.72);
  } else if (top == 2) { // cobbles: rounded stones in darker joints
    vec4 c = texture(uNoise, p / 176.0); float e = c.b * 11.0, w = fw * 0.7 + 0.12;
    vec3 stone = mix(vec3(0.70, 0.68, 0.70), vec3(0.80, 0.76, 0.72), step(0.4, c.a)); stone = mix(stone, vec3(0.62, 0.62, 0.68), step(0.78, c.a));
    float body = smoothstep(1.0 - w, 1.0 + w, e);
    vec3 far_ = vec3(0.70, 0.67, 0.67);
    ba = mix(vec3(0.50, 0.46, 0.49), stone, body); ba += vec3(0.05) * smoothstep(3.2 - w, 3.2 + w, e);
    ba = mix(far_, ba, near); li = ba * 1.07; da = ba * vec3(0.60, 0.61, 0.76);
  } else if (top == 4) { // the forest's floor: moss and fallen leaves
    float t = nz.r * 0.55 + nf.g * 0.45;
    ba = mix(vec3(0.33, 0.47, 0.25), vec3(0.42, 0.54, 0.27), smoothstep(0.49, 0.51, t)); ba = mix(ba, vec3(0.50, 0.45, 0.27), smoothstep(0.60, 0.615, nz.g) * (1.0 - smoothstep(260.0, 560.0, away)));
    vec4 c = texture(uNoise, p / 150.0 + 0.21); ba = mix(ba, vec3(0.66, 0.50, 0.26), near * smoothstep(4.6, 5.4, c.b * 16.0) * step(0.8, c.a));
    li = ba * 1.1; da = ba * vec3(0.52, 0.60, 0.72);
  } else if (top == 5) { // boards
    vec2 r = vec2(p.x, p.y) / vec2(1.0, 10.0); float row = floor(r.y), f = fract(r.y) * 10.0, off = fract(sin(row * 91.7) * 437.5) * 60.0, seg = floor((p.x + off) / 60.0), s = mod(p.x + off, 60.0);
    float tone = fract(sin(row * 12.9 + seg * 78.2) * 4375.5);
    ba = mix(vec3(0.66, 0.46, 0.30), vec3(0.76, 0.55, 0.36), tone); ba *= 1.0 - 0.07 * step(0.55, texture(uNoise, vec2(p.x / 340.0, p.y / 40.0)).r);
    float line = min(min(f, 10.0 - f), min(s, 60.0 - s)); ba = mix(vec3(0.38, 0.24, 0.18), ba, clamp((line - 0.45) / max(fw * 0.6, 0.08), 0.0, 1.0));
    li = ba * 1.08; da = ba * vec3(0.60, 0.56, 0.72);
  } else if (top == 6) { // sand, with the wind's ripples, darker where the sea has just been
    ba = vec3(0.94, 0.84, 0.62); float s = sin(p.y * 0.32 + nz.r * 14.0 + p.x * 0.05);
    ba *= 1.0 - 0.045 * smoothstep(0.55, 0.7, s) * near; ba -= vec3(0.02, 0.03, 0.05) * smoothstep(0.52, 0.54, nz.g);
    ba = mix(ba, ba * vec3(0.80, 0.76, 0.74), 1.0 - smoothstep(2.6, 3.2, vP.y - uSea + nf.r * 2.0));
    li = ba * 1.05; da = ba * vec3(0.68, 0.66, 0.82);
  } else if (top == 7) { // flat stone
    float t = nz.r * 0.6 + nf.g * 0.4; ba = mix(vec3(0.57, 0.55, 0.60), vec3(0.66, 0.63, 0.66), smoothstep(0.48, 0.50, t));
    vec4 c = texture(uNoise, p / 520.0); ba *= 1.0 - 0.14 * near * (1.0 - smoothstep(0.5 , 0.75 + fw * 0.4, c.b * 32.0));
    li = ba * 1.08; da = ba * vec3(0.60, 0.60, 0.76);
  } else { // the rock of the mine's walls: a lit top, banded sides
    ba = vec3(0.43, 0.38, 0.48); float s = fract((vP.y + nz.r * 14.0) / 13.0);
    ba *= 1.0 - 0.14 * step(0.5, s) * step(n.y, 0.8); ba = mix(ba, vec3(0.30, 0.26, 0.37), step(0.85, n.y));
    li = ba * 1.1; da = ba * vec3(0.55, 0.55, 0.75);
  }
  // a steep bank shows the earth under the grass, in layers
  if (top == 0 || top == 4) {
    float steep = smoothstep(0.80, 0.78, n.y);
    vec3 e = vec3(0.62, 0.46, 0.33) * (1.0 - 0.13 * step(0.5, fract((vP.y + nz.g * 9.0) / 9.0)));
    ba = mix(ba, e, steep); li = mix(li, e * 1.1, steep); da = mix(da, e * vec3(0.58, 0.56, 0.72), steep);
  }
  // the lip where one kind of ground ends: a darker line on the lower side
  if (top != 8) { float lip = 1.0 - smoothstep(0.10, 0.10 + fw * 0.05, gap); float dark = lip * near * (top == 0 ? 0.0 : 0.20); ba *= 1.0 - dark; li *= 1.0 - dark; da *= 1.0 - dark * 0.6; }
  // what the scene painted on the ground, and what shines on it
  vec4 shine = vec4(0.0);
  vec2 ov = (p - uOverRect.xy) / uOverRect.zw;
  if (uPlain < 0.5 && ov.x > 0.0 && ov.y > 0.0 && ov.x < 1.0 && ov.y < 1.0) {
    vec4 t = textureLod(uOver, vec2(ov.x, ov.y / 3.0), 0.0);
    if (t.a > 0.0) { li = li * (1.0 - t.a) + t.rgb; ba = ba * (1.0 - t.a) + t.rgb; da = da * (1.0 - t.a) + t.rgb * vec3(0.6, 0.6, 0.75); }
    shine = textureLod(uOver, vec2(ov.x, (ov.y + 1.0) / 3.0), 0.0);
    vec4 f = textureLod(uOver, vec2(ov.x, (ov.y + 2.0) / 3.0), 0.0);
    shine = shine * (1.0 - f.a) + f;
  }
  // under water it is dimmer
  float deep = clamp((uSea - vP.y) / 20.0, 0.0, 1.0);
  vec3 c = cel(li, ba, da, vP, n, 0.0);
  c = mix(c, c * vec3(0.45, 0.72, 0.80), deep);
  c = c * (1.0 - shine.a) + shine.rgb;
  o = vec4(hazed(c, vP), numbered(1.0, uRock > 0.5 && vP.y > 14.0 ? 2.0 : 0.0));
}`;

// ---------------------------------------------------------------- the grass: tufts of blades that lean in the wind and away from who walks through
export const GRASS_VERT = `${HEAD}${LIGHT}${NOISE}${LAWN}
in vec3 position; in vec4 iAt; in float iOwn;
uniform vec3 uWalker; uniform sampler2D uOver; uniform vec4 uOverRect; uniform float uReach;
out vec3 vC;
void main(){
  float away = distance(iAt.xyz, uEye), s = iAt.w * (1.0 - smoothstep(uReach * 0.7, uReach, away - uBack));
  // nothing grows through what is painted on the ground (a garden's soil)
  vec2 ov = (iAt.xz - uOverRect.xy) / uOverRect.zw;
  if (s > 0.0 && ov.x > 0.0 && ov.y > 0.0 && ov.x < 1.0 && ov.y < 1.0 && textureLod(uOver, vec2(ov.x, ov.y / 3.0), 0.0).a > 0.5) s = 0.0;
  if (s <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float turn = iOwn * 40.0, c = cos(turn), d = sin(turn), h = position.y;
  vec3 p = vec3(position.x * c - position.z * d, h, position.x * d + position.z * c) * s;
  float gust = textureLod(uNoise, iAt.xz / 520.0 - uTime * vec2(0.055, 0.02), 0.0).r;
  float lean = h * h * 0.045 * ((gust - 0.42) * 3.0 + 0.25 * sin(uTime * 2.6 + iOwn * 30.0));
  p.xz += vec2(0.9, 0.35) * lean * s;
  vec2 off = iAt.xz - uWalker.xz; float push = 1.0 - smoothstep(4.0, 17.0, length(off));
  p.xz += normalize(off + 0.001) * push * h * 0.8; p.y *= 1.0 - 0.45 * push;
  vec3 at = iAt.xyz + p, li, ba, da; lawn(iAt.xz, li, ba, da);
  float on = sunAt(iAt.xyz + vec3(0.0, 2.0, 0.0), vec3(0.0, 1.0, 0.0)) * step(0.05, uSun.y), tip = h / 9.0;
  // the wind shows as a paler wave running over the lawn
  vec3 bright = mix(ba, li * 1.08 + vec3(0.05, 0.05, 0.0), tip * 0.75 + smoothstep(0.55, 0.62, gust) * tip * 0.5);
  if (iOwn > 0.985 && position.y > 6.0) bright = iOwn > 0.9925 ? vec3(1.0, 0.96, 0.88) : vec3(1.0, 0.80, 0.32); // a flower here and there
  vC = mix(mix(da, ba, tip * 0.4) * uShade, bright * uLit, on) + bright * lampsAt(iAt.xyz + vec3(0.0, 4.0, 0.0), vec3(0.0, 1.0, 0.0)) * mix(1.0, 0.16, on);
  vC = hazed(vC, at);
  gl_Position = uViewProj * vec4(at, 1.0);
}`;
export const GRASS_FRAG = `${HEAD}
in vec3 vC; out vec4 o;
void main(){ o = vec4(vC, 0.0); }`;

// ---------------------------------------------------------------- the water
export const WATER_VERT = `${HEAD}
in vec3 position; uniform float uSea; out vec3 vP; out float vDeep;
void main(){ vDeep = uSea - position.y; vP = vec3(position.x, uSea, position.z); gl_Position = uViewProj * vec4(vP, 1.0); }`;
export const WATER_FRAG = `${HEAD}${LIGHT}${CEL}${NOISE}
in vec3 vP; in float vDeep; uniform vec3 uZenith;
out vec4 o;
void main(){
  if (vDeep < -0.4) discard;
  vec2 p = vP.xz; float t = uTime;
  float wob = texture(uNoise, p / 150.0 + t * vec2(0.012, 0.008)).r;
  float d = vDeep + (wob - 0.5) * 5.0;
  // flat steps from the shallows to the deep
  vec3 c = mix(vec3(0.42, 0.80, 0.78), vec3(0.24, 0.62, 0.74), smoothstep(5.6, 6.0, d)); c = mix(c, vec3(0.15, 0.47, 0.67), smoothstep(13.6, 14.4, d));
  // a slow net of light on the surface
  vec2 q = p / 210.0 + (texture(uNoise, p / 330.0 + t * 0.01).rg - 0.5) * 0.16;
  float net = min(texture(uNoise, q + t * vec2(0.010, 0.006)).b, texture(uNoise, q * 1.27 + 0.4 - t * vec2(0.008, 0.004)).b) * 16.0;
  float fade = 1.0 - smoothstep(300.0, 900.0, distance(vP, uEye) - uBack);
  c = mix(c, c * 1.10 + 0.06, (1.0 - smoothstep(0.35, 0.6, net)) * fade * smoothstep(3.0, 8.0, d));
  // the sky on it, more the flatter it is looked at
  vec3 e = normalize(uEye - vP); float f = pow(1.0 - max(0.0, e.y), 4.0);
  c = mix(c, mix(uHorizon, uZenith, 0.35) / max(uLit, vec3(0.2)), f * 0.6);
  // foam: a line on the shore and two that come in to it
  float w = fwidth(vDeep) + 0.05, shore = 1.0 - smoothstep(1.1, 1.1 + w, vDeep + (wob - 0.5) * 1.6);
  float roll = fract(vDeep * 0.13 + t * 0.16 + wob * 0.5), line = smoothstep(0.80, 0.84, roll) * (1.0 - smoothstep(0.94, 0.98, roll)) * (1.0 - smoothstep(7.0, 10.0, vDeep)) * step(0.42, texture(uNoise, p / 96.0 + t * 0.01).g);
  float foam = max(shore, line * 0.75);
  float on = sunAt(vP, vec3(0.0, 1.0, 0.0));
  c = mix(c, vec3(0.97, 1.0, 1.0), foam);
  vec3 lamp = lampsAt(vP, vec3(0.0, 1.0, 0.0));
  c = c * mix(uShade, uLit, on) + c * lamp;
  // the sun or moon winks off it
  float wink = smoothstep(0.70, 0.72, texture(uNoise, p / 47.0 + t * vec2(0.03, -0.02)).r * texture(uNoise, p / 71.0 - t * vec2(0.02, 0.013)).g * 1.75) * fade * on;
  c += uLit * wink * 0.35;
  float a = mix(0.55, 0.9, smoothstep(0.0, 9.0, vDeep)); a = max(a, foam);
  o = vec4(hazed(c, vP), a);
}`;

// ---------------------------------------------------------------- figures: rigid parts on bones, or many of one standing still
const FIGURE_IN = `in vec3 position; in vec3 normal; in vec4 aPart; in vec3 aLight; in vec3 aBase; in vec3 aDark;
`;
/** One figure moved by its bones. `uAt`: x, y up, z, size. */
const BONED = (bones: number): string => `uniform vec4 uBones[${bones * 3}]; uniform vec4 uAt; uniform float uId;
vec3 byBone(vec4 q, int b){ return vec3(dot(uBones[b * 3], q), dot(uBones[b * 3 + 1], q), dot(uBones[b * 3 + 2], q)); }
void stand(out vec3 p, out vec3 n){ int b = int(aPart.x + 0.5); p = byBone(vec4(position, 1.0), b) * uAt.w + uAt.xyz; n = normalize(byBone(vec4(normal, 0.0), b)); }
float thing(){ return uId; }
float alight(){ return 1.0; }
`;
/** Many standing figures in one draw. `iAt`: x, y up, z, size; `iTurn`: cosine and sine of its turn, how much it sways, its number. */
const PLANTED = `in vec4 iAt; in vec4 iTurn;
void stand(out vec3 p, out vec3 n){
  // a tree or a bush the camera comes right up to makes room for it
  float room = iTurn.z > 0.5 ? smoothstep(50.0, 130.0, distance(uEye.xz, iAt.xz)) : 1.0;
  vec3 q = position * iAt.w * room;
  p = vec3(q.x * iTurn.x + q.z * iTurn.y, q.y, q.z * iTurn.x - q.x * iTurn.y);
  n = normalize(vec3(normal.x * iTurn.x + normal.z * iTurn.y, normal.y, normal.z * iTurn.x - normal.x * iTurn.y));
  float up = q.y * 0.012; up *= up * iTurn.z;
  p.x += up * (sin(uTime * 1.1 + iAt.x * 0.013 + iAt.z * 0.009) + 0.4 * sin(uTime * 2.7 + iAt.x * 0.05 + q.y * 0.08));
  p.z += up * 0.5 * sin(uTime * 1.4 + iAt.z * 0.021 + q.x * 0.05);
  p += iAt.xyz;
}
float thing(){ return mod(iTurn.w, 64.0); }
// a building's windows are dark by day and lit after dusk; a fire always burns (64 and up)
float alight(){ return max(step(63.5, iTurn.w), mix(0.12, 1.0, uNight)); }
`;
const figureVert = (how: string): string => `${HEAD}${FIGURE_IN}${how}
out vec3 vP; out vec3 vN; out vec3 vLi; out vec3 vBa; out vec3 vDa; flat out vec3 vI; out float vOpen;
void main(){
  stand(vP, vN); vOpen = aPart.w / 255.0; vLi = aLight; vBa = aBase; vDa = aDark; vI = vec3(thing(), aPart.y, aPart.z / 255.0 * alight());
  gl_Position = uViewProj * vec4(vP, 1.0);
}`;
const figureDepth = (how: string): string => `${HEAD}uniform mat4 uShadowMat;
${FIGURE_IN}${how}
void main(){ vec3 p, n; stand(p, n); gl_Position = uShadowMat * vec4(p, 1.0); }`;
export const ACTOR_VERT = (bones: number): string => figureVert(BONED(bones));
export const ACTOR_DEPTH = (bones: number): string => figureDepth(BONED(bones));
export const PLANT_VERT = figureVert(PLANTED);
export const PLANT_DEPTH = figureDepth(PLANTED);
/** Only the depth is wanted, but WebGL draws nothing at all for a shader that gives no colour to a picture that has one. */
export const DEPTH_FRAG = `precision mediump float; out vec4 o; void main(){ o = vec4(1.0); }`;
export const FIGURE_FRAG = (cut: boolean): string => `${HEAD}${LIGHT}${CEL}${NUMBER}${WINDOW}
in vec3 vP; in vec3 vN; in vec3 vLi; in vec3 vBa; in vec3 vDa; flat in vec3 vI; in float vOpen;
uniform vec4 uTint; uniform float uFade; uniform float uGlow;
out vec4 o;
void main(){
  ${cut ? 'cut();' : ''}
  if (uFade > 0.0 && fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.7548777, 0.5698403))) < uFade) discard;
  vec3 n = normalize(gl_FrontFacing ? vN : -vN);
  ${cut ? '' : 'gClear = 34.0;'}
  float g = vI.z * uGlow;
  // nooks go toward a cool violet, in two steps
  float w = max(fwidth(vOpen), 0.004); vec3 nook = mix(vec3(0.60, 0.55, 0.72), vec3(1.0), 0.5 * clamp((vOpen - 0.34) / w + 0.5, 0.0, 1.0) + 0.5 * clamp((vOpen - 0.60) / w + 0.5, 0.0, 1.0));
  vec3 c = cel(mix(vLi * nook, uTint.rgb, uTint.a), mix(vBa * nook, uTint.rgb, uTint.a), mix(vDa * nook, uTint.rgb * 0.8, uTint.a), vP, n, g);
  ${cut ? '' : `// a rim of light on who moves, so they stand out from what is behind them
  float rim = 1.0 - max(0.0, dot(n, normalize(uEye - vP))); c += uLit * mix(vBa, vec3(1.0), 0.3) * 0.22 * smoothstep(0.66, 0.70, rim) * step(0.0, dot(n, uSun) + 0.25);`}
  o = vec4(hazed(c, vP), uFade > 0.0 ? 0.0 : numbered(vI.x, vI.y));
}`;

// ---------------------------------------------------------------- the flat game's own art: a model's faces, and pictures that turn to the camera
/** Nine numbers a corner after its place: u, v; atlas + 2 * number; sway; glow; fade. */
export const FACE_VERT = `${HEAD}
in vec3 position; in vec2 aUv; in vec4 aHow;
out vec3 vP; out vec2 vUv; flat out float vTex; flat out float vThing; out float vGlow; out float vFade;
void main(){
  vP = position; vP.x += aHow.y * sin(uTime * 1.3 + position.x * 0.02 + position.z * 0.013);
  vUv = aUv; vTex = mod(aHow.x, 2.0); vThing = floor(aHow.x / 2.0); vGlow = aHow.z; vFade = aHow.w;
  gl_Position = uViewProj * vec4(vP, 1.0);
}`;
const PIXELS = `uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
vec4 pixel(sampler2D t, vec2 px, vec2 size){
  vec2 w = max(fwidth(px), vec2(0.001)), f = fract(px), k = clamp((f - 1.0 + w * 0.5) / w, 0.0, 0.5) + clamp((f - w * 0.5) / w, -0.5, 0.0);
  return textureLod(t, (floor(px) + 0.5 + k) / size, 0.0);
}
vec4 art(float which, vec2 px){ return which < 0.5 ? pixel(uAtlas0, px, uSize0) : pixel(uAtlas1, px, uSize1); }
`;
export const FACE_FRAG = `${HEAD}${LIGHT}${CEL}${NUMBER}${WINDOW}${PIXELS}
in vec3 vP; in vec2 vUv; flat in float vTex; flat in float vThing; in float vGlow; in float vFade;
out vec4 o;
void main(){
  cut();
  vec4 t = art(vTex, vUv);
  if (t.a < 0.5) discard;
  if (vFade > 0.0 && fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.7548777, 0.5698403))) < vFade) discard;
  vec3 n = normalize(cross(dFdx(vP), dFdy(vP))), c = t.rgb / t.a;
  c = cel(c * 1.1, c, c * vec3(0.62, 0.60, 0.78), vP, n, 0.0);
  if (vGlow > 0.0) c = mix(c, t.rgb * 1.15, min(1.0, vGlow));
  o = vec4(hazed(c, vP), numbered(vThing, 0.0));
}`;
export const FACE_DEPTH = `${HEAD}uniform mat4 uShadowMat;
in vec3 position; in vec2 aUv; in vec4 aHow; out vec2 vUv; flat out float vTex;
void main(){ vUv = aUv; vTex = mod(aHow.x, 2.0); gl_Position = uShadowMat * vec4(position, 1.0); }`;
export const ART_DEPTH_FRAG = `${HEAD}${PIXELS}
in vec2 vUv; flat in float vTex; out vec4 o; void main(){ if (art(vTex, vUv).a < 0.5) discard; o = vec4(1.0); }`;
/** A picture standing at a point, turned about the upright to face `uRight` (the camera, or the sun while shadows are drawn). `aOff`: across, up. */
const cardVert = (matrix: string): string => `${HEAD}uniform mat4 uShadowMat; uniform vec3 uRight;
in vec3 position; in vec2 aOff; in vec2 aUv; in vec4 aHow; out vec3 vP; out vec2 vUv; flat out float vTex; out float vGlow;
void main(){
  vP = position + uRight * (aOff.x + aHow.y * sin(uTime * 1.3 + position.x * 0.02)) + vec3(0.0, aOff.y, 0.0);
  vUv = aUv; vTex = mod(aHow.x, 2.0); vGlow = aHow.z;
  gl_Position = ${matrix} * vec4(vP, 1.0);
}`;
export const CARD_VERT = cardVert('uViewProj');
export const CARD_DEPTH = cardVert('uShadowMat');
export const CARD_FRAG = `${HEAD}${LIGHT}${CEL}${PIXELS}
in vec3 vP; in vec2 vUv; flat in float vTex; in float vGlow; out vec4 o;
void main(){
  vec4 t = art(vTex, vUv);
  if (t.a < 0.5) discard;
  float on = sunAt(vP + vec3(uSun.x, 0.0, uSun.z) * 9.0, vec3(0.0, 1.0, 0.0));
  vec3 c = t.rgb * (mix(uShade * vec3(0.72, 0.70, 0.86), uLit, on) + lampsAt(vP, vec3(0.0, 1.0, 0.0)));
  c = mix(c, t.rgb, min(1.0, vGlow));
  o = vec4(hazed(c, vP), 0.0);
}`;

// ---------------------------------------------------------------- balls of light, and the sky
export const GLOW_VERT = `${HEAD}uniform vec3 uRight; uniform vec3 uUp;
in vec3 position; in vec3 aCorner; in vec3 aCol; out vec2 vQ; out vec3 vCol;
void main(){ vQ = aCorner.xy; vCol = aCol; gl_Position = uViewProj * vec4(position + (uRight * aCorner.x + uUp * aCorner.y) * aCorner.z, 1.0); }`;
export const GLOW_FRAG = `precision highp float; in vec2 vQ; in vec3 vCol; out vec4 o;
void main(){ float d = length(vQ), w = fwidth(d) + 0.02; float a = 0.30 * (1.0 - smoothstep(1.0 - w, 1.0, d)) + 0.35 * (1.0 - smoothstep(0.62 - w, 0.62, d)) + 0.35 * (1.0 - smoothstep(0.32 - w, 0.32, d)); o = vec4(vCol * a, 0.0); }`;

export const FULL_VERT = `in vec3 position; out vec2 vUV; void main(){ vUV = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }`;
export const SKY_FRAG = `${HEAD}${NOISE}
in vec2 vUV; uniform mat4 uUnproject; uniform vec3 uSun; uniform vec3 uZenith; uniform vec3 uHorizon; uniform vec3 uCloud; uniform float uOpen;
out vec4 o;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec4 f = uUnproject * vec4(vUV * 2.0 - 1.0, 1.0, 1.0); vec3 d = normalize(f.xyz / f.w - uEye);
  if (uOpen < 0.5) { o = vec4(uHorizon, 0.0); return; }
  float up = max(0.0, d.y);
  vec3 c = mix(uHorizon, uZenith, smoothstep(0.0, 0.55, pow(up, 0.75)));
  // stars, then the sun or the moon with a ring of light
  vec2 s = d.xz / (abs(d.y) + 0.35) * 46.0; vec2 cell = floor(s); float h = hash(cell);
  if (uNight > 0.2 && h > 0.93) { float r = length(fract(s) - 0.5 - (vec2(hash(cell + 7.0), hash(cell + 3.0)) - 0.5) * 0.6); c += vec3(0.9, 0.95, 1.0) * uNight * (1.0 - smoothstep(0.05, 0.10, r)) * (0.6 + 0.4 * sin(uTime * 2.0 + h * 900.0)) * smoothstep(0.02, 0.2, d.y); }
  float a = acos(clamp(dot(d, uSun), -1.0, 1.0)); vec3 disc = mix(vec3(1.0, 0.95, 0.76), vec3(0.93, 0.95, 1.0), uNight);
  c = mix(c, disc, 0.16 * (1.0 - smoothstep(0.17, 0.175, a))); c = mix(c, disc, 0.25 * (1.0 - smoothstep(0.095, 0.10, a))); c = mix(c, disc, 1.0 - smoothstep(0.055, 0.058, a));
  // heaps of cloud with flat feet, in two tones
  if (d.y > 0.01) {
    vec2 q = d.xz / (d.y + 0.16) * 0.13 + uTime * vec2(0.0011, 0.0004);
    float m = texture(uNoise, q).r * 0.62 + texture(uNoise, q * 2.7 + 0.3).g * 0.28 + texture(uNoise, q * 6.1).r * 0.10, w = fwidth(m) + 0.002;
    float n2 = texture(uNoise, q + uSun.xz * 0.012 + vec2(0.0, 0.01)).r * 0.62 + texture(uNoise, q * 2.7 + 0.3 + uSun.xz * 0.03).g * 0.28;
    float body = smoothstep(0.555 - w, 0.555 + w, m) * smoothstep(0.01, 0.12, d.y);
    vec3 cc = mix(uCloud * vec3(0.84, 0.88, 0.96), uCloud, smoothstep(0.0, 0.01, m - 0.03 - n2 + 0.02));
    c = mix(c, cc, body * 0.92);
  }
  // hills far off, in two blue layers
  float az = atan(d.x, -d.z);
  float r1 = 0.030 + 0.085 * texture(uNoise, vec2(az * 0.45, 0.13)).r + 0.030 * texture(uNoise, vec2(az * 1.4, 0.55)).g, r2 = 0.012 + 0.055 * texture(uNoise, vec2(az * 0.62 + 0.4, 0.71)).r;
  float e = fwidth(d.y) + 0.0008;
  c = mix(c, mix(uHorizon, uZenith, 0.42), 1.0 - smoothstep(r1 - e, r1 + e, d.y)); c = mix(c, mix(uHorizon, uZenith, 0.20), 1.0 - smoothstep(r2 - e, r2 + e, d.y));
  c = mix(c, uHorizon, 1.0 - smoothstep(-0.02, 0.012, d.y));
  o = vec4(c, 0.0);
}`;

// ---------------------------------------------------------------- the ink, and putting the picture together
/** A line wherever two things (or two inked parts of one) meet, half on each side, as wide as the nearer one is close. */
export const INK_FRAG = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform sampler2D uDepth; uniform vec2 uNearFar; uniform vec2 uPx; uniform vec3 uWide; uniform vec3 uInk; uniform vec3 uHorizon; uniform vec2 uHaze; uniform float uBack;
out vec4 o;
float away(vec2 at){ float z = textureLod(uDepth, at, 0.0).r * 2.0 - 1.0; return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x)); }
const vec2 D[12] = vec2[12](vec2(1.0, 0.0), vec2(0.866, 0.5), vec2(0.5, 0.866), vec2(0.0, 1.0), vec2(-0.5, 0.866), vec2(-0.866, 0.5), vec2(-1.0, 0.0), vec2(-0.866, -0.5), vec2(-0.5, -0.866), vec2(0.0, -1.0), vec2(0.5, -0.866), vec2(0.866, -0.5));
void main(){
  vec4 c = textureLod(uTex, vUV, 0.0); float id = floor(c.a * 255.0 + 0.5);
  // is anything else within reach at all? most of the picture stops here
  float r0 = uWide.x; vec2 s = uPx * r0; float any = 0.0;
  for (int i = 0; i < 12; i += 3) any += abs(textureLod(uTex, vUV + D[i] * s, 0.0).a - c.a) + abs(textureLod(uTex, vUV + D[i + 1] * s * 0.6, 0.0).a - c.a);
  if (any < 0.002) { o = vec4(c.rgb, 1.0); return; }
  float mine = away(vUV), sum = 0.0;
  for (int i = 0; i < 12; i++) {
    vec2 at = vUV + D[i] * s; float other = floor(textureLod(uTex, at, 0.0).a * 255.0 + 0.5);
    if (other == id) continue;
    float d = away(at), near = min(d, mine), top = d < mine ? other : id;
    if (top < 7.5) continue; // the nearer one is not inked
    if (top < 15.5 && min(other, id) < 7.5 && abs(d - mine) < 40.0) continue; // where a blade of grass goes into the ground
    // how wide a line is here, against how far this look reached
    float wide = clamp(uWide.y / near, uWide.z, 1.0);
    bool inner = floor(other / 8.0) == floor(id / 8.0);
    if (inner) wide *= 0.62; // a line inside a thing is finer
    // a neighbour at full reach counts only where the line is that wide: closer looks stand for finer lines
    if (wide < 0.98) { float o2 = floor(textureLod(uTex, vUV + D[i] * s * wide, 0.0).a * 255.0 + 0.5); if (o2 == id) continue; }
    // and fades with distance, or small things (flowers) would be all line
    sum += (1.0 - smoothstep(uHaze.x * 0.6, uHaze.y, near)) * (inner ? 1.0 - 0.75 * smoothstep(170.0, 520.0, near - uBack) : 1.0);
  }
  float ink = smoothstep(0.06, 0.34, sum / 12.0);
  o = vec4(mix(c.rgb, mix(c.rgb * 0.22, uInk, 0.55), ink * 0.94), 1.0);
}`;
export const BRIGHT_FRAG = `precision highp float; in vec2 vUV; uniform sampler2D uTex; out vec4 o;
void main(){ vec3 c = texture(uTex, vUV).rgb; float l = max(c.r, max(c.g, c.b)); o = vec4(c * smoothstep(0.80, 1.0, l), 1.0); }`;
export const BLUR_FRAG = `precision highp float; in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){ vec3 c = texture(uTex, vUV).rgb * 0.227; c += (texture(uTex, vUV + uDir * 1.385).rgb + texture(uTex, vUV - uDir * 1.385).rgb) * 0.316; c += (texture(uTex, vUV + uDir * 3.231).rgb + texture(uTex, vUV - uDir * 3.231).rgb) * 0.0702; o = vec4(c, 1.0); }`;
/** Smooths the stairs on edges that have no ink, adds the bloom, darkens the corners a little. */
export const FINAL_FRAG = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform sampler2D uBloom; uniform vec2 uPx; uniform float uBloomK; uniform float uVignette;
out vec4 o;
float luma(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec3 m = textureLod(uTex, vUV, 0.0).rgb;
  float nw = luma(textureLod(uTex, vUV + vec2(-0.5, -0.5) * uPx, 0.0).rgb), ne = luma(textureLod(uTex, vUV + vec2(0.5, -0.5) * uPx, 0.0).rgb), sw = luma(textureLod(uTex, vUV + vec2(-0.5, 0.5) * uPx, 0.0).rgb), se = luma(textureLod(uTex, vUV + vec2(0.5, 0.5) * uPx, 0.0).rgb), lm = luma(m);
  float lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  vec3 c = m;
  if (hi - lo > max(0.04, hi * 0.12)) {
    vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float k = max((nw + ne + sw + se) * 0.03125, 0.0078);
    d = clamp(d / (min(abs(d.x), abs(d.y)) + k), -6.0, 6.0) * uPx;
    vec3 a = 0.5 * (textureLod(uTex, vUV + d * (1.0 / 3.0 - 0.5), 0.0).rgb + textureLod(uTex, vUV + d * (2.0 / 3.0 - 0.5), 0.0).rgb);
    vec3 b = a * 0.5 + 0.25 * (textureLod(uTex, vUV - d * 0.5, 0.0).rgb + textureLod(uTex, vUV + d * 0.5, 0.0).rgb);
    float lb = luma(b); c = lb < lo || lb > hi ? a : b;
  }
  c += texture(uBloom, vUV).rgb * uBloomK;
  vec2 v = vUV - 0.5; c *= 1.0 - uVignette * smoothstep(0.18, 0.62, dot(v, v) * 1.7);
  o = vec4(c, 1.0);
}`;
