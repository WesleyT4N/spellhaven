// The shaders of the grass on the lawns (meadow.ts).
import { COMMON, FEET, FLAT_AT, LAMPS, SHADE_AT, STRAIGHT } from './common';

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
