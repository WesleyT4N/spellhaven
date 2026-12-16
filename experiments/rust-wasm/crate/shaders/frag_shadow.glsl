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
  float s;
  if (vMisc.x > 2.5) { vec2 d = abs(vUV); s = (1.0 - smoothstep(0.7, 1.0, d.x)) * (1.0 - smoothstep(0.55, 1.0, d.y)) * 0.8; } // the dark under something's whole footprint
  else if (vMisc.x > 1.5) { float d = length(vUV); s = smoothstep(1.0, 0.3, d) * 0.9; }
  else {
    vec2 w = fwidth(vUV);
    float a = texAA(uAtlas0, vUV, w, uSize0).a, b = texAA(uAtlas1, vUV, w, uSize1).a;
    s = (vMisc.x < 0.5 ? a : b) * vMisc.w;
  }
  o = vec4(s);
}