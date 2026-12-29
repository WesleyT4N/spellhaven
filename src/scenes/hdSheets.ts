// The bookkeeping that keeps the HD stage's three 'over' sheets (lit ground, glowing ground, front; hdEffects.ts) from
// being sent to the graphics card more than they must: the parts of a sheet drawn on (Patches), and a fingerprint of
// how it was drawn (Print), so a sheet drawn just as it was last frame is not sent again.
import { unchanging } from '../engine/assets';

/** The most rectangles a sheet's drawing is kept as; past it the two that grow least are joined. */
const MAX_PATCHES = 8;
/** Two rectangles become one when that takes in no more than this much empty sheet, in pixels: one bigger send costs less than two small ones. */
const PATCH_SLACK = 64 * 64;

/**
 * The parts of a sheet drawn on, as a few rectangles: what is wiped and sent to the graphics card. One rectangle round
 * everything would send the whole sheet whenever two things are drawn far apart (two trap runes across the square).
 * Kept as four numbers a rectangle, x0 y0 x1 y1, so noting a drawing makes nothing.
 */
export class Patches {
  readonly at: number[] = [];
  get count(): number { return this.at.length / 4; }
  clear(): void { this.at.length = 0; }
  copy(from: Patches): void { this.at.length = 0; this.at.push(...from.at); }
  /** Take in a rectangle, joining it with any it overlaps or nearly fills the gap to. */
  add(x0: number, y0: number, x1: number, y1: number): void {
    const a = this.at;
    for (;;) {
      let best = -1, grow = Infinity;
      for (let i = 0; i < a.length; i += 4) {
        const ax0 = a[i] ?? 0, ay0 = a[i + 1] ?? 0, ax1 = a[i + 2] ?? 0, ay1 = a[i + 3] ?? 0;
        const g = (Math.max(ax1, x1) - Math.min(ax0, x0)) * (Math.max(ay1, y1) - Math.min(ay0, y0)) - (ax1 - ax0) * (ay1 - ay0) - (x1 - x0) * (y1 - y0);
        if (g < grow) { grow = g; best = i; }
      }
      if (best < 0 || (grow > PATCH_SLACK && a.length < MAX_PATCHES * 4)) break;
      // join it with that one, take that one out, and look again: the bigger rectangle may now reach another
      x0 = Math.min(x0, a[best] ?? x0); y0 = Math.min(y0, a[best + 1] ?? y0); x1 = Math.max(x1, a[best + 2] ?? x1); y1 = Math.max(y1, a[best + 3] ?? y1);
      a.splice(best, 4);
    }
    a.push(x0, y0, x1, y1);
  }
}

/** A number's bits, for the fingerprint. */
const F64 = new Float64Array(1), I32 = new Int32Array(F64.buffer);
/** Each string and picture seen gets a number, so the fingerprint takes it in without reading it. */
const strings = new Map<string, number>(), pictures = new WeakMap<object, number>();
let lastId = 0;
const stringId = (s: string): number => { let n = strings.get(s); if (n === undefined) strings.set(s, n = ++lastId); return n; };

/** Canvases that say when they are painted on, and how often each has been: a fingerprint can vouch for these too. */
const repaints = new WeakMap<object, number>();
/** Call this after painting on a canvas that is kept from frame to frame and drawn on a sheet, and once when it is made. */
export const repainted = (pic: object): void => { repaints.set(pic, (repaints.get(pic) ?? 0) + 1); };

/**
 * A fingerprint of the drawing calls made on a sheet in a frame: two running 32-bit hashes of each call, what it
 * draws from, where (through the transform), and the state that changes how it lands (alpha, blending, colour,
 * filter). Spoiled by anything it cannot vouch for: a path, text, a clip, or a picture that can change (a canvas
 * drawn on during play that does not say so with `repainted`). Two equal unspoiled prints mean the same pixels.
 */
export class Print {
  private a = 0; private b = 0; private spoiled = false;
  reset(): void { this.a = 0x811c9dc5; this.b = 0x2545f491; this.spoiled = false; }
  spoil(): void { this.spoiled = true; }
  same(o: Print): boolean { return !this.spoiled && !o.spoiled && this.a === o.a && this.b === o.b; }
  copy(o: Print): void { this.a = o.a; this.b = o.b; this.spoiled = o.spoiled; }
  private mix(x: number): void {
    this.a = Math.imul(this.a ^ x, 0x01000193);
    this.b = Math.imul(this.b ^ x ^ (this.b >>> 15), 0x2c1b3c6d) + 0x297a2d39 | 0;
  }
  /** One number that stands for the whole fingerprint (53 bits of it), or -1 if it is spoiled. */
  get key(): number { return this.spoiled ? -1 : (this.a >>> 0) * 0x200000 + (this.b & 0x1fffff); }
  /** Take in a plain number that decides how the drawing looks. */
  num(v: number): void { F64[0] = v; this.mix(I32[0] ?? 0); this.mix(I32[1] ?? 0); }
  private style(v: unknown): void {
    if (typeof v === 'string') this.mix(stringId(v));
    else this.spoiled = true; // a gradient or a pattern
  }
  /** Take in one drawing call on context `g` with arguments `a`. */
  call(g: CanvasRenderingContext2D, call: string, a: unknown[]): void {
    if (this.spoiled) return;
    if (call === 'drawImage') {
      const pic = a[0];
      const paints = typeof pic === 'object' && pic !== null ? repaints.get(pic) : undefined;
      if (typeof pic !== 'object' || pic === null || (paints === undefined && !unchanging(pic))) { this.spoiled = true; return; }
      let id = pictures.get(pic);
      if (id === undefined) pictures.set(pic, id = ++lastId);
      this.mix(1); this.mix(id); this.mix(paints ?? 0);
    } else if (call === 'fillRect') { this.mix(2); this.style(g.fillStyle); }
    else { this.spoiled = true; return; }
    for (let i = call === 'drawImage' ? 1 : 0; i < a.length; i++) { const v = a[i]; if (typeof v === 'number') this.num(v); else { this.spoiled = true; return; } }
    const m = g.getTransform();
    this.num(m.a); this.num(m.b); this.num(m.c); this.num(m.d); this.num(m.e); this.num(m.f);
    this.num(g.globalAlpha); this.mix(stringId(g.globalCompositeOperation)); this.mix(stringId(g.filter));
    this.num(g.shadowBlur); if (g.shadowBlur) this.style(g.shadowColor);
    this.mix(g.imageSmoothingEnabled ? 1 : 0);
  }
}
