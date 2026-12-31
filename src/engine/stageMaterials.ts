// What the stage's passes are drawn with (diorama.ts): a Three.js material for each of the shaders in stageShaders.ts, the
// uniforms they share and those of their own, and how what each draws goes over what is there.
import {
  AddEquation, CustomBlending, DataTexture, DoubleSide, GLSL3, LessDepth, LessEqualDepth, LinearFilter, Matrix4, MaxEquation, NoBlending, OneFactor, OneMinusSrcAlphaFactor,
  RawShaderMaterial, RepeatWrapping, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4, type IUniform, type Texture,
} from 'three';
import { TUFT_H, TUFT_KINDS, TUFT_W } from './meadow';
import {
  FEET, FRAG_BANKS, FRAG_BLUR, FRAG_BRIGHT, FRAG_CARD, FRAG_CAST, FRAG_COPY, FRAG_FINAL, FRAG_FRONT, FRAG_GLOW, FRAG_GROUND, FRAG_HILL_SHADE, FRAG_ID, FRAG_INK, FRAG_MEADOW,
  FRAG_MIRROR, FRAG_RELIEF, FRAG_SHADOW, LAMPS, VERT_CAST, VERT_FRONT, VERT_FULL, VERT_GLOW, VERT_GLOW_MIRROR, VERT_HILL_SHADE, VERT_LIT, VERT_MEADOW, VERT_MIRROR, VERT_WORLD,
} from './stageShaders';

type Uniforms = Record<string, IUniform>;
// uniforms, each kept with its own type so the code that sets them needs no casts
const num = (value = 0): { value: number } => ({ value });
const vec2 = (): { value: Vector2 } => ({ value: new Vector2(1, 1) });
const vec3 = (): { value: Vector3 } => ({ value: new Vector3() });
const vec4 = (value = [0, 0, 0, 0]): { value: number[] } => ({ value });
const tex = (): { value: Texture | null } => ({ value: null });
/** The uniforms every stage material shares. */
export const shared = () => ({
  uTime: num(), uFog: vec3(), uArea: vec2(), uOverRect: vec4(), uSize0: vec2(), uSize1: vec2(), uViewToMap: { value: new Matrix4() },
  uLampAt: { value: Array.from({ length: LAMPS }, () => new Vector4()) },
  uAtlas0: tex(), uAtlas1: tex(), uGround: tex(), uOver: tex(), uShadow: tex(), uWater: tex(),
  // for raised ground: the picture its ledges wear, how much further down than the screen the picture of the shadows reaches, and how high over its own ground the shadow lamp hangs
  uBank: tex(), uBankSize: vec2(), uBelow: num(), uLampH: num(),
  // the clouds, the haze, the wet, and the light as the grass and the reflections take it
  uNoise: tex(), uBanks: tex(), uRelief: tex(), uMirror: tex(), uTufts: tex(), uTuftSize: { value: new Vector2(TUFT_W * TUFT_KINDS, TUFT_H) },
  uMist: vec4(), uView: vec4(), uCloud: num(), uWet: num(), uWind: num(), uSkyC: vec3(), uPlainLight: vec3(), uSkyLight: vec3(), uSunLight: vec3(), uFall: vec2(),
  uLampC: { value: Array.from({ length: LAMPS }, () => new Vector3()) }, uFeet: { value: Array.from({ length: FEET }, () => new Vector3()) },
});
/** The uniforms of the materials with some of their own, as the frame sets them. */
export const own = () => ({
  ground: { uRes: vec2(), uVoid: num() },
  front: { uLift: num() },
  lampCast: { uOwn: vec3() },
  copy: { uTex: tex() },
  blur: { uTex: tex(), uDir: vec2() },
  bright: { uTex: tex(), uCut: num(0.78) },
  ink: { uTex: tex(), uScene: tex(), uInkDepth: tex(), uInkId: tex(), uNearFar: vec2(), uPx: vec2() },
  final: {
    uTex: tex(), uScene: tex(), uBlur: tex(), uBloom: tex(), uDepth: tex(), uInkDepth: tex(), uInkId: tex(), uInkLines: tex(),
    uNearFar: vec2(), uPx: vec2(), uInk: { value: new Vector3(0.17, 0.14, 0.24) }, uFocus: vec3(), uBloomK: num(), uTime: num(), uShaft: vec4(), uVignette: num(), uRain: num(), uWind: num(), uGrade: vec3(),
  },
});
const PREMULT = { blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor };
/** Shadows overlap without getting darker: the darkest wins. */
const DARKEST = { blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor };
const DEPTH = { depthTest: true, depthWrite: true, depthFunc: LessEqualDepth };
/** The ground is pushed a hair back, so a model's face lying on it (a room's floor) always wins and never flickers with it. It is drawn after the models, and only what is nearer goes over them, so where the two are still level the model stays. */
const BEHIND = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 };

