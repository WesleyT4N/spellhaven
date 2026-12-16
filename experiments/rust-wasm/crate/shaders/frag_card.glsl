#version 300 es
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
}