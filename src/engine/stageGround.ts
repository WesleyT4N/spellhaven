// What the stage makes of an area's ground when it comes on (diorama.ts): the relief that lets cobbles catch the light, worked
// out from the picture of the ground on the graphics card, the grass planted on its lawns (meadow.ts), and where its
// water is. It is made once for each ground, not each frame.
import { BufferAttribute, BufferGeometry, InterleavedBuffer, InterleavedBufferAttribute, Mesh, NearestFilter, WebGLRenderTarget, type Camera, type WebGLRenderer } from 'three';
import { plant, TUFT_BYTES, TUFT_FLOATS, TUFT_H, TUFT_W, type Lie } from './meadow';
import type { Part } from './stageCamera';
import { STRETCH } from './stageLists';
import type { SharedUniforms, StageMaterials } from './stageMaterials';
import { PLACE, SeenQuads, type Spread } from './stageSeen';

export class StageGround {
  /** The picture of the ground, if it came as a canvas (a loaded image has no relief and no grass). */
  private pic: HTMLCanvasElement | null = null;
  private wet: { w: number; h: number; data: Uint8Array } | null = null;
  private relief: WebGLRenderTarget | null = null; private banks: WebGLRenderTarget | null = null;
  /** Goes up with every new picture or water, and the one the relief was worked out for. */
  private version = 0; private workedOut = -1;
  private grown = false;
  /** The grass, where each tuft of it stands, and which of them are drawn. */
  private lawn: { mesh: Mesh; count: number; places: Float32Array; seen: SeenQuads } | null = null;

  /** `post` is the stage's mesh that fills a picture, and `flat` the camera it is drawn with. */
  constructor(private readonly u: SharedUniforms, private readonly m: StageMaterials, private readonly post: Mesh, private readonly flat: Camera) {}

  /** Another picture of the ground, or the same one painted again. */
  picture(src: TexImageSource): void { this.version++; this.pic = src instanceof HTMLCanvasElement ? src : null; }
  /** Which corners of the map are water, as a grid of 0 to 255. */
  water(w: number, h: number, data: Uint8Array): void { this.version++; this.wet = { w, h, data }; }
  /** Its grass is planted before the next picture is drawn. */
  replant(): void { this.grown = false; }
  /** The graphics card lost what was drawn on it: work the relief out again. */
  lost(): void { this.workedOut = -1; }

  /** Is any water in the part of the map the view can see? */
  waterIn(x0: number, y0: number, x1: number, y1: number): boolean {
    const g = this.wet;
    if (!g) return false;
    const c = (v: number, max: number): number => Math.max(0, Math.min(max - 1, v));
    for (let y = c(Math.floor(y0 / 32), g.h); y <= c(Math.ceil(y1 / 32), g.h); y++) for (let x = c(Math.floor(x0 / 32), g.w); x <= c(Math.ceil(x1 / 32), g.w); x++) if (g.data[y * g.w + x]) return true;
    return false;
  }

  /** Work out the relief and the grass of the ground now shown, if they are another's. No grass grows in a room. */
  ready(r: WebGLRenderer, room: boolean, lie?: Lie): void {
    const pic = this.pic, u = this.u;
    if (!pic) return;
    if (this.workedOut !== this.version) {
      this.workedOut = this.version;
      const sheet = (): WebGLRenderTarget => new WebGLRenderTarget(pic.width, pic.height, { depthBuffer: false, generateMipmaps: false, minFilter: NearestFilter, magFilter: NearestFilter });
      if (!this.relief || !this.banks || this.relief.width !== pic.width || this.relief.height !== pic.height) {
        this.relief?.dispose(); this.banks?.dispose();
        this.relief = sheet(); this.banks = sheet();
      }
      // where the water is comes first, and is only needed for the relief. It is kept for the next time: phones' drivers
      // do not like a picture thrown away in the frame that read it
      const banks = this.banks;
      this.post.material = this.m.banks;
      r.setRenderTarget(banks); r.render(this.post, this.flat);
      u.uBanks.value = banks.texture;
      this.post.material = this.m.relief;
      r.setRenderTarget(this.relief); r.render(this.post, this.flat);
      u.uBanks.value = null;
      u.uRelief.value = this.relief.texture;
    }
    if (!this.grown) {
      this.grown = true;
      const px = room ? undefined : pic.getContext('2d')?.getImageData(0, 0, pic.width, pic.height).data;
      const p = px ? plant(px, pic.width, pic.height, lie) : null;
      this.lawn?.mesh.geometry.dispose(); this.lawn = null;
      if (p?.count) {
        const geo = new BufferGeometry(), places = new InterleavedBuffer(p.places, TUFT_FLOATS);
        geo.setAttribute('position', new InterleavedBufferAttribute(places, 3, 0));
        geo.setAttribute('aFrom', new InterleavedBufferAttribute(places, 2, 3));
        geo.setAttribute('aTuft', new BufferAttribute(p.tufts, TUFT_BYTES));
        const mesh = new Mesh(geo, this.m.meadow), stand = new Float32Array(p.count * PLACE);
        mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrix.copy(STRETCH); mesh.matrixWorldNeedsUpdate = true;
        for (let i = 0; i < p.count; i++) {
          const at = i * 4 * TUFT_FLOATS, x = p.places[at] ?? 0, y = p.places[at + 1] ?? 0;
          stand.set([x - TUFT_W / 2, y, x + TUFT_W / 2, y, Math.abs(p.places[at + 2] ?? 0) + TUFT_H], i * PLACE);
        }
        this.lawn = { mesh, count: p.count, places: stand, seen: new SeenQuads(geo, p.count) };
      }
    }
  }

  /** Draw the grass this part of the map may show, into the target already set. */
  drawGrass(r: WebGLRenderer, camera: Camera, p: Part, spread: Spread): void {
    const l = this.lawn;
    if (!l || !this.u.uTufts.value) return;
    l.seen.show(l.places, l.count, p, spread);
    if (l.mesh.geometry.drawRange.count) r.render(l.mesh, camera);
  }
}
