// What the HD stage is sent of the scene's drawing (src/scenes/hdEffects.ts, hdAtlas.ts, hdWatch.ts): only the parts that
// changed go to the graphics card, and yet it always holds the three effect sheets and every drawn card just as they were
// drawn. Played on canvases that are plain lists of pixels, with a stage that keeps what it is sent.
import assert from 'node:assert/strict';
import type { Ctx } from '../src/engine/gfx';
import { rand, type Rng } from '../src/game/rng';
import { must } from '../src/must';
import { CardAtlas, Shelves } from '../src/scenes/hdAtlas';
import { EffectSheets, type SheetStage } from '../src/scenes/hdEffects';
import { repainted } from '../src/scenes/hdSheets';
import { tries } from './helpers/depth';

/** A canvas for Node. A colour is a number written as the fill style; 0 is nothing drawn. Its context knows moves, clips to a rectangle, and what the test draws with. */
class Canvas {
  width = 0; height = 0;
  private px = new Int32Array(0);
  get pixels(): Int32Array { return this.px.length === this.width * this.height ? this.px : (this.px = new Int32Array(this.width * this.height)); }
  private readonly state: Record<string, unknown> = { e: 0, f: 0, clip: null, fillStyle: '0', globalAlpha: 1, globalCompositeOperation: 'source-over', filter: 'none', shadowBlur: 0, shadowColor: '0', imageSmoothingEnabled: true };
  readonly ctx = context(this, this.state);
  getContext(): Ctx { return this.ctx; }
  /** Set each pixel of a rectangle that is not clipped away, from the colour `of` gives for its place in the rectangle. */
  paint(x: number, y: number, w: number, h: number, of: (x: number, y: number) => number): void {
    const s = this.state, clip = isBox(s.clip) ? s.clip : [0, 0, this.width, this.height], px = this.pixels, X = x + Number(s.e), Y = y + Number(s.f);
    const [cx = 0, cy = 0, cw = 0, ch = 0] = clip;
    for (let j = Math.max(0, cy, Y); j < Math.min(this.height, cy + ch, Y + h); j++) for (let i = Math.max(0, cx, X); i < Math.min(this.width, cx + cw, X + w); i++) px[j * this.width + i] = of(i - X, j - Y);
  }
}
const isBox = (v: unknown): v is number[] => Array.isArray(v);
const isCtx = (v: object): v is Ctx => 'fillRect' in v && 'save' in v;
function context(cv: Canvas, state: Record<string, unknown>): Ctx {
  const saved: string[] = []; let path: number[] = [];
  const calls: Record<string, (...a: unknown[]) => unknown> = {
    save: () => { saved.push(JSON.stringify(state)); },
    restore: () => { Object.assign(state, JSON.parse(saved.pop() ?? '{}')); },
    setTransform: (...a) => { state.e = a[4]; state.f = a[5]; },
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: state.e, f: state.f }),
    translate: (x, y) => { state.e = Number(state.e) + Number(x); state.f = Number(state.f) + Number(y); },
    beginPath: () => { path = []; },
    rect: (...a) => { path = [Number(a[0]) + Number(state.e), Number(a[1]) + Number(state.f), Number(a[2]), Number(a[3])]; },
    clip: () => { state.clip = path; },
    clearRect: (x, y, w, h) => { cv.paint(Number(x), Number(y), Number(w), Number(h), () => 0); },
    fillRect: (x, y, w, h) => { cv.paint(Number(x), Number(y), Number(w), Number(h), () => Number(state.fillStyle)); },
    drawImage: (from, ...a) => {
      assert.ok(from instanceof Canvas);
      const n = a.map(Number), [sx = 0, sy = 0, , , x = 0, y = 0, w = 0, h = 0] = n.length === 8 ? n : [0, 0, 0, 0, n[0] ?? 0, n[1] ?? 0, from.width, from.height];
      cv.paint(x, y, w, h, (i, j) => from.pixels[(j + sy) * from.width + i + sx] ?? 0);
    },
  };
  const c = new Proxy(state, { get: (t, k) => (typeof k === 'string' ? calls[k] ?? t[k] : undefined), has: (t, k) => k in t || k in calls });
  if (!isCtx(c)) throw new Error('not a context');
  return c;
}
Object.assign(globalThis, { document: { createElement: () => new Canvas() } });

