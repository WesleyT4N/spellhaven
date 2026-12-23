// The HD-2D view: the play scene's world shown on the diorama stage (src/engine/diorama.ts) instead of being
// painted flat. This file is the go-between. The scene still draws everything with the same 2D drawing calls it
// always used; here they are caught on sheets and atlases, which the stage shows as a ground plane, upright cards
// and sheets of effects, lit and finished with shadows, depth of field and bloom. Looks only: nothing here is saved.
//
// Every area is shown here, the tower's room too, and the numbers are Claude's picks.
import { assetImage, drawable } from '../engine/assets';
import { stripOutline } from '../engine/ink';
import { Diorama, eachCorner, type DioramaLook } from '../engine/diorama';
import type { ToonFx } from '../engine/toonFx';
import { H, view, type Ctx } from '../engine/gfx';
import { areaH, areaW, TILE, type Area } from '../game/area';
import { cornerAt } from '../game/area';
import { heightAt, RISE } from '../game/height';
import { skyColour } from './day';
import { lightAt } from './shadows';
import type { Model, V } from './hdModels';
import { must } from '../must';
import { Patches, Print } from './hdSheets';

/** The stage. Without WebGL2 there is none, and the world cannot be shown (main.ts says so). */
interface Hd { stage: Diorama | null; canvas: HTMLCanvasElement | null; layer: Ctx | null; drew: boolean }
export const hd: Hd = { stage: null, canvas: null, layer: null, drew: false };

/** Set up the stage on its own canvas, under the game's. `layer` is the context the scenes draw to: only it is ever shown in HD. */
export function installHd(canvas: HTMLCanvasElement, layer: Ctx): void {
  hd.canvas = canvas; hd.layer = layer;
  hd.stage = Diorama.make(canvas);
}
/** Is a world drawn to `c` this frame to go on the stage? */
export const hdFor = (c: Ctx): boolean => !!hd.stage && c === hd.layer;

/** How far above the ground the sheet of effects floats: about the height of a staff's tip. */
export const FRONT_LIFT = 14;

interface Cell { u: number; v: number; w: number; h: number }
/** A rectangle of a sheet, [x0, y0, x1, y1], empty when x0 > x1. */
type Box = [number, number, number, number];
/** One of a thing for each of the three sheets of the 'over' picture (lit ground, glowing ground, front). */
type PerSheet<T> = [T, T, T];
const SHEETS = [0, 1, 2] as const;
/** The canvas calls that put something on a sheet. */
const DRAWS = new Set(['drawImage', 'fill', 'fillRect', 'stroke', 'strokeRect', 'fillText', 'strokeText', 'putImageData']);

/** Shelves: cells side by side along a row, a new row when one is full. */
class Shelves {
  private x = 0; private y = 0; private rowH = 0;
  constructor(readonly w: number, readonly h: number) {}
  reset(): void { this.x = this.y = this.rowH = 0; }
  /** How many rows from the top have been handed out. */
  get used(): number { return Math.min(this.h, this.y + this.rowH); }
  take(w: number, h: number): Cell | null {
    const W = w + 2, Hh = h + 2;
    if (this.x + W > this.w) { this.x = 0; this.y += this.rowH; this.rowH = 0; }
    if (this.y + Hh > this.h || W > this.w) return null;
    const c = { u: this.x + 1, v: this.y + 1, w, h };
    this.x += W; this.rowH = Math.max(this.rowH, Hh);
    return c;
  }
}

/** A drawing call's argument that should be a number: NaN if it is not, so the call counts as covering the whole sheet. */
function numAt(a: unknown[], i: number): number { const v = a[i]; return typeof v === 'number' ? v : NaN; }
/** A picture's width or height, NaN if it has no plain number for it. */
function sizeOf(im: unknown, side: 'width' | 'height'): number {
  if (typeof im !== 'object' || im === null || !(side in im)) return NaN;
  const v: unknown = Reflect.get(im, side);
  return typeof v === 'number' ? v : NaN;
}

function sheet(w: number, h: number): { cv: HTMLCanvasElement; g: Ctx } {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = must(cv.getContext('2d'), 'a 2D canvas');
  g.imageSmoothingEnabled = false;
  return { cv, g };
}

/** How a model is drawn this frame when it is not simply standing: wearing another picture of the same layout (`tex`, with where its foot is relative to the model's), moved (`turn`, on each corner), held still in the wind, dissolving (`fade`, 0 to 1), or held up off the ground (`lift`, pixels). */
export interface ModelOpts { tex?: { path: string; dx: number; dy: number }; turn?: (q: V) => V; still?: boolean; fade?: number; lift?: number }
export interface CardOpts {
  /** Throws a shadow: true for its own picture, or a drawing of what throws it (a body without its health bar). */
  shadow?: boolean | ((g: Ctx) => void);
  /** The oval under a character's feet: half the width of the feet. */
  blob?: number;
  /** Sways in the wind: pixels at its top. */
  sway?: number;
  /** Shines by itself (0 to 1): the dark does not dim it. */
  glow?: number;
  /** Held up off the ground: pixels. */
  lift?: number;
}

const rgb = (c: readonly [number, number, number], k = 1): [number, number, number] => [c[0] / 255 * k, c[1] / 255 * k, c[2] / 255 * k];

/** How dark it is, 0 (day) to 1 (deep night), from the sky's tint. */
export function nightOf(minutes: number): number {
  const [r, g, b] = skyColour(minutes);
  return Math.max(0, Math.min(1, (1 - (r * 0.3 + g * 0.59 + b * 0.11) / 255) / 0.6));
}

