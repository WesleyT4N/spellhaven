#version 300 es
uniform mat4 uVP; uniform vec2 uStretch; uniform float uTime;
in vec3 aPos; in vec2 aUV; in vec4 aMisc;
out vec3 vMap; out vec2 vUV; out vec4 vMisc;
void main(){
  vec3 p = aPos;
  p.x += aMisc.y * sin(uTime * 1.4 + aPos.y * 0.05 + aPos.x * 0.031);
  vMap = p; vUV = aUV; vMisc = aMisc;
  gl_Position = uVP * vec4(p.x, p.z * uStretch.y, p.y * uStretch.x, 1.0);
}