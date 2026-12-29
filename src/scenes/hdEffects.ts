// The three sheets of effects the HD stage shows over the world (hdView.ts): what lies on the ground in the light and
// shade, what shines on the ground, and what is drawn over everything. They are three bands of one canvas, they cover the
// part of the map the screen can see, and a sheet is sent to the graphics card only where its picture changed.
import type { Diorama } from '../engine/diorama';
import { view, type Ctx } from '../engine/gfx';
import { sheet } from './hdAtlas';
import { Patches, Print } from './hdSheets';
import { Watched, type Paper } from './hdWatch';

/** What the sheets ask of the stage: where a point of the view meets the ground, how high its hills reach, and to take a picture. */
export type SheetStage = Pick<Diorama, 'ground' | 'highest' | 'picture'>;
/** Which sheet: the lit ground, the glowing ground, or the front. */
export type SheetN = 0 | 1 | 2;

/**
 * The sheets follow the camera in strides of this many map pixels, not pixel by pixel: between two strides whatever lies
 * still on the ground (ash, ditches, trap runes) is drawn where it was, so it is not sent to the graphics card again as he walks.
 */
const STRIDE = 64;
/** The most of the map they cover, in map pixels. */
const MOST_W = 2048, MOST_H = 1300;

/** One of the three: what was drawn on it this frame, and what the graphics card holds of it. */
class Sheet implements Paper {
  w = 0; h = 0; top = 0;
  /** How it was drawn this frame, and the frame before: drawn just as it was, over the same part of the map, it is not sent again (a trap rune between the frames of its flicker). */
  readonly print = new Print(); private readonly printWas = new Print();
  /** Was it drawn on this frame, and does the graphics card hold a drawing of the frame before? */
  touched = false; private held = true;
  /** The parts drawn on this frame, and those the graphics card holds something on. */
  private readonly parts = new Patches(); private readonly sent = new Patches();
  constructor(private readonly n: SheetN) {}

  touch(): void { this.touched = true; }
  mark(x0: number, y0: number, x1: number, y1: number): void { this.parts.add(x0, y0, x1, y1); }

  /** Start a frame on canvas `g`: wipe what was drawn on the last one. */
  begin(g: Ctx, w: number, h: number): void {
    this.w = w; this.h = h; this.top = this.n * h;
    const a = this.parts.at;
    for (let i = 0; i < a.length; i += 4) { const x0 = a[i] ?? 0, y0 = a[i + 1] ?? 0; g.clearRect(x0, this.top + y0, (a[i + 2] ?? 0) - x0, (a[i + 3] ?? 0) - y0); }
    this.parts.clear(); this.print.reset(); this.touched = false;
  }

  /** The whole canvas was sent. */
  whole(): void { this.held = this.touched; this.sent.copy(this.parts); this.printWas.copy(this.print); }

  /** Send what changed on it: what was drawn now, and what was drawn last frame and must be wiped, joined where they meet (in `out`). `moved` when the sheets lie elsewhere on the map than last frame. */
  send(to: SheetStage, cv: HTMLCanvasElement, moved: boolean, out: Patches): void {
    const same = !moved && this.print.same(this.printWas);
    this.printWas.copy(this.print);
    if (!this.touched && !this.held) return;
    this.held = this.touched;
    if (same) return; // the graphics card holds it already
    const was = this.sent.at, a = out.at;
    out.copy(this.parts);
    for (let i = 0; i < was.length; i += 4) out.add(was[i] ?? 0, was[i + 1] ?? 0, was[i + 2] ?? 0, was[i + 3] ?? 0);
    for (let i = 0; i < a.length; i += 4) {
      const x0 = a[i] ?? 0, y0 = a[i + 1] ?? 0, x1 = a[i + 2] ?? 0, y1 = a[i + 3] ?? 0;
      if (x1 > x0 && y1 > y0) to.picture('over', cv, cv.width, cv.height, y1 - y0, this.top + y0, x1 - x0, x0);
    }
    this.sent.copy(this.parts);
  }
}

export class EffectSheets {
  /** The rectangle of the map they cover. */
  readonly rect = { x: 0, y: 0, w: 4, h: 4 };
  private readonly three = [new Sheet(0), new Sheet(1), new Sheet(2)] as const;
  private over = sheet(4, 12); private watched = new Watched(this.over.g);
  /** The view the rectangle was worked out for, where it lies from the camera's corner, and the strides it moves in. */
  private fits = ''; private readonly off = { x: 0, y: 0 }; private strideX = 1; private strideY = 1;
  /** The canvas the graphics card holds, and where the sheets lay on the map when they were last sent. */
  private sent: HTMLCanvasElement | null = null; private readonly was = { x: NaN, y: NaN };
  private readonly sending = new Patches();

