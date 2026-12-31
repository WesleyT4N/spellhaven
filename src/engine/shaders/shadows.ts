// The shaders of the picture of the ground's shadows, which every lit shader reads (`shadeAt` in common.ts).
import { LAMPS, UNPACK } from './common';

/** The soft dark where things meet the ground: a patch over a footprint, or an oval under feet. */
export const FRAG_SHADOW = `precision highp float;
in vec4 vMapS; in vec3 vUVS; in vec4 vMisc;
out vec4 o;
void main(){ ${UNPACK}
  float s;
  if (vMisc.x > 2.5) { vec2 d = abs(vUV); s = (1.0 - smoothstep(0.7, 1.0, d.x)) * (1.0 - smoothstep(0.55, 1.0, d.y)) * 0.8; } // the dark under something's whole footprint
  else { float d = length(vUV); s = smoothstep(1.0, 0.3, d) * 0.9; }
  o = vec4(0.0, 0.0, s, 0.0);
}`;

/**
 * What throws a shadow, laid flat on the ground the way the light throws it, into the picture of the ground's shadows
 * (which is then softened): red is the sun's shadow, green the first lamp's, blue the soft dark of FRAG_SHADOW. The sun's
 * light moves uFall across the map for each pixel it falls. A lamp's goes from the lamp through the corner to the ground:
 * its place is divided by w, how far the corner is below the lamp, and what is above the lamp has w below 0 and is cut off.
 * All ground is flat here (see shadeAt), so heights are those above it: uLampH is the lamp's own.
 */
export const VERT_CAST = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix; uniform float uTime;
#ifdef LAMP
uniform vec4 uLampAt[${LAMPS}]; uniform float uLampH;
#else
uniform vec2 uFall;
#endif
in vec3 position; in vec2 aUV; in vec4 aMisc;
out vec2 vMap; out vec2 vUV; out vec4 vMisc;
void main(){
  vec3 p = position;
  p.x += aMisc.y * sin(uTime * 1.4 + position.y * 0.05 + position.x * 0.031);
  vMap = p.xy; vUV = aUV; vMisc = aMisc;
#ifdef LAMP
  vec3 lamp = vec3(uLampAt[0].xy, uLampH);
  vec4 at = vec4(p.xy * lamp.z - lamp.xy * p.z, 0.0, lamp.z - p.z);
#else
  vec4 at = vec4(p.xy + p.z * uFall, 0.0, 1.0);
#endif
  gl_Position = projectionMatrix * modelViewMatrix * at;
}`;
/** Cut out by the picture's own alpha. The thing that holds the lamp (uOwn: its place and how wide) throws no shadow in its own light. */
export const FRAG_CAST = `precision highp float;
in vec2 vMap; in vec2 vUV; in vec4 vMisc;
uniform sampler2D uAtlas0; uniform sampler2D uAtlas1; uniform vec2 uSize0; uniform vec2 uSize1;
#ifdef LAMP
uniform vec3 uOwn;
#endif
out vec4 o;
void main(){
#ifdef LAMP
  if (length(vMap - uOwn.xy) < uOwn.z) discard;
#endif
  vec4 t = mod(floor(vMisc.x + 0.5), 4.0) < 0.5 ? textureLod(uAtlas0, (floor(vUV) + 0.5) / uSize0, 0.0) : textureLod(uAtlas1, (floor(vUV) + 0.5) / uSize1, 0.0);
  if (t.a < 0.5) discard;
#ifdef LAMP
  o = vec4(0.0, 1.0, 0.0, 0.0);
#else
  o = vec4(1.0, 0.0, 0.0, 0.0);
#endif
}`;

/** Where the hills keep the sun off the ground (stageRise.ts), laid flat into the same picture. */
export const VERT_HILL_SHADE = `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
in vec3 position; in vec4 aShade; out float vShade;
void main(){ vShade = aShade.x; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0); }`;
export const FRAG_HILL_SHADE = `precision highp float;
in float vShade; out vec4 o;
void main(){ o = vec4(vShade, 0.0, 0.0, 0.0); }`;
