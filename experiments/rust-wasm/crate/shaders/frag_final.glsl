#version 300 es
precision highp float;
in vec2 vUV;
uniform sampler2D uScene; uniform sampler2D uBlur; uniform sampler2D uBloom; uniform sampler2D uDepth; uniform sampler2D uInkDepth; uniform sampler2D uInkId;
uniform vec2 uNearFar; uniform vec2 uPx; uniform vec4 uInk; uniform vec3 uFocus; uniform float uBloomK; uniform float uTime; uniform vec4 uShaft; uniform float uVignette;
out vec4 o;
float depthAt(vec2 uv){
  float z = texture(uDepth, uv).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
float inkAt(vec2 uv){
  float z = texture(uInkDepth, uv).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
void main(){
  float d = depthAt(vUV);
  // ink: the outline of every model, drawn from its shape, on the game's own pixel grid. Three pictures of the
  // ground and the models tell it where: how far each pixel is, which model it belongs to, which way its face is turned.
  //   an outline - the pixel beside this one belongs to another model (or the ground) and this one is the farther
  //   a fold     - the same model, but the pixel beside is much nearer (an eave over a wall, one clump over the next)
  //   a crease   - the same model and the same distance, but the face turns sharply (a ridge, a corner)
  // Sprites carry their own drawn outline, and hide the line where they stand in front.
  vec2 g = (floor(vUV / uPx) + 0.5) * uPx;
  float di = inkAt(g); vec4 mi = texture(uInkId, g);
  float slack = 2.6 + di * 0.004, outline = 0.0, fold = 0.0, crease = 0.0;
  vec3 beside = vec3(1.0);
  for (int k = 0; k < 8; k++) {
    // the four pixels beside this one, then the four one further out: an outline is two pixels wide, the rest one
    vec2 at = g + (k % 4 == 0 ? vec2(uPx.x, 0.0) : k % 4 == 1 ? vec2(0.0, uPx.y) : k % 4 == 2 ? vec2(-uPx.x, 0.0) : vec2(0.0, -uPx.y)) * (k < 4 ? 1.0 : 2.0);
    float dk = inkAt(at); vec4 mk = texture(uInkId, at);
    bool other = abs(mk.a - mi.a) > 0.002;
    if (other && dk < di) { outline = 1.0; beside = min(beside, texture(uScene, at).rgb); }
    else if (k > 3) continue;
    else if (!other && di - dk > slack) { fold = max(fold, mix(0.25, 0.8, smoothstep(5.0, 22.0, di - dk))); beside = min(beside, texture(uScene, at).rgb); }
    else if (!other && k < 2 && abs(di - dk) < slack && dot(mk.rgb * 2.0 - 1.0, mi.rgb * 2.0 - 1.0) < 0.7) crease = 1.0;
  }
  float seen = step(abs(d - inkAt(vUV)), 0.75);
  vec3 shown = texture(uScene, vUV).rgb;
  // the line is a dark shade of the darker side of it, so a dark roof is outlined as clearly as a pale wall
  float line = max(outline, fold);
  vec3 inkLine = mix(shown * 0.45, min(beside, shown) * uInk.rgb, step(0.01, line));
  shown = mix(shown, inkLine, max(line * uInk.a, crease * 0.55) * seen);
  float off = d - uFocus.x;
  // sharp around what the camera looks at, soft far behind it and close in front of it
  float coc = clamp((abs(off) - uFocus.y) / (off > 0.0 ? uFocus.z : uFocus.z * 0.7), 0.0, 1.0);
  vec3 c = mix(shown, texture(uBlur, vUV).rgb, coc);
  c += texture(uBloom, vUV).rgb * uBloomK;
  // shafts of light slanting in from the top left
  vec2 p = vec2(vUV.x + (1.0 - vUV.y) * 0.45, vUV.y);
  float beams = sin(p.x * 9.0 + uTime * 0.07) * 0.5 + sin(p.x * 23.0 - uTime * 0.11) * 0.3 + sin(p.x * 41.0 + uTime * 0.05) * 0.2;
  c += uShaft.rgb * uShaft.a * smoothstep(0.15, 1.0, beams) * smoothstep(0.0, 0.9, vUV.y) * (1.0 - vUV.x * 0.6);
  // bright light rolls off instead of clipping
  vec3 x = max(c - 0.82, 0.0);
  c = c - x + 0.18 * (1.0 - exp(-x * 3.5));
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, 1.08);
  vec2 q = vUV - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.25, 0.9, dot(q, q) * 2.0);
  o = vec4(c, 1.0);
}