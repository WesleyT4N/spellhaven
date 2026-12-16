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
uniform sampler2D uOver; uniform vec4 uOverRect;
out vec4 o;
void main(){
  vec4 t = texAA(uOver, vUV, fwidth(vUV), vec2(uOverRect.z, uOverRect.w * 3.0));
  if (t.a < 0.02) discard;
  o = vec4(t.rgb * 1.2, t.a);
}