/** A stage that keeps the pictures it is sent, as the graphics card does (all of a picture it has none of yet, whatever part it is told of), and counts the pixels. */
class Card implements SheetStage {
  highest = 0; sent = 0;
  readonly held = new Map<string, { w: number; h: number; px: Int32Array }>();
  constructor(readonly cam: { x: number; y: number }) {}
  ground(x: number, y: number): { x: number; y: number } { return { x: this.cam.x + x, y: this.cam.y + y }; }
  picture(name: string, src: unknown, w: number, h: number, rows = h, from = 0, cols = w, left = 0): void {
    assert.ok(src instanceof Canvas);
    let t = this.held.get(name);
    if (t?.w !== w || t.h !== h) { this.held.set(name, t = { w, h, px: new Int32Array(w * h) }); rows = h; cols = w; from = left = 0; }
    this.sent += rows * cols;
    for (let y = from; y < from + rows; y++) for (let x = left; x < left + cols; x++) t.px[y * w + x] = src.pixels[y * w + x] ?? 0;
  }
}

/** A drawing: rectangles of a colour in map pixels, or where `pic` is set that picture. */
interface Mark { x: number; y: number; w: number; h: number; colour: number; pic?: Canvas }
const drawAll = (g: Ctx, marks: readonly Mark[]): void => { for (const m of marks) if (m.pic) Reflect.apply(g.drawImage, g, [m.pic, m.x, m.y]); else { g.fillStyle = String(m.colour); g.fillRect(m.x, m.y, m.w, m.h); } };
/** The colour a drawing leaves at a point of the map. */
function colourAt(marks: readonly Mark[], x: number, y: number): number {
  let c = 0;
  for (const m of marks) if (x >= m.x && y >= m.y && x < m.x + m.w && y < m.y + m.h) c = m.pic ? m.pic.pixels[(y - m.y) * m.w + x - m.x] ?? 0 : m.colour;
  return c;
}
const between = (r: Rng, a: number, b: number): number => a + Math.floor(rand(r) * (b - a));
/** A picture that says when it is painted on, and one that does not. */
function stamp(w: number, h: number, colour: number, says: boolean): Canvas {
  const c = Object.assign(new Canvas(), { width: w, height: h });
  c.pixels.fill(colour);
  if (says) repainted(c);
  return c;
}

// shelves hand out cells that never meet, a pixel apart at least, and stop when they are full
for (let seed = 1; seed <= tries(30); seed++) {
  const r: Rng = { s: seed }, shelves = new Shelves(128, 96), cells = [];
  for (let c = shelves.take(9, 9); c; c = shelves.take(between(r, 1, 40), between(r, 1, 30))) {
    assert.ok(c.u >= 1 && c.v >= 1 && c.u + c.w < 128 && c.v + c.h < 96 && c.v + c.h < shelves.used);
    for (const o of cells) assert.ok(c.u > o.u + o.w || o.u > c.u + c.w || c.v > o.v + o.h || o.v > c.v + c.h, 'two cells meet');
    cells.push(c);
  }
  assert.ok(cells.length > 3);
  shelves.reset(); assert.equal(shelves.used, 0);
}

