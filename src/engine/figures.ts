// Live 3D figures on the stage: characters that are models with a skeleton (figureFile.ts) instead of sprites on
// cards. A figure's corners go to the graphics card once; each frame only its bones' places are sent, twelve numbers
// a bone, so it moves as smoothly as the screen refreshes and can face any way.
//
// It is lit as the sprites are painted: three flat tones from a light that always comes from the top left of the
// picture, times the stage's own light (the sky, the sun where no shadow falls, the lamps). The ink round and inside
// it is the stage's (diorama.ts): a figure is drawn into the ink's picture as one model, with a made-up normal for
// each of its inked parts, so a line runs where a sleeve crosses a robe and nowhere else.
//
// The stage makes one of these the first time a scene puts a figure on it (`Diorama.figure`).
import {
  Box3, BufferAttribute, BufferGeometry, Color, DoubleSide, FrontSide, GLSL3, Group, LessEqualDepth, Mesh, NoBlending, RawShaderMaterial, Sphere, Vector2, Vector3, Vector4,
  type Camera, type IUniform, type Matrix4, type Scene, type ShaderMaterial, type WebGLRenderer,
} from 'three';
import { must } from '../must';
import type { Figure } from './figureFile';

/** The most bones a figure may have. */
const BONES = 20;
/** How far a figure leans back from the camera, in degrees, about its feet: the stage looks down more steeply than a sprite is drawn, and a hat would hide the face under it. */
const LEAN = 12 * Math.PI / 180;
/** The camera a sprite is drawn with (art-src/forge/sprites.ts): the tones are worked out as it sees them. */
const LOOK = 24 * Math.PI / 180, KEY = [-0.52, 0.66, 0.54];
/** The layer of the scene that only the shadow maps see (as in diorama.ts). */
const CASTS = 1;

export interface FigureOpts {
  /** Up off the ground, in pixels, and how much bigger than life. */
  lift?: number; scale?: number;
  /** A colour laid over it, 0 to 1 each, and how strongly. */
  tint?: readonly [number, number, number, number];
  /** How far it has dissolved (0 to 1). */
  fade?: number;
  /** How brightly the parts that shine by themselves do (1 is as painted, 0 is out). */
  glow?: number;
  /** Throws a shadow. */
  casts?: boolean;
  /** Stands straight up, as a house does, and does not lean back so that its face shows. */
  upright?: boolean;
}

/** From a corner of the figure to the map: carried by its bone, leant back, and set down at its feet. */
const PLACE = (cos: number, sin: number): string => `
uniform vec4 uBones[${BONES * 3}]; uniform vec4 uAt; uniform vec2 uLean;
vec3 byBone(vec4 q, int b){ return vec3(dot(uBones[b * 3], q), dot(uBones[b * 3 + 1], q), dot(uBones[b * 3 + 2], q)); }
vec3 onMap(vec3 p, int b){
  vec3 f = byBone(vec4(p, 1.0), b) * uAt.w;
  float up = f.y * uLean.x + f.z * uLean.y, out_ = f.z * uLean.x - f.y * uLean.y;
  return vec3(uAt.x + f.x, uAt.y + out_ * ${sin.toFixed(6)}, uAt.z + up * ${cos.toFixed(6)});
}`;
const HOLES = 'if (uFade > 0.0 && fract(dot(floor(gl_FragCoord.xy * 0.5), vec2(0.7548777, 0.5698403))) < uFade) discard;';