/**
 * The sheets follow the camera in strides of this many map pixels, not pixel by pixel: between two strides whatever lies
 * still on the ground (ash, ditches, trap runes) is drawn where it was, so it is not sent to the graphics card again as he walks.
 */
const SHEET_STRIDE = 64;

/** How many of the live atlas's 1024 rows may be in use before it is emptied at the start of a frame: what is left holds the cards of the busiest frame. */
const LIVE_FULL = 512;

/** The air of a clear day. */
const STILL_AIR = { rain: 0, fog: 0, wind: 0, flash: 0 } as const;
/** One frame of a world on the stage. The play scene owns one and calls it in the order it used to paint. */
export class HdView {
  private fixed = sheet(2048, 2048); private fixedShelves = new Shelves(2048, 2048); private fixedCells = new Map<string, Cell | null>(); private fixedSent = false;
  // the parts of the fixed atlas that new sprites were put on since it was last sent
  private fixedNew = new Patches();
  private live = sheet(2048, 1024); private liveShelves = new Shelves(2048, 1024);
  // what a drawn card is painted on first, so that only the part really drawn on goes to the live atlas
  private scratch = sheet(256, 256);
  // the drawn cards the live atlas holds, by the fingerprint of how each was drawn, and the parts of it drawn on this frame: a card
  // drawn just as one it holds (a character between two frames of its walk, or back at the same frame) is neither put there nor sent again
  private cards = new Map<number, Cell>(); private cardPrint = new Print(); private liveNew = new Patches();
  private over = sheet(4, 12); private rect = { x: 0, y: 0, w: 4, h: 4 }; private rectFor = ''; private rectOff = { x: 0, y: 0 }; private strideX = 1; private strideY = 1;
  private models = 0; private stillModels = 0; private overSent: HTMLCanvasElement | null = null;
  // which of the three sheets were drawn on this frame, and which still hold last frame's drawing on the graphics card
  private touched: PerSheet<boolean> = [false, false, false]; private held: PerSheet<boolean> = [true, true, true]; private sheetN = 0;
  // the parts of each sheet drawn on this frame, and the parts the graphics card still holds from the last one, in the sheet's own pixels
  private drawnOn: PerSheet<Patches> = [new Patches(), new Patches(), new Patches()]; private sent: PerSheet<Patches> = [new Patches(), new Patches(), new Patches()];
  private sending = new Patches(); private watchers = new WeakMap<Ctx, Ctx>();
  // how each sheet was drawn this frame and last (hdSheets.ts), and where the sheets stood on the map last frame: a sheet drawn
  // just as it was, over the same part of the map, is not sent again (a trap rune between the frames of its flicker)
  private prints: PerSheet<Print> = [new Print(), new Print(), new Print()]; private printsWas: PerSheet<Print> = [new Print(), new Print(), new Print()];
  private rectWas = { x: NaN, y: NaN };
  // where `note` keeps what it sees on a drawn card's scratch canvas (`sheetN` -1; a sheet keeps its own in `drawnOn`): the box it grows
  // ([x0, y0, x1, y1], empty when x0 > x1), the size it is held to, and the row its picture starts at on the canvas
  private capBox: Box = [1, 0, 0, 0]; private noteW = 0; private noteH = 0; private noteTop = 0;
  private area: Area | null = null; private groundPic: HTMLCanvasElement | null = null;
  private backdrop: Array<{ path: string; x: number; y: number; footX: number; footY: number }> = [];
  private lean = 0; private reach = 0.3; private shadowK = 1;
  private tufted = false;
  private time = 0; private focus = { x: 0, y: 0 }; private indoors = false; private zoom = 1;

  private get stage(): Diorama { return must(hd.stage, 'the HD stage'); }

