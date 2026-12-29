// Seeing where a drawing lands (hdEffects.ts, hdAtlas.ts). The scene paints with the canvas calls it always used, on a
// canvas that is then sent to the graphics card, and sending is dear: an empty sheet is not sent again, of a sheet with a
// little on it only that part is, and of a drawn card only that part goes on its atlas. So the scene is given a context
// that passes every call on and notes where each one draws and how.
import type { Ctx } from '../engine/gfx';
import type { Print } from './hdSheets';

/** What is drawn on, all of a canvas or a band of its rows: its size, the row it starts at, and what is to be told of a drawing. */
export interface Paper {
  w: number; h: number; top: number;
  /** A fingerprint of how it is drawn on. */
  readonly print: Print;
  /** A drawing call is made on it, wherever it lands. */
  touch(): void;
  /** Something is drawn within this part of it, in its own pixels. */
  mark(x0: number, y0: number, x1: number, y1: number): void;
}

/** The canvas calls that put something on a sheet. */
const DRAWS = new Set(['drawImage', 'fill', 'fillRect', 'stroke', 'strokeRect', 'fillText', 'strokeText', 'putImageData']);

/** A drawing call's argument that should be a number: NaN if it is not, so the call counts as covering the whole sheet. */
function numAt(a: unknown[], i: number): number { const v = a[i]; return typeof v === 'number' ? v : NaN; }
/** A picture's width or height, NaN if it has no plain number for it. */
function sizeOf(im: unknown, side: 'width' | 'height'): number {
  if (typeof im !== 'object' || im === null || !(side in im)) return NaN;
  const v: unknown = Reflect.get(im, side);
  return typeof v === 'number' ? v : NaN;
}

/** Note on `p` where a drawing call on context `g` lands. A picture or a rectangle says so; anything else (a path, text) counts as all of it. */
function note(p: Paper, g: Ctx, call: string, a: unknown[]): void {
  p.touch();
  p.print.call(g, call, a);
  let x = 0, y = 0, w = -1, h = 0;
  if (call === 'drawImage') {
    if (a.length >= 9) { x = numAt(a, 5); y = numAt(a, 6); w = numAt(a, 7); h = numAt(a, 8); }
    else if (a.length >= 5) { x = numAt(a, 1); y = numAt(a, 2); w = numAt(a, 3); h = numAt(a, 4); }
    else { const im = a[0]; x = numAt(a, 1); y = numAt(a, 2); w = sizeOf(im, 'width'); h = sizeOf(im, 'height'); }
  } else if (call === 'fillRect') { x = numAt(a, 0); y = numAt(a, 1); w = numAt(a, 2); h = numAt(a, 3); }
  if (w < 0 || !Number.isFinite(x + y + w + h)) { p.mark(0, 0, p.w, p.h); return; }
  // through the context's transform, to the paper's own pixels, with a pixel to spare
  const m = g.getTransform();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < 4; i++) {
    const px = i % 2 ? x + w : x, py = i > 1 ? y + h : y, sx = m.a * px + m.c * py + m.e, sy = m.b * px + m.d * py + m.f - p.top;
    if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
  }
  x0 = Math.max(0, Math.floor(x0) - 2); y0 = Math.max(0, Math.floor(y0) - 2); x1 = Math.min(p.w, Math.ceil(x1) + 2); y1 = Math.min(p.h, Math.ceil(y1) + 2);
  if (x0 < x1 && y0 < y1) p.mark(x0, y0, x1, y1);
}

/** A canvas and the context that sees what is drawn on it. */
export class Watched {
  private paper: Paper | null = null;
  private readonly seeing: Ctx;

  constructor(private readonly raw: Ctx) {
    const made = new Map<PropertyKey, unknown>();
    this.seeing = new Proxy(raw, {
      get: (t, k): unknown => {
        const v: unknown = Reflect.get(t, k);
        if (typeof v !== 'function') return v;
        let f = made.get(k);
        if (!f) {
          const bound: unknown = v.bind(t);
          made.set(k, f = typeof k === 'string' && DRAWS.has(k) ? (...a: unknown[]): unknown => { if (this.paper) note(this.paper, t, k, a); return Reflect.apply(v, t, a); }
            : k === 'clip' ? (...a: unknown[]): unknown => { this.paper?.print.spoil(); return Reflect.apply(v, t, a); } : bound);
        }
        return f;
      },
      set: (t, k, v) => Reflect.set(t, k, v),
    });
  }

  /** Let `draw` paint on `p`, which lies on this canvas, and nowhere else on it, with the map's point (x, y) at its top left. */
  draw(p: Paper, x: number, y: number, draw: (g: Ctx) => void): void {
    const g = this.raw;
    this.paper = p;
    // the paper's own clip is set on the canvas itself: only a clip the drawing makes spoils its print
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath(); g.rect(0, p.top, p.w, p.h); g.clip();
    g.translate(-x, -y + p.top);
    draw(this.seeing);
    g.restore();
  }
}