// the effect sheets: whatever is drawn, frame after frame, while the camera moves, the graphics card holds just that
let idle = 0;
for (let seed = 1; seed <= tries(15); seed++) {
  const r: Rng = { s: seed }, cam = { x: 300, y: 200 }, card = new Card(cam), sheets = new EffectSheets();
  const kept = stamp(12, 9, 77, true), loose = stamp(7, 15, 78, false);
  let marks: Mark[][] = [[], [], []], shot = false, moved = false;
  for (let frame = 0; frame < 40; frame++) {
    const was = { ...sheets.rect }, again = rand(r) < 0.4;
    if (rand(r) < 0.5) { cam.x += between(r, -20, 21); cam.y += between(r, -20, 21); }
    if (rand(r) < 0.05) shot = !shot;
    const lost = rand(r) < 0.04;
    if (lost) { card.held.get('over')?.px.fill(-1); sheets.lost(); }
    if (rand(r) < 0.04) { card.highest = between(r, 0, 60); sheets.refit(); }
    sheets.begin(card, cam, 60, 40, 1, shot);
    const { rect } = sheets;
    assert.ok(rect.x <= cam.x && rect.y <= cam.y && rect.x + rect.w >= cam.x + 60 && rect.y + rect.h >= cam.y + 40, 'the sheets cover the view');
    moved = rect.x !== was.x || rect.y !== was.y || rect.w !== was.w || rect.h !== was.h;
    if (!again) marks = marks.map(() => Array.from({ length: rand(r) < 0.3 ? 0 : between(r, 1, 6) }, () => {
      const pic = [kept, loose, undefined, undefined][between(r, 0, 4)], x = cam.x + between(r, -120, 160), y = cam.y + between(r, -120, 140);
      return { x, y, w: pic?.width ?? between(r, 1, 50), h: pic?.height ?? between(r, 1, 30), colour: between(r, 1, 9), pic };
    }));
    // now and then the picture that says so is painted over
    if (rand(r) < 0.1) { kept.pixels.fill(between(r, 80, 90)); repainted(kept); }
    const plain = marks.every(l => l.every(m => !m.pic));
    marks.forEach((l, n) => { if (l.length) sheets.draw(n === 0 ? 0 : n === 1 ? 1 : 2, g => { drawAll(g, l); }); });
    card.sent = 0;
    sheets.send(card);
    if (frame && again && plain && !moved && !lost) { assert.equal(card.sent, 0, 'the same drawing in the same place is not sent again'); idle++; }
    const over = must(card.held.get('over'), 'the sheets');
    assert.deepEqual([over.w, over.h], [rect.w, rect.h * 3]);
    assert.deepEqual([sheets.empty(0), sheets.empty(1), sheets.empty(2)], marks.map(l => !l.length), 'a sheet nothing was drawn on is empty');
    marks.forEach((l, n) => {
      for (let y = 0; y < rect.h; y++) for (let x = 0; x < rect.w; x++) {
        const got = over.px[(n * rect.h + y) * rect.w + x] ?? -1;
        if (got !== colourAt(l, rect.x + x, rect.y + y)) assert.fail(`game ${seed}, frame ${frame}: sheet ${n} holds ${got} at ${x},${y}`);
      }
    });
  }
}
assert.ok(idle > 5, 'some frames were like the one before');

// the drawn cards: each is on the atlas as it was drawn, from the top left of what was drawn down to its foot, and a card
// drawn as before is neither put there nor sent again
for (let seed = 1; seed <= tries(15); seed++) {
  const r: Rng = { s: seed }, card = new Card({ x: 0, y: 0 }), atlas = new CardAtlas();
  const loose = stamp(9, 9, 55, false);
  const looks: Mark[][] = Array.from({ length: 60 }, () => Array.from({ length: between(r, 0, 5) }, () => ({ x: between(r, 95, 160), y: between(r, 195, 260), w: between(r, 1, 40), h: between(r, 1, 40), colour: between(r, 1, 9) })));
  // two with a picture that may change without saying so: these are drawn afresh every time
  const unsure = looks.slice(0, 2);
  unsure.forEach((l, i) => { l.push({ x: 110 + i * 9, y: 210, w: 9, h: 9, colour: 0, pic: loose }); });
  const box = { x: 100, y: 200, w: 64, h: 70 }, known = new Set<Mark[]>();
  for (let frame = 0; frame < 25; frame++) {
    if (rand(r) < 0.05) { atlas.empty(); known.clear(); }
    atlas.begin();
    const shown: Array<{ look: Mark[]; got: NonNullable<ReturnType<CardAtlas['capture']>> }> = [], foot = 250;
    for (let i = 0; i < 6; i++) {
      const look = must(looks[between(r, 0, frame < 12 ? 12 : 60)], 'a look'), got = atlas.capture(box, foot, g => { drawAll(g, look); });
      const drawn = look.some(m => m.x < 164 && m.x + m.w > 100 && m.y < 270 && m.y + m.h > 200);
      assert.equal(!!got, drawn, 'a card for whatever was drawn');
      if (got) shown.push({ look, got });
    }
    card.sent = 0;
    atlas.send(card, 'cards');
    if (shown.every(s => known.has(s.look) && !unsure.includes(s.look))) assert.equal(card.sent, 0, 'cards it holds are not sent again');
    for (const { look, got: { cell, x, y } } of shown) {
      known.add(look);
      const held = must(card.held.get('cards'), 'the atlas');
      assert.ok(y + cell.h >= foot - box.y, 'it reaches down to its foot');
      for (let j = 0; j < box.h; j++) for (let i = 0; i < box.w; i++) {
        const want = colourAt(look, box.x + i, box.y + j), on = i >= x && j >= y && i < x + cell.w && j < y + cell.h;
        const got = on ? held.px[(cell.v + j - y) * held.w + cell.u + i - x] ?? -1 : 0;
        if (got !== want) assert.fail(`game ${seed}, frame ${frame}: a card holds ${got} for ${want} at ${i},${j}`);
      }
    }
  }
}
console.log('hdAtlas ok');
