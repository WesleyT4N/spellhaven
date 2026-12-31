// The passes of the stage that fill a whole picture (diorama.ts): the softening of the ground's shadows, and, once everything
// stands on the stage, its soft copies (what is out of focus, and the bloom), the ink's lines, and the finished picture on the screen.
import { Camera, DepthTexture, LinearFilter, Mesh, NearestFilter, PlaneGeometry, UnsignedIntType, WebGLRenderTarget, type PerspectiveCamera, type Texture, type TextureDataType, type WebGLRenderer } from 'three';
import { must } from '../must';
import type { Cam } from './stageCamera';
import type { DioramaLook } from './stageLook';
import type { OwnUniforms, StageMaterials } from './stageMaterials';

/** A picture for the stage to draw into, w by h pixels: read softly, or with `sharp` a pixel at a time, and with `depth` one of how far each pixel is beside it. */
export function sheet(w: number, h: number, type: TextureDataType, depth = false, sharp = false): WebGLRenderTarget {
  const tw = Math.max(1, w), th = Math.max(1, h), filter = sharp ? NearestFilter : LinearFilter;
  return new WebGLRenderTarget(tw, th, {
    type, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false, minFilter: filter, magFilter: filter,
    ...(depth ? { depthTexture: new DepthTexture(tw, th, UnsignedIntType) } : {}),
  });
}

export class StagePasses {
  /** The camera these are drawn with: their shader ignores it. */
  readonly flat = new Camera();
  /** The mesh that fills a picture, in the material of the pass. */
  readonly post: Mesh;
  /** The soft copies, each with one to blur by way of: at half the screen's size what is out of focus, at a quarter the bright parts. */
  private soft: { half: [WebGLRenderTarget, WebGLRenderTarget]; quarter: [WebGLRenderTarget, WebGLRenderTarget] } | null = null;
  /** The ink's lines, one pixel for each game pixel of the view (FRAG_INK). */
  private lines: WebGLRenderTarget | null = null;

  /** `colour` is how the pictures keep their colours: brighter than white where the graphics card can. */
  constructor(private readonly r: WebGLRenderer, private readonly m: StageMaterials, private readonly mu: OwnUniforms, private readonly colour: TextureDataType) {
    this.flat.matrixWorldAutoUpdate = false;
    this.post = new Mesh(new PlaneGeometry(2, 2), m.copy);
    this.post.frustumCulled = false; this.post.matrixAutoUpdate = false;
  }

  /** Make the soft copies' pictures for a canvas of w by h real pixels. */
  resize(w: number, h: number): void {
    const old = this.soft, c = this.colour, hw = w >> 1, hh = h >> 1, qw = w >> 2, qh = h >> 2;
    if (old) for (const t of [...old.half, ...old.quarter]) t.dispose();
    this.soft = { half: [sheet(hw, hh, c), sheet(hw, hh, c)], quarter: [sheet(qw, qh, c), sheet(qw, qh, c)] };
  }

  /** Fill the screen from `src` with a pass's material, into `t` (the canvas when null). */
  private pass(t: WebGLRenderTarget | null, which: 'copy' | 'blur' | 'bright' | 'ink' | 'final', src: Texture): void {
    this.mu[which].uTex.value = src;
    this.post.material = this.m[which];
    this.r.setRenderTarget(t);
    this.r.render(this.post, this.flat);
  }
  /** Soften `a`, by way of `b`. */
  blur(a: WebGLRenderTarget, b: WebGLRenderTarget, step: number): void {
    const dir = this.mu.blur.uDir.value;
    dir.set(step / a.width, 0); this.pass(b, 'blur', a.texture);
    dir.set(0, step / a.height); this.pass(a, 'blur', b.texture);
  }

  /** Make the soft copies of the stage: one for what is out of focus, one of only the bright parts for the bloom. */
  soften(scene: WebGLRenderTarget): void {
    const { half: [h0, h1], quarter: [q0, q1] } = must(this.soft, 'the soft copies\' pictures');
    this.pass(h0, 'copy', scene.texture);
    this.blur(h0, h1, 1.2);
    this.pass(q0, 'bright', h0.texture);
    this.blur(q0, q1, 1.0); this.blur(q0, q1, 2.2);
  }

  /**
   * Draw the ink's lines, and put everything together on the screen. `scene` is the stage and `ink` the ink's own picture of
   * its ground and models, both seen by `camera`; `far` is how far from it the focus is, along its view.
   */
  finish(scene: WebGLRenderTarget, ink: WebGLRenderTarget, camera: PerspectiveCamera, cam: Cam, look: DioramaLook, rain: number, time: number, far: number): void {
    // the picture the ink's lines go in: a pixel for each of the game's
    const gridW = cam.lens?.gridW ?? cam.viewW, gridH = cam.lens?.gridH ?? cam.viewH, lw = Math.ceil(gridW), lh = Math.ceil(gridH);
    let lines = this.lines;
    if (lines?.width !== lw || lines.height !== lh) {
      lines?.dispose();
      lines = this.lines = sheet(lw, lh, this.colour, false, true);
    }
    const li = this.mu.ink, f = this.mu.final, { half: [blurred], quarter: [bloom] } = must(this.soft, 'the soft copies\' pictures');
    for (const u of [li, f]) {
      u.uScene.value = scene.texture; u.uInkDepth.value = ink.depthTexture; u.uInkId.value = ink.texture;
      u.uNearFar.value.set(camera.near, camera.far); u.uPx.value.set(1 / gridW, 1 / gridH);
    }
    this.pass(lines, 'ink', scene.texture);
    f.uInkLines.value = lines.texture; f.uBlur.value = blurred.texture; f.uBloom.value = bloom.texture; f.uDepth.value = scene.depthTexture;
    f.uFocus.value.set(far, look.dofRange, look.dofFall);
    f.uBloomK.value = look.bloom; f.uTime.value = time; f.uShaft.value = look.shaft; f.uVignette.value = look.vignette;
    f.uRain.value = rain; f.uWind.value = look.wind; f.uGrade.value.fromArray(look.grade);
    this.pass(null, 'final', scene.texture);
  }
}