const VERT_LIT = (straight: string, cos: number, sin: number): string => `#include <common>
#include <shadowmap_pars_vertex>
in vec4 aPart; in vec3 aLight; in vec3 aBase; in vec3 aDark;
uniform vec3 uClear;
out vec4 vMapS; out float vL; out vec3 vLight; out vec3 vBase; out vec3 vDark; out float vGlow; out float vOpen;
${straight}${PLACE(cos, sin)}
void main(){
  int b = int(aPart.x + 0.5);
  vec3 p = onMap(position, b), n = normalize(byBone(vec4(normal, 0.0), b));
  vL = dot(vec3(n.x, n.y * ${Math.cos(LOOK).toFixed(5)} - n.z * ${Math.sin(LOOK).toFixed(5)}, n.y * ${Math.sin(LOOK).toFixed(5)} + n.z * ${Math.cos(LOOK).toFixed(5)}), vec3(${KEY.join(', ')}));
  vLight = aLight; vBase = aBase; vDark = aDark; vGlow = aPart.z / 255.0; vOpen = aPart.w / 255.0;
  float s;
  vec4 v = straight(viewMatrix * modelMatrix, p, s);
  vMapS = vec4(p * s, s);
  // looked up in the sun's shadow map from a little way toward the sun, clear of its own body
  vec4 worldPosition = modelMatrix * vec4(p + uClear, 1.0);
#ifdef USE_SHADOWMAP
#if NUM_DIR_LIGHT_SHADOWS > 0
  vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * worldPosition * s;
#endif
#if NUM_POINT_LIGHT_SHADOWS > 0
  vPointShadowCoord[0] = pointShadowMatrix[0] * worldPosition * s;
#endif
#endif
  gl_Position = projectionMatrix * v;
}`;
const FRAG_LIT = (lit: string): string => `${lit}
in vec4 vMapS; in float vL; in vec3 vLight; in vec3 vBase; in vec3 vDark; in float vGlow; in float vOpen;
uniform vec4 uTint; uniform float uFade; uniform float uGlow;
out vec4 o;
void main(){
  ${HOLES}
  vec3 m = vMapS.xyz / vMapS.w;
  // three flat tones, each edge softened over one pixel
  float w = max(fwidth(vL), 0.001), shine = vGlow * uGlow;
  vec3 col = mix(vDark, vBase, clamp((vL - 0.06) / w + 0.5, 0.0, 1.0));
  col = mix(col, vLight, clamp((vL - 0.66) / w + 0.5, 0.0, 1.0));
  // the nooks, where little light comes, go toward a cool violet
  col *= mix(vec3(0.50, 0.44, 0.62), vec3(1.0), smoothstep(0.1, 0.8, vOpen));
  if (vGlow > 0.5) col = mix(vDark * 0.7, mix(vBase, vLight, step(0.35, vL)), uGlow);
  vec3 light = ambientLightColor + sunColour() * sunLit(true) + lamps(m, vec3(0.0, 0.0, -1.0), false);
  light = mix(light, max(light, vec3(1.0)) * 1.15, shine);
  col = mix(col, uTint.rgb, uTint.a) * light;
  col = mix(col, uFog, smoothstep(64.0, 520.0, outside(m.xy)));
  o = vec4(col, 1.0);
}`;
/** The ink's picture: the figure's number, and a direction for each inked part in place of the way its skin faces. */
const VERT_RAW = (straight: string, cos: number, sin: number, light: boolean): string => `uniform mat4 projectionMatrix; uniform mat4 modelViewMatrix;
in vec3 position; in vec4 aPart; flat out int vInk;
${straight}${PLACE(cos, sin)}
void main(){
  vec3 p = onMap(position, int(aPart.x + 0.5));
  vInk = int(aPart.y + 0.5);
  float s;
  gl_Position = projectionMatrix * ${light ? 'modelViewMatrix * vec4(p, 1.0)' : 'straight(modelViewMatrix, p, s)'};
}`;
const FRAG_ID = `precision highp float;
uniform float uId; uniform float uFade; flat in int vInk; out vec4 o;
void main(){
  ${HOLES}
  int k = vInk % 6; float s = k < 3 ? 1.0 : -1.0;
  o = vec4(vec3(k % 3 == 0 ? s : 0.0, k % 3 == 1 ? s : 0.0, k % 3 == 2 ? s : 0.0) * 0.5 + 0.5, uId / 255.0);
}`;
const FRAG_DEPTH = `precision highp float;
flat in int vInk; out vec4 o; void main(){ o = vec4(1.0); }`;

/** What each figure on the stage this frame needs told to the shaders. */
interface Show { bones: Float32Array<ArrayBuffer>; at: Vector4; tint: Vector4; clear: Vector3; id: number; fade: number; glow: number; upright: boolean; round: Sphere }
interface Slot { show: Show; lit: Stood; ink: Stood; cast: Stood }
/** What the stage lends: its light in GLSL, how it stands things up straight, its stretch, and a material lit by its scene. */
export interface FigureStage {
  world: Scene; stretch: Matrix4; cos: number; sin: number; lit: string; straight: string;
  shared: Record<string, IUniform>;
  litMaterial: (vertexShader: string, fragmentShader: string, uniforms: Record<string, IUniform>, o: Record<string, unknown>) => ShaderMaterial;
}

