// The two atlases the HD stage's cards and models wear (hdView.ts): one keeps every sprite file from the first time it is
// asked for, the other holds what the scene draws by hand each frame, a character with what it carries. Each is one canvas
// here and one picture on the graphics card, and only the parts that are new on it are sent.
import { assetImage, drawable } from '../engine/assets';
import type { Diorama } from '../engine/diorama';
import type { Ctx } from '../engine/gfx';
import { stripOutline } from '../engine/ink';
import { must } from '../must';
import { Patches, Print } from './hdSheets';
import { Watched, type Paper } from './hdWatch';

/** A place on an atlas, in its pixels. */
export interface Cell { u: number; v: number; w: number; h: number }
/** What a canvas is sent to: the stage, by the name it knows the picture by. */
export type Pictures = Pick<Diorama, 'picture'>;

/** An empty canvas. */
export function sheet(w: number, h: number): { cv: HTMLCanvasElement; g: Ctx } {
  const cv = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = must(cv.getContext('2d'), 'a 2D canvas');
  g.imageSmoothingEnabled = false;
  return { cv, g };
}

/** Shelves: cells side by side along a row, a new row when one is full. */
export class Shelves {
  private x = 0; private y = 0; private rowH = 0;
  constructor(readonly w: number, readonly h: number) {}
  reset(): void { this.x = this.y = this.rowH = 0; }
  /** How many rows from the top have been handed out. */
  get used(): number { return Math.min(this.h, this.y + this.rowH); }
  /** Room for a picture with a pixel to spare on every side, or null when it does not fit any more. */
  take(w: number, h: number): Cell | null {
    const W = w + 2, Hh = h + 2;
    if (this.x + W > this.w) { this.x = 0; this.y += this.rowH; this.rowH = 0; }
    if (this.y + Hh > this.h || W > this.w) return null;
    const c = { u: this.x + 1, v: this.y + 1, w, h };
    this.x += W; this.rowH = Math.max(this.rowH, Hh);
    return c;
  }
}

/** Send the parts of an atlas that were drawn on since it was last sent. */
function sendNew(to: Pictures, name: string, cv: HTMLCanvasElement, parts: Patches): void {
  const a = parts.at;
  for (let i = 0; i < a.length; i += 4) {
    const x0 = a[i] ?? 0, y0 = a[i + 1] ?? 0;
    to.picture(name, cv, cv.width, cv.height, (a[i + 3] ?? 0) - y0, y0, (a[i + 2] ?? 0) - x0, x0);
  }
  parts.clear();
}

const SPRITES = 2048;
/** Every sprite file the stage has shown, once each: it is never taken off again. */
export class SpriteAtlas {
  private readonly pic = sheet(SPRITES, SPRITES); private readonly shelves = new Shelves(SPRITES, SPRITES);
  private readonly cells = new Map<string, Cell | null>();
  /** The parts that sprites were put on since it was last sent, and whether the graphics card has the rest. */
  private readonly fresh = new Patches(); private sent = false;

  /** The graphics card holds something else by now: send it whole. */
  lost(): void { this.sent = false; }

  /** A sprite as the scenes draw it, its inked copy with the room that takes round it. Null if there is no such picture, or no room. */
  cell(path: string): Cell | null {
    const had = this.cells.get(path);
    if (had !== undefined) return had;
    const d = drawable(path);
    return d ? this.put(path, d.width + d.pad * 2, d.height + d.pad * 2, d.img, 0) : null;
  }

  /**
   * A sprite as a model wears it: the plain art without the inked copy's outline, and with the dark line drawn
   * round its own edge taken off too, because the stage inks a model's edges from its shape (diorama.ts).
   */
  bare(path: string): Cell | null {
    const key = 'bare:' + path, had = this.cells.get(key);
    if (had !== undefined) return had;
    const img = assetImage(path);
    if (!img) return null;
    const { cv, g } = sheet(img.width, img.height);
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, cv.width, cv.height);
    stripOutline(data.data, cv.width, cv.height);
    g.putImageData(data, 0, 0);
    return this.put(key, img.width + 2, img.height + 2, cv, 1);
  }

  /** Put a picture on a cell of its own, `inset` pixels from the cell's edge. Only that part is sent, so a sprite seen for the first time does not send the whole atlas again. */
  private put(key: string, w: number, h: number, pic: CanvasImageSource, inset: number): Cell | null {
    const c = this.shelves.take(w, h);
    this.cells.set(key, c);
    if (!c) return null;
    this.pic.g.drawImage(pic, c.u + inset, c.v + inset);
    this.fresh.add(Math.max(0, c.u - 2), Math.max(0, c.v - 2), Math.min(SPRITES, c.u + c.w + 2), Math.min(SPRITES, c.v + c.h + 2));
    return c;
  }

  /** Send what is new on it: all of it the first time. */
  send(to: Pictures, name: string): void {
    if (!this.sent) { to.picture(name, this.pic.cv, SPRITES, SPRITES); this.sent = true; this.fresh.clear(); }
    sendNew(to, name, this.pic.cv, this.fresh);
  }
}

