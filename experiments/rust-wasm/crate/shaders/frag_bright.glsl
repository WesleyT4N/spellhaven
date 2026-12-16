#version 300 es
precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform float uCut; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUV).rgb;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uCut, uCut + 0.35, l), 1.0);
}