/** One figure's mesh in one of its pictures. It is set down by its shader, so where it stands on the map is told here (`boundingSphere`), and Three.js leaves it out of a picture, the sun's and the lamp's too, that it does not reach. */
class Stood extends Mesh { boundingSphere = new Sphere(); }
/** How big round each figure is, about the middle of its box, in its own pixels. */
const rounds = new WeakMap<Figure, Sphere>();
function roundOf(f: Figure): Sphere {
  let s = rounds.get(f);
  if (!s) {
    const box = new Box3().setFromArray(f.pos), c = box.getCenter(new Vector3());
    // a pose may swing a limb out past where it stands
    rounds.set(f, s = new Sphere(c, box.min.distanceTo(c) + (f.bones.length > 4 ? f.tall * 0.35 : 4)));
  }
  return s;
}

const kept = new WeakMap<Figure, BufferGeometry>();
/** A figure's corners for the graphics card: made the first time it is shown. */
export function figureGeometry(f: Figure): BufferGeometry {
  const had = kept.get(f);
  if (had) return had;
  if (f.bones.length > BONES) throw new Error(`${f.name} has ${f.bones.length} bones, and a figure may have ${BONES}`);
  const n = f.pos.length / 3, nrm = new Int8Array(n * 4), part = new Uint8Array(n * 4), tone = [new Uint8Array(n * 4), new Uint8Array(n * 4), new Uint8Array(n * 4)] as const;
  for (let i = 0; i < n; i++) {
    const p = must(f.paints[f.part[i * 3 + 1] ?? 0], 'a corner\'s paint');
    for (let k = 0; k < 3; k++) {
      nrm[i * 4 + k] = Math.round((f.nrm[i * 3 + k] ?? 0) * 127);
      tone[0][i * 4 + k] = f.flat ? ((p.light[k] ?? 0) + (p.base[k] ?? 0)) / 2 : p.light[k] ?? 0; // cubes show many small tops: a softer light keeps them from looking striped
      tone[1][i * 4 + k] = p.base[k] ?? 0; tone[2][i * 4 + k] = p.dark[k] ?? 0;
    }
    part[i * 4] = f.part[i * 3] ?? 0; part[i * 4 + 1] = f.part[i * 3 + 2] ?? 0; part[i * 4 + 2] = Math.round(p.glow * 255); part[i * 4 + 3] = f.shade?.[i] ?? 255;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(f.pos, 3));
  g.setAttribute('normal', new BufferAttribute(nrm, 4, true));
  g.setAttribute('aPart', new BufferAttribute(part, 4));
  g.setAttribute('aLight', new BufferAttribute(tone[0], 4, true)); g.setAttribute('aBase', new BufferAttribute(tone[1], 4, true)); g.setAttribute('aDark', new BufferAttribute(tone[2], 4, true));
  g.setIndex(new BufferAttribute(n < 65536 ? new Uint16Array(f.index) : f.index, 1));
  kept.set(f, g);
  return g;
}

export class Figures {
  /** How many are on the stage this frame, and how many of them throw a shadow. */
  n = 0; casting = 0;
  private readonly slots: Slot[] = [];
  private readonly litOnes = new Group(); private readonly inkOnes = new Group();
  private readonly u = {
    uBones: { value: new Float32Array(BONES * 12) }, uAt: { value: new Vector4() }, uTint: { value: new Vector4() }, uClear: { value: new Vector3() },
    uId: { value: 0 }, uFade: { value: 0 }, uGlow: { value: 1 }, uLean: { value: new Vector2() },
  };
  private readonly lit: ShaderMaterial; private readonly ink: ShaderMaterial; private readonly depth: ShaderMaterial;
  /** Toward the sun, in map pixels for each pixel up. */
  private readonly sun = new Vector3(0, 0, 1);

  constructor(private readonly stage: FigureStage) {
    const { straight, cos, sin } = stage, solid = { depthTest: true, depthWrite: true, depthFunc: LessEqualDepth, side: FrontSide };
    // the stage's stretch turns a figure inside out as far as the graphics card can tell, so its front is its back
    const raw = (vertexShader: string, fragmentShader: string): ShaderMaterial => new RawShaderMaterial({ vertexShader, fragmentShader, uniforms: this.u, glslVersion: GLSL3, blending: NoBlending, ...solid, side: DoubleSide });
    this.lit = stage.litMaterial(VERT_LIT(straight, cos, sin), FRAG_LIT(stage.lit), { ...stage.shared, ...this.u }, { ...solid, side: DoubleSide });
    this.ink = raw(VERT_RAW(straight, cos, sin, false), FRAG_ID);
    this.depth = raw(VERT_RAW(straight, cos, sin, true), FRAG_DEPTH);
    this.litOnes.visible = false;
    stage.world.add(this.litOnes);
  }

