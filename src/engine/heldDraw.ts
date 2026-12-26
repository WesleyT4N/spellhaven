// A canvas that is painted only when its picture changes. Drawing code draws on `c` as on any 2D context; nothing
// lands on the canvas yet, each call is written down. At the end of the frame `finish` looks at what was written: the
// very calls of the frame before would paint the very picture that is there, so the canvas is left alone, and
// anything else is painted afresh, call by call.
//
// main.ts holds the game's two full-screen canvases this way. Over the 3D stage they carry only the HUD, which stays
// as it is for most frames, and a phone pays for wiping and filling three million pixels whether they change or not.
import { unchanging } from './assets';
import type { Ctx } from './gfx';

/** Calls that change how later ones land. They are also made on the context that stands in for the canvas, so what drawing code reads back from it (a transform, an alpha) is right. */
const STATE = new Set(['save', 'restore', 'translate', 'scale', 'rotate', 'transform', 'setTransform', 'resetTransform', 'setLineDash']);
/** Calls that only answer something: made on the stand-in, and not written down. */
const ASK = new Set(['measureText', 'getTransform', 'getLineDash', 'getContextAttributes', 'createLinearGradient', 'createRadialGradient', 'createConicGradient', 'createPattern']);
/** Written before a property's name and value, where a call has its own name. */
const SET = '=';

export class HeldCanvas {
  /** Draw on this. */
  readonly c: Ctx;
  /** The last frame's calls end to end (a name, how many arguments, each argument), overwritten as this frame's come in. */
  private written: unknown[] = [];
  private at = 0;
  /** Everything written so far this frame is what the frame before wrote there. */
  private same = false;
  /** A picture that may have been drawn on since was drawn this frame, so equal calls prove nothing. */
  private unsure = false;

  /**
   * `standIn` is the context of a canvas nobody sees, which takes the state calls so that nothing touches the real one
   * before `finish`. `known` is a canvas of ours that is drawn onto this one: `finish` is told when it changed.
   */
  constructor(private real: Ctx, private standIn: Ctx, private known?: HTMLCanvasElement) {
    const made = new Map<PropertyKey, unknown>();
    this.c = new Proxy(standIn, {
      get: (t, k): unknown => {
        const had = made.get(k);
        if (had) return had;
        if (k === 'canvas') return real.canvas;
        const v: unknown = Reflect.get(t, k);
        if (typeof v !== 'function' || typeof k !== 'string') return v;
        const f = k === 'drawImage' ? this.picture.bind(this) : ASK.has(k) ? (...a: unknown[]): unknown => Reflect.apply(v, t, a)
          : STATE.has(k) ? (...a: unknown[]): void => { this.call(k, a); Reflect.apply(v, t, a); }
          : (...a: unknown[]): void => { this.call(k, a); };
        made.set(k, f);
        return f;
      },
      set: (t, k, v: unknown) => { this.write(SET); this.write(k); this.write(v); return Reflect.set(t, k, v); },
    });
  }

  private write(v: unknown): void {
    const i = this.at++;
    if (this.written[i] === v && i < this.written.length) return;
    this.written[i] = v;
    this.same = false;
  }
  private call(name: string, a: readonly unknown[]): void {
    this.write(name); this.write(a.length);
    for (let i = 0; i < a.length; i++) this.write(a[i]);
  }
  /** `drawImage`, by far the most frequent call: its 3, 5 or 9 arguments go down as `call` writes them, with no list made of them first. */
  private picture(pic: unknown, a: unknown, b: unknown, c?: unknown, d?: unknown, e?: unknown, f?: unknown, g?: unknown, h?: unknown): void {
    const n = h !== undefined ? 9 : d !== undefined ? 5 : 3;
    this.write('drawImage'); this.write(n); this.write(pic); this.write(a); this.write(b);
    if (n > 3) { this.write(c); this.write(d); }
    if (n > 5) { this.write(e); this.write(f); this.write(g); this.write(h); }
    if (typeof pic !== 'object' || pic === null || (pic !== this.known && !unchanging(pic))) this.unsure = true;
  }

  /** Start a frame: the state is a new canvas's, whatever the last frame left. */
  begin(): void {
    this.at = 0; this.same = true; this.unsure = false;
    this.standIn.save();
  }

  /** End the frame: paint it if its picture is a new one, or if `anyway` (the canvas was wiped, or `known` changed). Says whether it painted. */
  finish(anyway: boolean): boolean {
    this.standIn.restore();
    if (this.at !== this.written.length) { this.written.length = this.at; this.same = false; }
    if (this.same && !this.unsure && !anyway) return false;
    const { real, written } = this;
    real.save();
    for (let i = 0; i < written.length;) {
      const name = written[i++];
      if (name === SET) { Reflect.set(real, String(written[i]), written[i + 1]); i += 2; continue; }
      const n = Number(written[i++]), f: unknown = Reflect.get(real, String(name));
      if (typeof f === 'function') Reflect.apply(f, real, written.slice(i, i + n));
      i += n;
    }
    real.restore();
    return true;
  }
}
