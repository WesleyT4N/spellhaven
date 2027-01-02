// Ground that is not flat (diorama.ts): the hills, slopes and ledges of the area shown, as one mesh on the graphics card
// (hills.ts). The stage asks `at` how high the ground stands under whatever it puts down, and lifts it by that. The last few
// areas' meshes are kept, so walking back into one, or the tide drawing the beach's ground again, makes nothing.
//
// The shadows on the ground are worked out as if it were flat (VERT_CAST), and every shader looks one up by its place on
// the map, so they lie over the hills by themselves. What the hills themselves keep the sun from is worked out at
// each corner of the mesh, and drawn into the same picture (`shade`).
import { BufferGeometry, Mesh, type ShaderMaterial } from 'three';
import { Hills, type Hole, type Rise } from './hills';
import { Kept } from './kept';
import type { Part } from './stageCamera';
import { STRETCH, type Drawn } from './stageLists';

/** What the meshes are made of while the ground is flat: nothing, and it is not drawn. */
const NONE = new BufferGeometry();

export class StageRise implements Drawn {
  /** The mesh, once for each material the ground is drawn with, and last for the shade the hills throw on it. */
  readonly meshes: Mesh[];
  /** The hills of the area shown, or null when it is flat. */
  private hills: Hills | null = null;
  private readonly kept = new Kept<Hills>(h => { h.drop(); });

  constructor(ground: ShaderMaterial[], shade: ShaderMaterial) {
    this.meshes = [...ground, shade].map(m => {
      const mesh = new Mesh(NONE, m);
      mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.matrix.copy(STRETCH); mesh.matrixWorldNeedsUpdate = true;
      return mesh;
    });
  }

  /** How many corners the whole mesh is drawn from: 0 when the ground is flat, and this is not used. */
  get length(): number { return this.hills?.length ?? 0; }
  /** The highest the ground stands, in map pixels. */
  get max(): number { return this.hills?.max ?? 0; }
  /** How high the ground stands at a point of the map. */
  at(x: number, y: number): number { return this.hills ? this.hills.rise.at(x, y) : 0; }
  /** How fast it rises there, in pixels for each pixel east and south. */
  slope(x: number, y: number): [number, number] { return this.hills?.slope(x, y) ?? [0, 0]; }

  /** Lay another area's ground, or none when it is flat. */
  lay(rise: Rise | null, hole: Hole | null): void {
    // (a hole is made known afresh each time, so ground with one is never taken for ground kept)
    const h = this.hills = rise && this.kept.of(hole ?? rise.key, () => new Hills(rise, hole));
    h?.anew();
    this.meshes.forEach((m, i) => { m.geometry = !h ? NONE : i < this.meshes.length - 1 ? h.ground : h.shade; });
  }

  /** This frame can show no more of the map than this part of it: draw the squares there. */
  show(p: Part): void { this.hills?.show(p); }
  /** Work out where the hills keep off the sun, whose light leans `lean` east and reaches `reach` toward the viewer for each pixel it falls. */
  sun(lean: number, reach: number): void { this.hills?.sun(lean, reach); }

  /** Nothing to send: it is sent when it is laid. */
  send(): void { /* kept on the graphics card */ }
}