function shader(vertexShader: string, fragmentShader: string, uniforms: Uniforms, o: Record<string, unknown> = {}): RawShaderMaterial {
  return new RawShaderMaterial({ vertexShader, fragmentShader, uniforms, glslVersion: GLSL3, side: DoubleSide, depthTest: false, depthWrite: false, blending: NoBlending, ...o });
}
/** A material lit by the scene's Three.js lights: Three.js hands it their uniforms. */
function lit(fragmentShader: string, uniforms: Uniforms, o: Record<string, unknown> = {}): ShaderMaterial {
  return new ShaderMaterial({
    vertexShader: VERT_LIT, fragmentShader, uniforms: { ...UniformsUtils.clone(UniformsLib.lights), ...uniforms }, lights: true, toneMapped: false,
    glslVersion: GLSL3, side: DoubleSide, depthTest: false, depthWrite: false, blending: NoBlending, ...o,
  });
}

/** A picture for the stage: pixel art, so no mipmaps; sent as it is drawn (no flip), with its alpha multiplied in. */
export function pixels<T extends Texture>(t: T, premultiply = true): T {
  t.flipY = false; t.premultiplyAlpha = premultiply; t.generateMipmaps = false;
  t.minFilter = LinearFilter; t.magFilter = LinearFilter;
  return t;
}

/** Soft noise that repeats, broad in red and finer in green: the clouds, the gusts, the ripples and the mist are all read off it. */
export function noisePicture(): DataTexture {
  const N = 128, data = new Uint8Array(N * N * 4);
  const at = (x: number, y: number, n: number, seed: number): number => { const s = Math.sin(((x % n) + n) % n * 127.1 + ((y % n) + n) % n * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
  const value = (x: number, y: number, n: number, seed: number): number => {
    const u = x / N * n, v = y / N * n, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
    return (at(i, j, n, seed) * (1 - p) + at(i + 1, j, n, seed) * p) * (1 - q) + (at(i, j + 1, n, seed) * (1 - p) + at(i + 1, j + 1, n, seed) * p) * q;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    data[k] = 255 * (value(x, y, 5, 1) * 0.55 + value(x, y, 11, 2) * 0.3 + value(x, y, 23, 3) * 0.15);
    data[k + 1] = 255 * (value(x, y, 13, 4) * 0.6 + value(x, y, 29, 5) * 0.4);
    data[k + 3] = 255;
  }
  const t = pixels(new DataTexture(data, N, N), false);
  t.wrapS = t.wrapT = RepeatWrapping; t.needsUpdate = true;
  return t;
}

export type SharedUniforms = ReturnType<typeof shared>;
export type OwnUniforms = ReturnType<typeof own>;
export type StageMaterials = Record<'ground' | 'card' | 'id' | 'idGround' | 'front' | 'shadow' | 'cast' | 'lampCast' | 'hillShade' | 'glow' | 'copy' | 'blur' | 'bright' | 'final' | 'ink' | 'banks' | 'relief' | 'mirror' | 'glowMirror' | 'meadow', ShaderMaterial>;

/** A material for every pass, over the uniforms the frame sets. */
export function stageMaterials(u: SharedUniforms, mu: OwnUniforms): StageMaterials {
  return {
    ground: lit(FRAG_GROUND, { ...u, ...mu.ground }, { ...DEPTH, ...BEHIND, depthFunc: LessDepth }),
    card: lit(FRAG_CARD, u, { ...DEPTH, ...PREMULT }),
    id: shader(VERT_WORLD, FRAG_ID, { ...u, uPlain: num(0) }, DEPTH),
    idGround: shader(VERT_WORLD, FRAG_ID, { ...u, uPlain: num(1) }, { ...DEPTH, ...BEHIND }),
    front: shader(VERT_FRONT, FRAG_FRONT, { ...u, ...mu.front }, PREMULT),
    shadow: shader(VERT_WORLD, FRAG_SHADOW, u, DARKEST),
    cast: shader(VERT_CAST, FRAG_CAST, u, DARKEST),
    lampCast: shader(VERT_CAST, FRAG_CAST, { ...u, ...mu.lampCast }, { ...DARKEST, defines: { LAMP: 1 } }),
    hillShade: shader(VERT_HILL_SHADE, FRAG_HILL_SHADE, {}, DARKEST),
    glow: shader(VERT_GLOW, FRAG_GLOW, {}, { depthTest: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }),
    copy: shader(VERT_FULL, FRAG_COPY, mu.copy),
    blur: shader(VERT_FULL, FRAG_BLUR, mu.blur),
    bright: shader(VERT_FULL, FRAG_BRIGHT, mu.bright),
    final: shader(VERT_FULL, FRAG_FINAL, mu.final),
    ink: shader(VERT_FULL, FRAG_INK, mu.ink),
    banks: shader(VERT_FULL, FRAG_BANKS, u),
    relief: shader(VERT_FULL, FRAG_RELIEF, u),
    mirror: shader(VERT_MIRROR, FRAG_MIRROR, u, DEPTH),
    glowMirror: shader(VERT_GLOW_MIRROR, FRAG_GLOW, {}, { depthTest: true, blending: CustomBlending, blendEquation: AddEquation, blendSrc: OneFactor, blendDst: OneFactor }),
    meadow: shader(VERT_MEADOW, FRAG_MEADOW, u, DEPTH),
  };
}
