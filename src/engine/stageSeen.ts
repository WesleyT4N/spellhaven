// Which quads of what the stage keeps on the graphics card a frame can show (diorama.ts): the still scenery, the grass on the
// lawns. They are sent once for the whole area, and the view shows a third of it or less, so each frame says which part of
// the map it can show and only the quads that can come into it are drawn, by handing the graphics card their corners' numbers.
import { BufferAttribute, DynamicDrawUsage, type BufferGeometry } from 'three';
import type { Part } from './stageCamera';

/** The two triangles of a quad, by its corners: top left, top right, bottom left, bottom right. */
export const CORNERS = [0, 1, 2, 2, 1, 3] as const;

/** How much more than was asked for is made ready to draw on every side (map pixels), so a walk has it made anew only now and then. */
const SPARE = 32;

/** The part of the map something was last made ready to draw for. */
export class ReadyPart implements Part {
  x0 = 0; y0 = 0; x1 = -1; y1 = -1;
  /** Nothing is ready. */
  none(): void { this.x0 = this.y0 = 0; this.x1 = this.y1 = -1; }
  /** Must it be made ready again to show `p`? Not while what there is holds all of that, and not far more. If so, this is now the part to make ready. */
  moved(p: Part): boolean {
    if (p.x0 >= this.x0 && p.x1 <= this.x1 && p.y0 >= this.y0 && p.y1 <= this.y1 && this.x1 - this.x0 <= p.x1 - p.x0 + 4 * SPARE && this.y1 - this.y0 <= p.y1 - p.y0 + 4 * SPARE) return false;
    this.x0 = p.x0 - SPARE; this.x1 = p.x1 + SPARE; this.y0 = p.y0 - SPARE; this.y1 = p.y1 + SPARE;
    return true;
  }
}

/** Numbers kept for each quad: the part of the map it stands on (x0, y0, x1, y1) and how far above or below flat ground it reaches. */
export const PLACE = 5;
/** How far from where it stands a thing may show, west, north, east and south, for each pixel it is high. */
export type Spread = readonly [number, number, number, number];
/**
 * How far that is for what stands. It shows at most this far behind its foot (the camera looks down least at the far side of
 * the view), and as far before it, for the picture of it that the water and the wet ground show.
 */
export const STANDING: Spread = [0, 1.35, 0, 1.35];
/** And for the shadows the sun throws, leaning `lean` east and reaching `reach` toward the viewer: in steps, so a sun that creeps on does not have them picked out anew each time. */
export function thrown(lean: number, reach: number): Spread {
  const step = (by: number): number => Math.ceil(Math.max(0, by) * 4) / 4;
  return [step(-lean), step(-reach), step(lean), step(reach)];
}

/** The quads of one kept list that are drawn now. */
export class SeenQuads {
  /** The corners of the quads drawn, six numbers each: what the graphics card is given. */
  private readonly index: BufferAttribute;
  private readonly ready = new ReadyPart(); private spread: Spread = [0, 0, 0, 0];

  /** `geo` draws the quads, `most` of them at most. */
  constructor(private readonly geo: BufferGeometry, most: number) {
    this.index = new BufferAttribute(new Uint32Array(most * 6), 1).setUsage(DynamicDrawUsage);
    geo.setIndex(this.index);
    geo.setDrawRange(0, 0);
  }

  /** The quads are others now, or stand elsewhere. */
  anew(): void { this.ready.none(); }

  /**
   * Draw those of the first `n` quads that `p` may show, by their `places` and how far they `spread`. Those drawn keep the
   * order they were handed over in, so what is drawn over what does not change.
   */
  show(places: Float32Array, n: number, p: Part, spread: Spread): void {
    const [w, north, e, s] = spread, was = this.spread;
    if (w !== was[0] || north !== was[1] || e !== was[2] || s !== was[3]) this.anew();
    const { ready, index } = this;
    if (!ready.moved(p)) return;
    this.spread = spread;
    const out = index.array;
    let k = 0;
    for (let i = 0, at = 0; i < n; i++, at += PLACE) {
      const h = places[at + 4] ?? 0;
      if ((places[at + 2] ?? 0) + e * h < ready.x0 || (places[at] ?? 0) - w * h > ready.x1 || (places[at + 3] ?? 0) + s * h < ready.y0 || (places[at + 1] ?? 0) - north * h > ready.y1) continue;
      const c = i * 4;
      out[k++] = c; out[k++] = c + 1; out[k++] = c + 2; out[k++] = c + 2; out[k++] = c + 1; out[k++] = c + 3;
    }
    this.geo.setDrawRange(0, k);
    if (!k) return;
    index.clearUpdateRanges(); index.addUpdateRange(0, k); index.needsUpdate = true;
  }
}