  /** Another area came on: what the screen can see of it is worked out anew. */
  refit(): void { this.fits = ''; }
  /** The graphics card holds something else by now: send them whole. */
  lost(): void { this.sent = null; }

  /** Start a frame that shows `vw` by `vh` map pixels from `cam`; `shot` is a cutscene's, which sees another part of the map every frame. */
  begin(st: SheetStage, cam: { x: number; y: number }, vw: number, vh: number, zoom: number, shot: boolean): void {
    // worked out once for each shape of screen, then it moves with the camera. A shot's is worked out every frame, on
    // sheets that only grow while the shot lasts
    const key = shot ? `${view.w} shot` : `${view.w} ${zoom}`, { rect, off } = this;
    if (key !== this.fits || shot) this.fit(st, cam, vw, vh, key, shot);
    rect.x = Math.floor(Math.round(cam.x + off.x) / this.strideX) * this.strideX;
    rect.y = Math.floor(Math.round(cam.y + off.y) / this.strideY) * this.strideY;
    this.over.g.setTransform(1, 0, 0, 1, 0, 0);
    for (const s of this.three) s.begin(this.over.g, rect.w, rect.h);
  }

  /** Work out the part of the map the screen can see, and have a canvas of that size. */
  private fit(st: SheetStage, cam: { x: number; y: number }, vw: number, vh: number, key: string, shot: boolean): void {
    const { rect, off } = this;
    const pts = ([[0, 0], [vw, 0], [0, vh], [vw, vh]] as const).map(([x, y]) => st.ground(x, y) ?? { x: cam.x, y: cam.y });
    const x0 = Math.floor(Math.min(...pts.map(p => p.x))) - 24, x1 = Math.ceil(Math.max(...pts.map(p => p.x))) + 24;
    const y0 = Math.floor(Math.min(...pts.map(p => p.y))) - 40, y1 = Math.ceil(Math.max(...pts.map(p => p.y)) + st.highest * 1.1) + 24;
    off.x = x0 - cam.x; off.y = y0 - cam.y;
    let w = Math.min(MOST_W, x1 - x0), h = Math.min(MOST_H, y1 - y0);
    // room for the strides they move in, unless they are as big as they may be already
    this.strideX = shot || w + STRIDE > MOST_W ? 1 : STRIDE; this.strideY = shot || h + STRIDE > MOST_H ? 1 : STRIDE;
    if (this.strideX > 1) w += STRIDE;
    if (this.strideY > 1) h += STRIDE;
    if (shot) {
      w = Math.max(rect.w, Math.min(MOST_W, Math.ceil(w / 128) * 128)); h = Math.max(rect.h, Math.min(MOST_H, Math.ceil(h / 128) * 128));
      // what it sees sits at the near side of a sheet that is bigger, or has room for no more: the far ground is lost in haze
      off.x = Math.round((x0 + x1 - w) / 2) - cam.x; off.y = y1 - h - cam.y;
    }
    if (key !== this.fits || w !== rect.w || h !== rect.h) { rect.w = w; rect.h = h; this.over = sheet(w, h * 3); this.watched = new Watched(this.over.g); }
    this.fits = key;
  }

  /** Draw on one of them, in map pixels. */
  draw(n: SheetN, draw: (g: Ctx) => void): void { this.watched.draw(this.three[n], this.rect.x, this.rect.y, draw); }

  /** Has nothing been drawn on this one this frame? What it showed before is wiped when the sheets are sent. */
  empty(n: SheetN): boolean { return !this.three[n].touched; }

  /** Send what changed: each sheet only if something was drawn on it, or to wipe what it showed last frame. */
  send(to: SheetStage): void {
    const { cv } = this.over, { rect, was } = this;
    if (this.sent !== cv) {
      to.picture('over', cv, cv.width, cv.height); this.sent = cv;
      for (const s of this.three) s.whole();
    } else for (const s of this.three) s.send(to, cv, rect.x !== was.x || rect.y !== was.y, this.sending);
    was.x = rect.x; was.y = rect.y;
  }
}