  /** Start a frame. `cam` is the camera's top-left corner on the map; with `zoom` the stage shows 1/zoom of the screen's view from there, drawn that much bigger; `ground` is the picture of the area's whole ground. A cutscene's shot has a `lens`: how it looks at the stage, and the zoom it set out from (`rest`). */
  begin(area: Area, cam: { x: number; y: number }, ground: HTMLCanvasElement, minutes: number, step: number, focus: { x: number; y: number }, indoors = false, zoom = 1, lens?: { pitch: number; turn: number; rest: number }): void {
    const st = this.stage;
    const vw = view.w / zoom, vh = H / zoom;
    if (st.drawnBy !== this) {
      // another scene had the stage (a look in on somewhere else): its ground and its sprites are on the graphics card, so ours are sent again
      st.drawnBy = this;
      this.area = null; this.groundPic = null; this.fixedSent = false; this.overSent = null; this.emptyLive();
    }
    this.zoom = zoom;
    st.begin({ x: cam.x, y: cam.y, viewW: vw, viewH: vh, ...(lens ? { lens: { pitch: lens.pitch, turn: lens.turn, gridW: view.w / lens.rest, gridH: H / lens.rest } } : {}) });
    this.time = step / 60; this.focus = focus;
    if (area !== this.area || ground !== this.groundPic) {
      // the tide draws the beach's ground again as it comes and goes, but only over sand: the grass stays as it is
      if (!area.sea || area.id !== this.area?.id) st.replant();
      this.area = area; this.groundPic = ground;
      st.picture('ground', ground, areaW(area), areaH(area));
      const w = area.cols + 1, h = area.rows + 1, wet = new Uint8Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) wet[y * w + x] = cornerAt(area, x, y) === 'water' ? 255 : 0;
      st.grid('water', w, h, wet);
      this.backdrop = indoors ? [] : makeBackdrop(area);
      const well = area.props.find(p => p.opening), open = well?.opening;
      st.lie(area.heights ? { w: areaW(area), h: areaH(area), step: RISE, at: (x, y) => heightAt(area, x, y) } : null,
        well && open ? { x0: well.x - open.halfW, y0: well.y - open.up, x1: well.x + open.halfW, y1: well.y } : null);
      this.rectFor = '';
    }
    // the part of the map the screen can see: worked out once for each shape of screen, then it moves with the camera.
    // A shot sees another part every frame, so it is worked out every frame, on sheets that only grow while the shot lasts
    const key = lens ? `${view.w} shot` : `${view.w} ${zoom}`;
    if (key !== this.rectFor || lens) {
      const pts = ([[0, 0], [vw, 0], [0, vh], [vw, vh]] as const).map(([x, y]) => st.ground(x, y) ?? { x: cam.x, y: cam.y });
      const x0 = Math.floor(Math.min(...pts.map(p => p.x))) - 24, x1 = Math.ceil(Math.max(...pts.map(p => p.x))) + 24;
      const y0 = Math.floor(Math.min(...pts.map(p => p.y))) - 40, y1 = Math.ceil(Math.max(...pts.map(p => p.y)) + st.highest * 1.1) + 24;
      this.rectOff = { x: x0 - cam.x, y: y0 - cam.y };
      let w = Math.min(2048, x1 - x0), h = Math.min(1300, y1 - y0);
      // room for the strides the sheets move in, unless they are as big as they may be already
      this.strideX = lens || w + SHEET_STRIDE > 2048 ? 1 : SHEET_STRIDE; this.strideY = lens || h + SHEET_STRIDE > 1300 ? 1 : SHEET_STRIDE;
      if (this.strideX > 1) w += SHEET_STRIDE;
      if (this.strideY > 1) h += SHEET_STRIDE;
      if (lens) {
        w = Math.max(this.rect.w, Math.min(2048, Math.ceil(w / 128) * 128)); h = Math.max(this.rect.h, Math.min(1300, Math.ceil(h / 128) * 128));
        // what it sees sits at the near side of a sheet that is bigger, or has room for no more: the far ground is lost in haze
        this.rectOff.x = Math.round((x0 + x1 - w) / 2) - cam.x; this.rectOff.y = y1 - h - cam.y;
      }
      if (key !== this.rectFor || w !== this.rect.w || h !== this.rect.h) { this.rect.w = w; this.rect.h = h; this.over = sheet(w, h * 3); }
      this.rectFor = key;
    }
    this.rect.x = Math.floor(Math.round(cam.x + this.rectOff.x) / this.strideX) * this.strideX;
    this.rect.y = Math.floor(Math.round(cam.y + this.rectOff.y) / this.strideY) * this.strideY;
    // wipe only what was drawn last frame: on each sheet its box, on the live atlas the part its shelves used
    const g = this.over.g, rh = this.rect.h;
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const n of SHEETS) {
      const a = this.drawnOn[n].at;
      for (let i = 0; i < a.length; i += 4) { const x0 = a[i] ?? 0, y0 = a[i + 1] ?? 0; g.clearRect(x0, n * rh + y0, (a[i + 2] ?? 0) - x0, (a[i + 3] ?? 0) - y0); }
    }
    if (this.liveShelves.used > LIVE_FULL) this.emptyLive();
    this.models = this.stillModels; this.touched[0] = this.touched[1] = this.touched[2] = false;
    for (const p of this.drawnOn) p.clear();
    for (const p of this.prints) p.reset();
    // the sun: the light of the hour (shadows.ts), thrown further, because the ground has room for it
    this.indoors = indoors;
    const l = lightAt(minutes, indoors), low = !indoors;
    this.lean = l.lean * (low ? 2 : 1.25); this.reach = l.reach * (low ? 3.1 : 1.5); this.shadowK = l.alpha;
    // with a low sun nothing stands square under it at noon: it always leans a little
    if (low) this.lean += 0.28;
    this.seen = 0; this.changed = false;
  }

  // The still scenery (props that do not move, the trees beyond the map's edge) is sent to the graphics card once and
  // drawn from there every frame (Diorama.record). Each frame the scene says what it would put there (`still`); only
  // when that differs from what was recorded is it recorded again (`stale`, then `scenery`).
  private kept: Array<string | number> = []; private seen = 0; private changed = false;
  private keptFor: { area: Area | null; casts: boolean } = { area: null, casts: false };

  /** One piece of still scenery this frame, by what decides how it looks: its id, its picture, where it stands and how far it is built (Prop.course). Nothing is made. */
  still(id: string, path: string, x: number, y: number, course = 0): void {
    const k = this.kept, i = this.seen;
    if (k[i] !== id || k[i + 1] !== path || k[i + 2] !== x || k[i + 3] !== y || k[i + 4] !== course) { k[i] = id; k[i + 1] = path; k[i + 2] = x; k[i + 3] = y; k[i + 4] = course; this.changed = true; }
    this.seen = i + 5;
  }

  /** Does the still scenery need recording again: something in it changed, or another area or scene drew last, or the shadows came or went. */
  get stale(): boolean {
    const f = this.keptFor, casts = this.shadowK > 0;
    return this.changed || this.seen !== this.kept.length || f.area !== this.area || f.casts !== casts || this.stage.scenery !== f;
  }

  /** Record the still scenery: what `draw` puts on the stage, with the trees beyond the edge, is drawn every frame from now until it is recorded again. */
  scenery(draw: () => void): void {
    this.kept.length = this.seen;
    const f = this.keptFor = { area: this.area, casts: this.shadowK > 0 };
    this.models = 0;
    this.stage.record(f, () => {
      for (const b of this.backdrop) this.sprite(b.path, b.x - b.footX, b.y - b.footY, b.y, { shadow: true, sway: 1.2 });
      draw();
    });
    this.stillModels = this.models;
  }

  /** What the weather does to the light of the open air this frame: rain and fog in it, 0 to 1, a storm's wind, and the light of a bolt just landed (weatherFx.ts). Set by the scene; none in a room. */
  air: Readonly<{ rain: number; fog: number; wind: number; flash: number }> = STILL_AIR;

  /** The rectangle of the map the sheets cover. */
  get covered(): { x: number; y: number; w: number; h: number } { return this.rect; }

  /**
   * A drawing context that notes where something is really drawn on it (`note`): an empty sheet is not sent to the
   * graphics card again, of a sheet with a little on it only that part is, and of a drawn card only that part goes on
   * the live atlas. A picture or a rectangle says where it lands; anything else (a path, text) counts as all of it.
   */
  private watch(g: Ctx): Ctx {
    const had = this.watchers.get(g);
    if (had) return had;
    const made = new Map<PropertyKey, unknown>();
    const w = new Proxy(g, {
      get: (t, k): unknown => {
        const v: unknown = Reflect.get(t, k);
        if (typeof v !== 'function') return v;
        let f = made.get(k);
        if (!f) {
          const bound: unknown = v.bind(t);
          made.set(k, f = typeof k === 'string' && DRAWS.has(k) ? (...a: unknown[]): unknown => { this.note(t, k, a); return Reflect.apply(v, t, a); }
            : k === 'clip' ? (...a: unknown[]): unknown => { (this.prints[this.sheetN] ?? this.cardPrint).spoil(); return Reflect.apply(v, t, a); } : bound);
        }
        return f;
      },
      set: (t, k, v) => Reflect.set(t, k, v),
    });
    this.watchers.set(g, w);
    return w;
  }

  /** Take every drawn card off the live atlas: they are put there afresh as they are drawn. */
  private emptyLive(): void {
    this.live.g.clearRect(0, 0, 2048, this.liveShelves.used);
    this.liveShelves.reset(); this.cards.clear(); this.liveNew.clear();
  }

  /** Note where a drawing call lands: on the sheet being drawn, or on the scratch canvas (`sheetN` -1). */
  private note(g: Ctx, call: string, a: unknown[]): void {
    const n = this.sheetN, b = this.capBox, rw = this.noteW, rh = this.noteH, on = n >= 0 ? this.drawnOn[n] : undefined;
    if (on) this.touched[n] = true;
    (this.prints[n] ?? this.cardPrint).call(g, call, a);
    let x = 0, y = 0, w = -1, h = 0;
    if (call === 'drawImage') {
      if (a.length >= 9) { x = numAt(a, 5); y = numAt(a, 6); w = numAt(a, 7); h = numAt(a, 8); }
      else if (a.length >= 5) { x = numAt(a, 1); y = numAt(a, 2); w = numAt(a, 3); h = numAt(a, 4); }
      else { const im = a[0]; x = numAt(a, 1); y = numAt(a, 2); w = sizeOf(im, 'width'); h = sizeOf(im, 'height'); }
    } else if (call === 'fillRect') { x = numAt(a, 0); y = numAt(a, 1); w = numAt(a, 2); h = numAt(a, 3); }
    if (w < 0 || !Number.isFinite(x + y + w + h)) {
      if (on) on.add(0, 0, rw, rh);
      else { b[0] = 0; b[1] = 0; b[2] = rw; b[3] = rh; }
      return;
    }
    // through the context's transform, to the sheet's own pixels, with a pixel to spare
    const m = g.getTransform(), top = this.noteTop;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 4; i++) {
      const px = i % 2 ? x + w : x, py = i > 1 ? y + h : y, sx = m.a * px + m.c * py + m.e, sy = m.b * px + m.d * py + m.f - top;
      if (sx < x0) x0 = sx; if (sx > x1) x1 = sx; if (sy < y0) y0 = sy; if (sy > y1) y1 = sy;
    }
    x0 = Math.max(0, Math.floor(x0) - 2); y0 = Math.max(0, Math.floor(y0) - 2); x1 = Math.min(rw, Math.ceil(x1) + 2); y1 = Math.min(rh, Math.ceil(y1) + 2);
    if (x0 >= x1 || y0 >= y1) return;
    if (on) on.add(x0, y0, x1, y1);
    else if (b[0] > b[2]) { b[0] = x0; b[1] = y0; b[2] = x1; b[3] = y1; }
    else { b[0] = Math.min(b[0], x0); b[1] = Math.min(b[1], y0); b[2] = Math.max(b[2], x1); b[3] = Math.max(b[3], y1); }
  }

  private onSheet(n: 0 | 1 | 2, draw: (g: Ctx) => void): void {
    const raw = this.over.g, g = this.watch(raw), r = this.rect;
    this.sheetN = n; this.noteW = r.w; this.noteH = r.h; this.noteTop = n * r.h;
    // the sheet's own clip is set on the canvas itself: only a clip the drawing makes spoils its print
    raw.save();
    raw.setTransform(1, 0, 0, 1, 0, 0);
    raw.beginPath(); raw.rect(0, n * r.h, r.w, r.h); raw.clip();
    raw.translate(-r.x, -r.y + n * r.h);
    draw(g);
    raw.restore();
  }
  /** Draw (in map pixels) onto the ground, where the light and shadows fall on it. */
  lit(draw: (g: Ctx) => void): void { this.onSheet(0, draw); }
  /** Draw onto the ground something that shines: a rune circle, a warning. */
  shining(draw: (g: Ctx) => void): void { this.onSheet(1, draw); }
  /** Draw over everything: spell effects, marks over heads. */
  front(draw: (g: Ctx) => void): void { this.onSheet(2, draw); }

  /** A picture standing on the ground where `sprite(c, path, x, y)` would paint it, meeting the ground at `footY`. */
  sprite(path: string, x: number, y: number, footY: number, o: CardOpts = {}): void {
    if (!path) return;
    const cell = this.fixedCell(path);
    if (!cell) return;
    const pad = (cell.w - (drawable(path)?.width ?? cell.w)) / 2;
    this.place(0, cell, Math.round(x) - pad, Math.round(y) - pad, footY, cell, o);
  }

  /**
   * One frame of a sheet of pictures (the part at (sx, sy), w by h) standing with its top-left at (x, y), meeting the
   * ground at `footY`, as `cell(c, path, ...)` would paint it. It comes from the fixed atlas, which holds the whole
   * sheet: an animation's frames are sent to the graphics card once, not drawn and sent again every frame.
   */
  frame(path: string, sx: number, sy: number, w: number, h: number, x: number, y: number, footY: number, o: CardOpts = {}): void {
    const cell = this.fixedCell(path), d = drawable(path);
    if (!cell || !d) return;
    const c = { u: cell.u + d.pad + sx, v: cell.v + d.pad + sy, w, h };
    this.place(0, c, Math.round(x), Math.round(y), footY, c, o);
  }

  /** A cell of the fixed atlas has a new picture: only that part is sent to the graphics card, so a sprite seen for the first time does not send the whole atlas again. */
  private fresh(c: Cell): void {
    this.fixedNew.add(Math.max(0, c.u - 2), Math.max(0, c.v - 2), Math.min(2048, c.u + c.w + 2), Math.min(2048, c.v + c.h + 2));
  }

  private fixedCell(path: string): Cell | null {
    let cell = this.fixedCells.get(path);
    if (cell === undefined) {
      const d = drawable(path);
      if (!d) return null;
      cell = this.fixedShelves.take(d.width + d.pad * 2, d.height + d.pad * 2);
      this.fixedCells.set(path, cell);
      if (cell) { this.fixed.g.drawImage(d.img, cell.u, cell.v); this.fresh(cell); }
    }
    return cell;
  }

  /**
   * A sprite as a model wears it: the plain art without the inked copy's outline, and with the dark line drawn
   * round its own edge taken off too, because the stage inks a model's edges from its shape (diorama.ts).
   */
  private bareCell(path: string): Cell | null {
    const key = 'bare:' + path;
    let cell = this.fixedCells.get(key);
    if (cell === undefined) {
      const img = assetImage(path);
      if (!img) return null;
      cell = this.fixedShelves.take(img.width + 2, img.height + 2);
      this.fixedCells.set(key, cell);
      if (cell) {
        const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = must(c.getContext('2d'), 'a 2D canvas'); g.drawImage(img, 0, 0);
        const data = g.getImageData(0, 0, c.width, c.height);
        stripOutline(data.data, c.width, c.height);
        g.putImageData(data, 0, 0);
        this.fixed.g.drawImage(c, cell.u + 1, cell.v + 1); this.fresh(cell);
      }
    }
    return cell;
  }

  /**
   * A prop with real depth, as a model (hdModels.ts): flat faces in space, each wearing a piece of the prop's own
   * sprite. (ox, oy) is where it meets the ground, the middle of its base. Its windows lit at night are `windows`.
   * Gives which model it is for the ink (1 to 255), 0 if it was not drawn.
   */
  model(path: string, ox: number, oy: number, m: Model, o: ModelOpts = {}): number {
    const cell = this.bareCell(o.tex?.path ?? path);
    if (!cell) return 0;
    const id = this.models++ % 255 + 1; // which model this is, for the ink
    const st = this.stage, u0 = cell.u + 1 + (o.tex?.dx ?? 0), v0 = cell.v + 1 + (o.tex?.dy ?? 0), fade = o.fade ?? 0, lift = o.lift ?? 0;
    const casts = this.shadowK > 0 && fade < 0.4, turn = o.turn;
    for (const f of m.faces) {
      const p = turn ? eachCorner(f.p, turn) : f.p;
      let u = u0, w = v0;
      if (f.tex) { // a face that wears another sprite than the model's own
        const c2 = this.bareCell(f.tex);
        if (!c2) continue;
        u = c2.u + 1; w = c2.v + 1;
      }
      st.face(p, f.uv, ox, oy, lift, u, w, f.shade >= 1 ? 0 : f.shade - 1, o.still ? undefined : f.sway, fade, id, casts && !f.flat);
    }
    return id;
  }

  /** A model's windows, lit from inside (`lit`, 0 to 1) at night, drawn each frame over its faces. `id` is the model's (from `model`), so the ink sees one model. */
  windows(path: string, ox: number, oy: number, m: Model, lit: number, id: number): void {
    if (lit <= 0.02 || !m.windows.length || !id) return;
    const cell = this.bareCell(path);
    if (!cell) return;
    const st = this.stage, u0 = cell.u + 1, v0 = cell.v + 1;
    for (const f of m.windows) {
      st.panel(0, eachCorner(f.p, q => [ox + q[0], oy - q[1] + 0.8, q[2] + 0.2] as const), eachCorner(f.uv, t => [u0 + t[0], v0 + t[1]] as const), { glow: 1 + lit, id, foot: [ox, oy] });
      const a = f.p[0], b = f.p[3];
      st.glow(ox + (a[0] + b[0]) / 2, oy - a[1] + 3, (a[2] + b[2]) / 2, Math.abs(b[0] - a[0]) * 0.9, 0.5 * lit, 0.3 * lit, 0.1 * lit);
    }
  }

  /** Whatever `draw` paints (in map pixels) inside `box`, as a card that meets the ground at `footY`. */
  drawn(box: { x: number; y: number; w: number; h: number }, footY: number, draw: (g: Ctx) => void, o: CardOpts = {}): void {
    const c = this.capture(box, footY, draw);
    if (!c) return;
    const s = (typeof o.shadow === 'function' ? this.capture(box, footY, o.shadow) : null) ?? c;
    this.place(1, c.cell, box.x + c.x, box.y + c.y, footY, s.cell, o, box.x + s.x, box.y + s.y, box.x + box.w / 2);
  }

  /**
   * Paint `draw` (in map pixels, inside `box`) on the scratch canvas, then put only the part it really drew on (with
   * where that part sits in the box) on the live atlas, unless the atlas holds the very same drawing already: a character
   * fills a small corner of its box, and what is new on the atlas goes to the graphics card. The part always reaches down to `footY` (or the box's foot), because
   * a card stands on the ground from the foot of its picture. Null if nothing was drawn or the atlas is full.
   */
  private capture(box: { x: number; y: number; w: number; h: number }, footY: number, draw: (g: Ctx) => void): { cell: Cell; x: number; y: number } | null {
    if (box.w > this.scratch.cv.width || box.h > this.scratch.cv.height) this.scratch = sheet(Math.max(box.w, this.scratch.cv.width), Math.max(box.h, this.scratch.cv.height));
    const raw = this.scratch.g, g = this.watch(raw), b = this.capBox;
    b[0] = 1; b[1] = 0; b[2] = 0; b[3] = 0;
    const print = this.cardPrint;
    this.sheetN = -1; this.noteW = box.w; this.noteH = box.h; this.noteTop = 0; print.reset();
    raw.setTransform(1, 0, 0, 1, 0, 0);
    raw.clearRect(0, 0, box.w, box.h);
    // (its own clip is set on the canvas itself: only a clip the drawing makes spoils its print)
    raw.save();
    raw.beginPath(); raw.rect(0, 0, box.w, box.h); raw.clip();
    raw.translate(-box.x, -box.y);
    draw(g);
    raw.restore();
    raw.globalAlpha = 1;
    if (b[0] >= b[2] || b[1] >= b[3]) return null;
    b[3] = Math.max(b[3], Math.min(box.h, Math.ceil(footY - box.y)));
    const w = b[2] - b[0], h = b[3] - b[1];
    print.num(box.w); print.num(box.h); print.num(h);
    const key = print.key, had = this.cards.get(key);
    if (had) return { cell: had, x: b[0], y: b[1] };
    const cell = this.liveShelves.take(w, h);
    if (!cell) return null;
    this.live.g.drawImage(this.scratch.cv, b[0], b[1], w, h, cell.u, cell.v, w, h);
    this.liveNew.add(cell.u - 1, cell.v - 1, cell.u + w + 1, cell.v + h + 1);
    if (key >= 0) this.cards.set(key, cell);
    return { cell, x: b[0], y: b[1] };
  }

  /** A card from cell `c` with its top left at (x, y); its shadow from cell `shade` at (sx, sy); its blob centred on `mid`. */
  private place(atlas: 0 | 1, c: Cell, x: number, y: number, footY: number, shade: Cell, o: CardOpts, sx = x, sy = y, mid = x + c.w / 2): void {
    const st = this.stage;
    st.card(atlas, c.u, c.v, c.w, c.h, x, y, footY, { sway: o.sway, glow: o.glow, lift: o.lift, mid });
    if (o.shadow && this.shadowK > 0) st.shade(atlas, shade.u, shade.v, shade.w, shade.h, sx, sy, footY, { sway: o.sway, lift: o.lift });
    if (o.blob) { st.blob(mid, footY, o.blob); st.feet(mid, footY, o.blob * 1.4 + 8); }
  }

  /** The dark under a standing prop's footprint, so it sits on the ground and joins the shadow it throws. */
  contact(x0: number, y0: number, x1: number, y1: number): void { if (this.shadowK > 0) this.stage.contact(x0, y0, x1, y1); }
  /** The same under something small and round. */
  blob(x: number, y: number, halfW: number): void { if (this.shadowK > 0) this.stage.blob(x, y, halfW); }

  /**
   * A light at a point of the map, `h` pixels up. Colour 0 to 1 and more. With `shadow` it may throw shadows (the
   * nearest such light does): the foot of what holds it and how far round that to leave out of them (see DioramaLight).
   */
  light(x: number, y: number, h: number, radius: number, r: number, g: number, b: number, shadow?: { x: number; y: number; r: number }): void {
    this.stage.light({ x, y, h, radius, r, g, b, shadow });
  }
  /** A soft ball of light in the air. */
  halo(x: number, y: number, h: number, size: number, r: number, g: number, b: number): void { this.stage.glow(x, y, h, size, r, g, b); }
  /** The stage's toon particles (the spell effects, spellFx.ts), to be filled this frame. */
  get toon(): ToonFx { return this.stage.toon; }

  /** Where a point of the flat world lands on the screen, in game pixels: for text written over the world. `by` is where on the map's y the thing it belongs to stands, for a point over its head. */
  at = (x: number, y: number, by = y): { x: number; y: number } => { const p = this.stage.project(x, y + FRONT_LIFT, FRONT_LIFT, by); return { x: p.x * this.zoom, y: p.y * this.zoom }; };

  /** Where a point `h` pixels above a spot of the map lands on the screen, in game pixels. */
  spot = (x: number, y: number, h: number): { x: number; y: number } => { const p = this.stage.project(x, y, h); return { x: p.x * this.zoom, y: p.y * this.zoom }; };
  /** How much bigger than the flat game this frame is drawn (more than 1 inside a room). */
  get scale(): number { return this.zoom; }

  /** The look of the open air at an hour: a warm low sun over cool shade, haze, drifting clouds, and what the weather makes of it: the grey of the rain, the flat pale light of fog, and the flash of a bolt. */
  private outdoors(minutes: number, night: number): DioramaLook {
    const sky = skyColour(minutes), day = 1 - night, dusk = Math.max(0, 1 - Math.abs(night - 0.35) / 0.35), { rain, fog, wind, flash } = this.air;
    // morning is the hour or two after dawn: mist lies on the ground then, and again after dark
    const morning = Math.max(0, 1 - Math.max(0, minutes - 6 * 60) / 150);
    const a = rgb(sky, 1.03), k = (0.99 - night * 0.24 - rain * 0.14) * (1 - fog * 0.1 + flash * 0.45);
    const s: [number, number, number] = [a[0] * k * 1.05 * (1 - rain * 0.2), a[1] * k * (1 + night * 0.12) * (1 - rain * 0.12), a[2] * k * 0.92 * (1 + rain * 0.02)];
    // fog takes the warmth out of the light
    const mean = (s[0] + s[1] + s[2]) / 3;
    s[0] += (mean * 0.92 - s[0]) * fog * 0.6; s[1] += (mean * 0.98 - s[1]) * fog * 0.6; s[2] += (mean * 1.1 - s[2]) * fog * 0.6;
    return {
      ambient: s,
      fog: [sky[0] / 255 * 0.66, sky[1] / 255 * 0.8, sky[2] / 255 * 0.84],
      shadowTint: [0.42 + night * 0.12, 0.5 + night * 0.05, 0.82], shadowAlpha: Math.min(1, this.shadowK * 1.12) * (1 - rain * 0.6) * (1 - fog * 0.6),
      lean: this.lean, reach: this.reach,
      shaft: night > 0.6 ? [0.45, 0.55, 1, 0.05 * (1 - rain) * (1 - fog)] : [1, 0.86 - dusk * 0.2, 0.6 - dusk * 0.25, (0.1 * day + 0.08 * dusk) * (1 - rain) * (1 - fog)],
      // softer after dark: the lamps' pools are the brightest things then, and a strong bloom washes them out to white
      bloom: 0.55 - night * 0.25,
      dofRange: 120 - 50 * fog, dofFall: 300 - 140 * fog,
      vignette: 0.28 + night * 0.12,
      void: false,
      cloud: day * (0.32 - rain * 0.16) * (1 - fog),
      mist: [s[0] * 0.78 + 0.05 + dusk * 0.1, s[1] * 0.84 + 0.05, s[2] * 0.92 + 0.08, 0.12 + morning * 0.3 + dusk * 0.12 + night * 0.16 + rain * 0.22 + fog * 0.5],
      sky: [s[0] * 0.5 + dusk * 0.42, s[1] * 0.78 + dusk * 0.08, s[2] * 1.06 + 0.03],
      rain, wind, grade: [0.1, 0.06, 0.18],
    };
  }

  /** Send the parts of an atlas that were drawn on since it was last sent. */
  private sendNew(name: string, cv: HTMLCanvasElement, parts: Patches): void {
    const a = parts.at;
    for (let i = 0; i < a.length; i += 4) {
      const x0 = a[i] ?? 0, y0 = a[i + 1] ?? 0;
      this.stage.picture(name, cv, cv.width, cv.height, (a[i + 3] ?? 0) - y0, y0, (a[i + 2] ?? 0) - x0, x0);
    }
    parts.clear();
  }

  /** Finish the frame: the air's dust or fireflies, the look for the hour, and the stage draws. */
  end(minutes: number, cam: { x: number; y: number }): void {
    if (!this.tufted) { const t = assetImage('stage/tufts.png'); if (t) this.stage.picture('tufts', t, t.width, t.height); const b = assetImage('stage/bank.png'); if (b) this.stage.picture('bank', b, b.width, b.height); this.tufted = true; }
    const st = this.stage, night = this.indoors ? 0 : nightOf(minutes), day = this.indoors ? 0.5 : 1 - night, t = this.time;
    const mx = cam.x + view.w / this.zoom / 2, my = cam.y + H / this.zoom / 2;
    // motes of dust by day, fireflies by night: each keeps its own place in the world and drifts round it
    const BW = 760, BH = 560;
    const air = this.indoors ? STILL_AIR : this.air, grey = Math.max(air.rain, air.fog * 0.8);
    for (let i = 0; i < 46 * (1 - Math.min(1, grey * 2)); i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453, b = Math.sin(i * 78.233) * 12543.123, hx = a - Math.floor(a), hy = b - Math.floor(b);
      const wx = hx * BW + Math.sin(t * 0.21 + i) * 26 + t * 3, wy = hy * BH + Math.cos(t * 0.17 + i * 1.7) * 18;
      const x = mx - BW / 2 + ((wx - mx) % BW + BW) % BW, y = my - BH * 0.62 + ((wy - my) % BH + BH) % BH;
      const hgt = 14 + (i * 37 % 60) + Math.sin(t * 0.5 + i * 2.1) * 6;
      if (i % 3 === 0 && night > 0.3) {
        const k = night * (0.55 + 0.45 * Math.sin(t * 2.2 + i * 1.3));
        st.glow(x, y, hgt * 0.6, 5, 1.5 * k, 1.7 * k, 0.5 * k);
        st.glow(x, y, hgt * 0.6, 1.4, 2.4 * k, 2.6 * k, 1.2 * k);
      } else if (day > 0.2) {
        const k = day * (0.5 + 0.5 * Math.sin(t * 0.9 + i));
        st.glow(x, y, hgt, 1.6, 0.9 * k, 0.85 * k, 0.6 * k);
      }
    }
    // the fixed atlas goes to the graphics card whole once, and after that, as the live one does, only the parts that are new on it
    if (!this.fixedSent) { st.picture('atlas0', this.fixed.cv, 2048, 2048); this.fixedSent = true; this.fixedNew.clear(); }
    this.sendNew('atlas0', this.fixed.cv, this.fixedNew);
    this.sendNew('atlas1', this.live.cv, this.liveNew);
    // each of the three sheets is sent only if something was drawn on it, or to wipe what it showed last frame
    const rw = this.rect.w, rh = this.rect.h;
    if (this.overSent !== this.over.cv) {
      st.picture('over', this.over.cv, rw, rh * 3); this.overSent = this.over.cv; this.held = [...this.touched];
      for (const n of SHEETS) this.sent[n].copy(this.drawnOn[n]);
    } else for (const n of SHEETS) if (this.touched[n] || this.held[n]) {
      // drawn just as last frame, over the same part of the map: the graphics card already holds it
      const was = this.sent[n], print = this.prints[n], printWas = this.printsWas[n];
      if (this.rect.x === this.rectWas.x && this.rect.y === this.rectWas.y && print.same(printWas)) { this.held[n] = this.touched[n]; continue; }
      // what was drawn now, and what was drawn last frame and must be wiped: each part sent alone, joined where they meet
      const now = this.drawnOn[n], out = this.sending, a = out.at;
      out.copy(now);
      for (let i = 0; i < was.at.length; i += 4) out.add(was.at[i] ?? 0, was.at[i + 1] ?? 0, was.at[i + 2] ?? 0, was.at[i + 3] ?? 0);
      for (let i = 0; i < a.length; i += 4) {
        const x0 = a[i] ?? 0, y0 = a[i + 1] ?? 0, x1 = a[i + 2] ?? 0, y1 = a[i + 3] ?? 0;
        if (x1 > x0 && y1 > y0) st.picture('over', this.over.cv, rw, rh * 3, y1 - y0, n * rh + y0, x1 - x0, x0);
      }
      this.held[n] = this.touched[n];
      was.copy(now);
    }
    for (const n of SHEETS) this.printsWas[n].copy(this.prints[n]);
    this.rectWas.x = this.rect.x; this.rectWas.y = this.rect.y;
    // a room: warm lamplight that dims a little after dark, nothing beyond its walls, no shafts
    const dark = nightOf(minutes);
    const look: DioramaLook = this.indoors ? {
      ambient: [0.7 - dark * 0.22, 0.64 - dark * 0.24, 0.62 - dark * 0.18], fog: [0.03, 0.02, 0.05],
      shadowTint: [0.5, 0.48, 0.74], shadowAlpha: this.shadowK, lean: this.lean, reach: this.reach,
      shaft: [1, 0.85, 0.6, 0], bloom: 0.6, dofRange: 150, dofFall: 320, vignette: 0.55, void: true,
      cloud: 0, mist: [0, 0, 0, 0], sky: [0, 0, 0], rain: 0, wind: 0, grade: [0.06, 0.05, 0.1],
    } : this.outdoors(minutes, night);
    st.end(look, this.rect, t, FRONT_LIFT, this.focus);
    hd.drew = true;
  }
}