  begin(): void {
    for (let i = 0; i < this.n; i++) { const s = this.slots[i]; if (s) s.lit.visible = s.ink.visible = s.cast.visible = false; }
    this.n = this.casting = 0;
  }

  /** Put a figure on the stage at (x, y) of the map. `bones` is its pose, twelve numbers a bone (copied). `id` is its number for the ink. */
  add(f: Figure, x: number, y: number, bones: Float32Array, id: number, o: FigureOpts): void {
    const s = this.slots[this.n] ??= this.slot(), g = figureGeometry(f), show = s.show, t = o.tint;
    this.n++;
    show.bones.set(bones.subarray(0, Math.min(bones.length, f.bones.length * 12)));
    show.at.set(x, y, o.lift ?? 0, o.scale ?? 1);
    if (t) show.tint.set(t[0], t[1], t[2], t[3]); else show.tint.set(0, 0, 0, 0);
    // how far toward the sun its shadow is looked up: past its own height
    show.clear.set(0, 0, f.tall * 0.6 * (o.scale ?? 1));
    // its middle goes round with its root bone; what it leans and how the camera squeezes it only bring it closer in
    const { center: c, radius } = roundOf(f), k = show.at.w, mx = (show.bones[0] ?? 1) * c.x + (show.bones[2] ?? 0) * c.z + (show.bones[3] ?? 0);
    const mz = (show.bones[8] ?? 0) * c.x + (show.bones[10] ?? 1) * c.z + (show.bones[11] ?? 0), up = (show.bones[7] ?? 0) + c.y;
    show.round.center.set(x + mx * k, y + mz * k * this.stage.sin, show.at.z + up * k * this.stage.cos);
    show.round.radius = radius * k + (o.upright ? 0 : f.tall * 0.25);
    show.id = id; show.fade = o.fade ?? 0; show.glow = o.glow ?? 1; show.upright = !!o.upright;
    s.lit.geometry = s.ink.geometry = s.cast.geometry = g;
    // a figure that is thinning away gets no ink: every hole in it would be outlined
    s.lit.visible = true; s.ink.visible = show.fade <= 0;
    s.cast.visible = !!o.casts;
    if (o.casts) this.casting++;
  }

  private slot(): Slot {
    const show: Show = { bones: new Float32Array(BONES * 12), at: new Vector4(), tint: new Vector4(), clear: new Vector3(), id: 0, fade: 0, glow: 1, upright: false, round: new Sphere() };
    const make = (material: ShaderMaterial): Stood => {
      const m = new Stood(new BufferGeometry(), material);
      m.boundingSphere = show.round; m.matrixAutoUpdate = false; m.matrix.copy(this.stage.stretch); m.matrixWorldNeedsUpdate = true;
      // every figure shares one set of materials: what is its own is handed over just before it is drawn
      const tell = (): void => {
        const u = this.u;
        u.uBones.value = show.bones; u.uAt.value = show.at; u.uTint.value = show.tint; u.uId.value = show.id; u.uFade.value = show.fade; u.uGlow.value = show.glow; u.uLean.value.set(show.upright ? 1 : Math.cos(LEAN), show.upright ? 0 : Math.sin(LEAN));
        u.uClear.value.copy(this.sun).multiplyScalar(show.clear.z);
        material.uniformsNeedUpdate = true;
      };
      m.onBeforeRender = tell; m.onBeforeShadow = tell;
      return m;
    };
    const s: Slot = { show, lit: make(this.lit), ink: make(this.ink), cast: make(this.depth) };
    s.cast.layers.set(CASTS); s.cast.castShadow = true; s.cast.customDepthMaterial = this.depth; s.cast.customDistanceMaterial = this.depth;
    this.litOnes.add(s.lit); this.inkOnes.add(s.ink); this.stage.world.add(s.cast);
    return s;
  }

  /** Which way the sun is this frame (diorama.ts, `aimSun`). */
  aim(lean: number, reach: number): void { this.sun.set(-lean, -reach, 1); }
  /** Draw them in the stage's light, into the target already set. */
  drawLit(r: WebGLRenderer, camera: Camera): void {
    if (!this.n) return;
    this.litOnes.visible = true; r.render(this.stage.world, camera); this.litOnes.visible = false;
  }
  /** Draw them into the ink's picture. */
  drawInk(r: WebGLRenderer, camera: Camera): void { if (this.n) r.render(this.inkOnes, camera); }
}
/** A colour like '#fff6e6' as three numbers, 0 to 1: for a tint. */
export function tintOf(colour: string, strength: number): [number, number, number, number] { const c = new Color(colour); return [c.r, c.g, c.b, strength]; }
