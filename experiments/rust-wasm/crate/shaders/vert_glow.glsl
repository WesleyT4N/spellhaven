#version 300 es
uniform mat4 uVP; uniform vec2 uStretch; uniform vec3 uRight; uniform vec3 uUp;
in vec3 aPos; in vec3 aCorner; in vec3 aCol;
out vec2 vC; out vec3 vCol;
void main(){
  vC = aCorner.xy; vCol = aCol;
  vec3 p = vec3(aPos.x, aPos.z * uStretch.y, aPos.y * uStretch.x) + (uRight * aCorner.x + uUp * aCorner.y) * aCorner.z;
  gl_Position = uVP * vec4(p, 1.0);
}