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
uniform sampler2D uGround; uniform sampler2D uOver; uniform sampler2D uShadow; uniform sampler2D uWater;
uniform vec4 uOverRect; uniform vec2 uRes; uniform vec4 uShadowTint; uniform float uVoid;
out vec4 o;
void main(){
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
  col += water * (0.07 * sin(m.x * 0.05 + m.y * 0.11 + uTime * 0.8) + 0.05 + glint * 0.9) * (0.35 + uAmbient);
  vec2 ov = (m - uOverRect.xy) / uOverRect.zw;
  vec4 glow = vec4(0.0);
  vec2 w = fwidth(m);
  if (ov.x > 0.0 && ov.x < 1.0 && ov.y > 0.0 && ov.y < 1.0) {
    vec2 size = vec2(uOverRect.z, uOverRect.w * 3.0);
    vec4 lit = texAA(uOver, m - uOverRect.xy, w, size);
    col = col * (1.0 - lit.a) + lit.rgb;
    glow = texAA(uOver, m - uOverRect.xy + vec2(0.0, uOverRect.w), w, size);
  }
  float sh = texture(uShadow, gl_FragCoord.xy / uRes).r;
  vec3 light = uAmbient * mix(vec3(1.0), uShadowTint.rgb, sh * uShadowTint.a) + pointLights(vec3(m, 0.0));
  col *= light;
  col = col * (1.0 - glow.a) + glow.rgb * 1.25;
  float far = outside(m);
  col = mix(col, uFog, max(smoothstep(64.0, 520.0, far), step(0.5, uVoid) * step(-2.0, far)));
  o = vec4(col, 1.0);
}