/** Trees standing off the edge of the map, so the stage does not end in bare ground: wherever the edge is grass or forest floor. */
function makeBackdrop(area: Area): HdView['backdrop'] {
  const out: HdView['backdrop'] = [];
  const green = (tx: number, ty: number): boolean => {
    const cx = Math.max(0, Math.min(area.cols, tx)), cy = Math.max(0, Math.min(area.rows, ty));
    const t = cornerAt(area, cx, cy);
    return t === 'grass' || t === 'forest';
  };
  const rnd = (x: number, y: number, n: number): number => { const s = Math.sin(x * 127.1 + y * 311.7 + n * 74.7) * 43758.5453; return s - Math.floor(s); };
  for (let ty = -9; ty <= area.rows + 3; ty++) for (let tx = -10; tx <= area.cols + 10; tx++) {
    const outBy = Math.max(-tx, tx - area.cols, -ty, ty - area.rows);
    if (outBy < 1 || !green(tx, ty) || !green(tx + 1, ty) || !green(tx, ty + 1)) continue;
    if (rnd(tx, ty, 0) > (outBy === 1 ? 0.45 : 0.7)) continue;
    const pine = rnd(tx, ty, 1) < (ty < 0 ? 0.6 : 0.3);
    out.push({ path: pine ? 'props/pine.png' : 'props/tree.png', x: Math.round((tx + rnd(tx, ty, 2)) * TILE), y: Math.round((ty + rnd(tx, ty, 3)) * TILE), footX: 32, footY: pine ? 90 : 74 });
  }
  return out.sort((a, b) => a.y - b.y);
}