/** What a drawn card is painted on first: it keeps the one box round everything drawn. */
class Scratch implements Paper {
  w = 0; h = 0; readonly top = 0;
  readonly print = new Print();
  /** The box, empty when x0 > x1. */
  x0 = 1; y0 = 0; x1 = 0; y1 = 0;
  clear(w: number, h: number): void { this.w = w; this.h = h; this.x0 = 1; this.y0 = this.x1 = this.y1 = 0; this.print.reset(); }
  touch(): void { /* the box says it */ }
  mark(x0: number, y0: number, x1: number, y1: number): void {
    if (this.x0 > this.x1) { this.x0 = x0; this.y0 = y0; this.x1 = x1; this.y1 = y1; return; }
    this.x0 = Math.min(this.x0, x0); this.y0 = Math.min(this.y0, y0); this.x1 = Math.max(this.x1, x1); this.y1 = Math.max(this.y1, y1);
  }
}

const CARDS_W = 2048, CARDS_H = 1024;
/** How many of its rows may be in use before it is emptied at the start of a frame: what is left holds the cards of the busiest frame. */
const CARDS_FULL = 512;

/**
 * The cards the scene draws by hand, by the fingerprint of how each was drawn. One drawn just as one it holds (a character
 * between two frames of its walk, or back at the same frame) is neither put here nor sent again.
 */
export class CardAtlas {
  private readonly pic = sheet(CARDS_W, CARDS_H); private readonly shelves = new Shelves(CARDS_W, CARDS_H);
  private readonly cards = new Map<number, Cell>();
  /** The parts of it drawn on this frame. */
  private readonly fresh = new Patches();
  private canvas = sheet(256, 256); private watched = new Watched(this.canvas.g); private readonly paper = new Scratch();

  /** Start a frame. */
  begin(): void { if (this.shelves.used > CARDS_FULL) this.empty(); }
  /** Take every card off it: they are put there afresh as they are drawn. */
  empty(): void {
    this.pic.g.clearRect(0, 0, CARDS_W, this.shelves.used);
    this.shelves.reset(); this.cards.clear(); this.fresh.clear();
  }

  /**
   * Paint `draw` (in map pixels, inside `box`) on a canvas of its own, then put only the part it really drew on (with
   * where that part sits in the box) on the atlas, unless the atlas holds the very same drawing already: a character
   * fills a small corner of its box, and what is new on the atlas goes to the graphics card. The part always reaches
   * down to `footY` (or the box's foot), because a card stands on the ground from the foot of its picture. Null if
   * nothing was drawn or the atlas is full.
   */
  capture(box: { x: number; y: number; w: number; h: number }, footY: number, draw: (g: Ctx) => void): { cell: Cell; x: number; y: number } | null {
    const { cv } = this.canvas;
    if (box.w > cv.width || box.h > cv.height) { this.canvas = sheet(Math.max(box.w, cv.width), Math.max(box.h, cv.height)); this.watched = new Watched(this.canvas.g); }
    const g = this.canvas.g, p = this.paper, print = p.print;
    p.clear(box.w, box.h);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, box.w, box.h);
    this.watched.draw(p, box.x, box.y, draw);
    g.globalAlpha = 1;
    if (p.x0 >= p.x1 || p.y0 >= p.y1) return null;
    const x = p.x0, y = p.y0, w = p.x1 - x, h = Math.max(p.y1, Math.min(box.h, Math.ceil(footY - box.y))) - y;
    print.num(box.w); print.num(box.h); print.num(h);
    const key = print.key, had = this.cards.get(key);
    if (had) return { cell: had, x, y };
    const cell = this.shelves.take(w, h);
    if (!cell) return null;
    this.pic.g.drawImage(this.canvas.cv, x, y, w, h, cell.u, cell.v, w, h);
    this.fresh.add(cell.u - 1, cell.v - 1, cell.u + w + 1, cell.v + h + 1);
    if (key >= 0) this.cards.set(key, cell);
    return { cell, x, y };
  }

  /** Send what is new on it. */
  send(to: Pictures, name: string): void { sendNew(to, name, this.pic.cv, this.fresh); }
}
