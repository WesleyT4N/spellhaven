// The shaders that fill a whole picture (stagePasses.ts): copies, blurs, the bright parts, the ink's lines, and the finished picture.

export const VERT_FULL = `in vec3 position; out vec2 vUV;
void main(){ vUV = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

export const FRAG_COPY = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; out vec4 o;
void main(){ o = texture(uTex, vUV); }`;

export const FRAG_BLUR = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform vec2 uDir; out vec4 o;
void main(){
  vec4 c = texture(uTex, vUV) * 0.227;
  c += (texture(uTex, vUV + uDir * 1.385) + texture(uTex, vUV - uDir * 1.385)) * 0.316;
  c += (texture(uTex, vUV + uDir * 3.231) + texture(uTex, vUV - uDir * 3.231)) * 0.0703;
  o = c;
}`;

export const FRAG_BRIGHT = `precision highp float;
in vec2 vUV; uniform sampler2D uTex; uniform float uCut; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUV).rgb;
  float l = max(c.r, max(c.g, c.b));
  o = vec4(c * smoothstep(uCut, uCut + 0.35, l), 1.0);
}`;

/**
 * How far the ground or model at a place of the ink's own picture is from the camera, and whether that place is a crack: two
 * faces of a model that share an edge can leave a pixel of the screen open between them, with the model on both sides.
 */
const INK_AT = `float inkAt(vec2 uv){
  float z = textureLod(uInkDepth, uv, 0.0).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
bool crack(vec2 uv, float far, vec2 px){
  float edge = far - 2.6 - far * 0.004;
  return max(inkAt(uv - vec2(px.x, 0.0)), inkAt(uv + vec2(px.x, 0.0))) < edge || max(inkAt(uv - vec2(0.0, px.y)), inkAt(uv + vec2(0.0, px.y))) < edge;
}`;

/**
 * The ink's lines, on the game's own pixel grid: one pixel of this picture is one game pixel, so the many looks round
 * each one are taken once and not for every pixel of the screen. rgb is the darker colour beside the line; a is how
 * strong the line is: 0 for none, 0.25 for a crease, and from 0.5 up for an outline or a fold (half its strength over 0.5).
 */
export const FRAG_INK = `precision highp float;
uniform sampler2D uScene; uniform sampler2D uInkDepth; uniform sampler2D uInkId; uniform vec2 uNearFar; uniform vec2 uPx;
out vec4 o;
${INK_AT}
void main(){
  // ink: the outline of every model, drawn from its shape, on the game's own pixel grid. Three pictures of the
  // ground and the models tell it where: how far each pixel is, which model it belongs to, which way its face is turned.
  //   an outline - the pixel beside this one belongs to another model (or the ground) and this one is the farther
  //   a fold     - the same model, but the pixel beside is much nearer (an eave over a wall, one clump over the next)
  //   a crease   - the same model and the same distance, but the face turns sharply (a ridge, a corner)
  // Sprites carry their own drawn outline, and hide the line where they stand in front.
  vec2 g = (floor(gl_FragCoord.xy) + 0.5) * uPx;
  float di = inkAt(g);
  vec2 one = 1.0 / vec2(textureSize(uInkDepth, 0));
  if (crack(g, di, one)) { g += one; di = inkAt(g); }
  vec4 mi = textureLod(uInkId, g, 0.0);
  float slack = 2.6 + di * 0.004, outline = 0.0, fold = 0.0, crease = 0.0;
  vec3 beside = vec3(1.0);
  for (int k = 0; k < 8; k++) {
    // the four pixels beside this one, then the four one further out: an outline is two pixels wide, the rest one
    vec2 at = g + (k % 4 == 0 ? vec2(uPx.x, 0.0) : k % 4 == 1 ? vec2(0.0, uPx.y) : k % 4 == 2 ? vec2(-uPx.x, 0.0) : vec2(0.0, -uPx.y)) * (k < 4 ? 1.0 : 2.0);
    float dk = inkAt(at); vec4 mk = textureLod(uInkId, at, 0.0);
    bool other = abs(mk.a - mi.a) > 0.002;
    if (other && dk < di) { outline = 1.0; beside = min(beside, textureLod(uScene, at, 0.0).rgb); }
    else if (k > 3) continue;
    else if (!other && di - dk > slack) { fold = max(fold, mix(0.25, 0.8, smoothstep(5.0, 22.0, di - dk))); beside = min(beside, textureLod(uScene, at, 0.0).rgb); }
    else if (!other && k < 2 && abs(di - dk) < slack && dot(mk.rgb * 2.0 - 1.0, mi.rgb * 2.0 - 1.0) < 0.7) crease = 1.0;
  }
  float line = max(outline, fold);
  o = vec4(beside, line > 0.01 ? 0.5 + 0.5 * max(line, crease * 0.55) : crease * 0.25);
}`;

export const FRAG_FINAL = `precision highp float;
in vec2 vUV;
uniform sampler2D uScene; uniform sampler2D uBlur; uniform sampler2D uBloom; uniform sampler2D uDepth; uniform sampler2D uInkDepth; uniform sampler2D uInkId; uniform sampler2D uInkLines;
uniform vec2 uNearFar; uniform vec2 uPx; uniform vec3 uInk; uniform vec3 uFocus; uniform float uBloomK; uniform float uTime; uniform vec4 uShaft; uniform float uVignette;
uniform float uRain; uniform float uWind; uniform vec4 uGrade;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
// one sheet of falling rain: thin streaks on the game's pixel grid, more of them the harder it rains, slanting the way the wind blows
float rain(vec2 g, float size, float speed, float seed){
  vec2 p = vec2(g.x + g.y * (0.16 + uWind * 0.56), g.y);
  float col = floor(p.x / size);
  float y = p.y + uTime * speed * (0.8 + 0.4 * hash(vec2(col, seed)));
  float row = floor(y / 120.0), k = hash(vec2(col, row + seed * 7.0));
  float at = fract(y / 120.0), streak = 0.05 + 0.1 * k;
  return step(0.9 - 0.5 * uRain, k) * step(abs(p.x - (col + 0.2 + 0.6 * hash(vec2(row, col))) * size), 0.55) * smoothstep(streak, 0.0, abs(at - 0.5));
}
out vec4 o;
float depthAt(vec2 uv){
  float z = texture(uDepth, uv).r * 2.0 - 1.0;
  return 2.0 * uNearFar.x * uNearFar.y / (uNearFar.y + uNearFar.x - z * (uNearFar.y - uNearFar.x));
}
${INK_AT}
void main(){
  float d = depthAt(vUV);
  vec3 shown = texture(uScene, vUV).rgb;
  // the ink's lines, worked out a game pixel at a time (FRAG_INK)
  vec4 ink = textureLod(uInkLines, (floor(vUV / uPx) + 0.5) / vec2(textureSize(uInkLines, 0)), 0.0);
  vec2 mid = (floor(vUV / uPx) + 0.5) * uPx, one = 1.0 / vec2(textureSize(uInkDepth, 0)), on = mid;
  float here = inkAt(vUV), seen = step(abs(d - here), 0.75), nearest = inkAt(mid), next = inkAt(mid + one);
  if (next < nearest) { nearest = next; on = mid + one; } // the middle itself may be a crack
  // a model's edge runs across the middle of a game pixel, and the line starts at the next one: what shows of the
  // things behind in this one is part of the line too, or a sliver of grass would run between the two
  float behind = here - nearest;
  bool open = behind > 2.6 + here * 0.004;
  if (open && d > nearest && crack(vUV, here, one)) shown = textureLod(uScene, on, 0.0).rgb;
  else if (open) {
    float other = step(0.002, abs(textureLod(uInkId, vUV, 0.0).a - textureLod(uInkId, on, 0.0).a));
    ink = vec4(textureLod(uScene, on, 0.0).rgb, 0.5 + 0.5 * max(other, mix(0.25, 0.8, smoothstep(5.0, 22.0, behind))));
  }
  // the line belongs to the nearer of its two sides: what stands behind that one (the grass at the back of a house) is
  // drawn over, and only what stands in front of it hides the line
  if (ink.a > 0.45 && seen < 0.5) {
    for (int k = 0; k < 8; k++) {
      vec2 at = mid + (k % 4 == 0 ? vec2(uPx.x, 0.0) : k % 4 == 1 ? vec2(0.0, uPx.y) : k % 4 == 2 ? vec2(-uPx.x, 0.0) : vec2(0.0, -uPx.y)) * (k < 4 ? 1.0 : 2.0);
      nearest = min(nearest, inkAt(at));
    }
    seen = step(nearest + 0.75, d);
  }
  // the line is a dark shade of the darker side of it, so a dark roof is outlined as clearly as a pale wall
  vec3 inkLine = mix(shown * 0.45, min(ink.rgb, shown) * uInk, step(0.45, ink.a));
  shown = mix(shown, inkLine, (ink.a > 0.45 ? ink.a * 2.0 - 1.0 : ink.a * 2.2) * seen);
  float off = d - uFocus.x;
  // sharp around what the camera looks at, soft far behind it and close in front of it
  float coc = clamp((abs(off) - uFocus.y) / (off > 0.0 ? uFocus.z : uFocus.z * 0.7), 0.0, 1.0);
  // the toon effects are drawn after the soft copy, so it has none of them: where one is (it leaves the scene's alpha
  // at 0, everything else at 1) the picture stays sharp, or an effect out of focus would vanish into the copy
  coc *= texture(uScene, vUV).a;
  vec3 c = mix(shown, texture(uBlur, vUV).rgb, coc);
  c += texture(uBloom, vUV).rgb * uBloomK;
  // shafts of light slanting in from the top left
  vec2 p = vec2(vUV.x + (1.0 - vUV.y) * 0.45, vUV.y);
  float beams = sin(p.x * 9.0 + uTime * 0.07) * 0.5 + sin(p.x * 23.0 - uTime * 0.11) * 0.3 + sin(p.x * 41.0 + uTime * 0.05) * 0.2;
  c += uShaft.rgb * uShaft.a * smoothstep(0.15, 1.0, beams) * smoothstep(0.0, 0.9, vUV.y) * (1.0 - vUV.x * 0.6);
#ifdef WET
  { vec2 g = floor(vUV / uPx); c += uRain * (rain(g, 17.0, 760.0, 1.0) * 0.34 + rain(g, 9.0, 560.0, 2.0) * 0.17) * vec3(0.72, 0.85, 1.0); }
#endif
  // the grade: cool in the dark parts, warm in the light ones, and a little more reach between them
  { float g = dot(c, vec3(0.3, 0.59, 0.11));
    c *= mix(vec3(1.0 - uGrade.x * 0.5, 1.0, 1.0 + uGrade.x), vec3(1.0 + uGrade.y, 1.0 + uGrade.y * 0.25, 1.0 - uGrade.y), smoothstep(0.12, 0.72, g));
    c = mix(c, c * c * (3.0 - 2.0 * min(c, vec3(1.0))), uGrade.z * step(c, vec3(1.0))); }
  // bright light rolls off instead of clipping
  vec3 x = max(c - 0.82, 0.0);
  c = c - x + 0.18 * (1.0 - exp(-x * 3.5));
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(l), c, 1.08);
  vec2 q = vUV - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.25, 0.9, dot(q, q) * 2.0);
  o = vec4(c, 1.0);
}`;
