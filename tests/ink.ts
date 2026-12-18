// The ink pass (src/engine/ink.ts): the outline is one pixel around the outside of a sprite and never changes
// the art, and every sheet the game inks keeps a clear pixel around each frame, so no outline is cut off or
// shows up in the frame beside it.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import fc from 'fast-check';
import { inkOutline, stripOutline, inkRgb, inkStyle, inks, type InkRule, type InkStyle } from '../src/engine/ink';
import { must } from '../src/must';
import inkFile from '../assets/ink.json';
import { isRecord } from '../src/guards';
import { num, parseObj } from './helpers/json';

const INK: [number, number, number] = [23, 18, 28];
const flat = (corners: boolean): InkStyle => ({ color: '#17121c', corners, tint: 0 });
/** A picture from rows of text: '#' is a drawn (red) pixel, anything else is clear. */
const picture = (rows: string[]): { px: Uint8ClampedArray; w: number; h: number } => {
  const w = must(rows[0], 'rows[0]').length, h = rows.length, px = new Uint8ClampedArray(w * h * 4);
  rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch === '#') px.set([200, 30, 30, 255], (y * w + x) * 4); }));
  return { px, w, h };
};
/** Back to text: '#' art, 'o' ink, '.' clear. */
const show = (px: Uint8ClampedArray, w: number, h: number): string[] => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => {
  const i = (y * w + x) * 4;
  return px[i + 3] === 0 ? '.' : px[i] === 200 ? '#' : 'o';
}).join(''));

// ---- one pixel gets a plus of ink, or a full ring with corners ----
{
  const a = picture(['.....', '.....', '..#..', '.....', '.....']);
  assert.equal(inkOutline(a.px, a.w, a.h, flat(false)), 4);
  assert.deepEqual(show(a.px, a.w, a.h), ['.....', '..o..', '.o#o.', '..o..', '.....']);
  const b = picture(['.....', '.....', '..#..', '.....', '.....']);
  assert.equal(inkOutline(b.px, b.w, b.h, flat(true)), 8);
  assert.deepEqual(show(b.px, b.w, b.h), ['.....', '.ooo.', '.o#o.', '.ooo.', '.....']);
}
// ---- holes inside a shape are inked too, an empty picture stays empty, art at the edge is simply cut off ----
{
  const a = picture(['.....', '.###.', '.#.#.', '.###.', '.....']);
  inkOutline(a.px, a.w, a.h, flat(false));
  assert.deepEqual(show(a.px, a.w, a.h), ['.ooo.', 'o###o', 'o#o#o', 'o###o', '.ooo.']);
  const e = picture(['...', '...']);
  assert.equal(inkOutline(e.px, e.w, e.h, flat(true)), 0);
  const edge = picture(['#.', '..']);
  inkOutline(edge.px, edge.w, edge.h, flat(true));
  assert.deepEqual(show(edge.px, edge.w, edge.h), ['#o', 'oo']);
}
// ---- a tinted line is a dark shade of the art beside it; art that is already dark line leaves the flat colour ----
{
  const a = picture(['...', '.#.', '...']);
  inkOutline(a.px, a.w, a.h, { color: '#17121c', corners: false, tint: 1 });
  const top = [...a.px.slice(4, 8)];
  assert.deepEqual(top, [84, 13, 13, 255], 'red art gives a dark red line');
  const half = picture(['...', '.#.', '...']);
  inkOutline(half.px, half.w, half.h, { color: '#17121c', corners: false, tint: 0.5 });
  assert.ok(must(half.px[4], 'half.px[4]') > INK[0] && must(half.px[4], 'half.px[4]') < 84, 'half tint is in between');
  const dark = picture(['...', '.#.', '...']);
  dark.px.set([5, 2, 1, 255], 16);
  inkOutline(dark.px, dark.w, dark.h, { color: '#17121c', corners: false, tint: 1 });
  assert.deepEqual([...dark.px.slice(4, 8)], [...INK, 255]);
}
// ---- a rule's style for a path: its own line, changed by the longest prefix that matches ----
{
  const r: InkRule = { color: '#000000', corners: false, tint: 0, folders: ['props/'], skip: [], styles: { 'props/': { tint: 1 }, 'props/tower.png': { corners: true } } };
  assert.deepEqual(inkStyle(r, 'characters/mage/walk.png'), { color: '#000000', corners: false, tint: 0 });
  assert.deepEqual(inkStyle(r, 'props/well.png'), { color: '#000000', corners: false, tint: 1 });
  assert.deepEqual(inkStyle(r, 'props/tower.png'), { color: '#000000', corners: true, tint: 0 });
}
assert.deepEqual(inkRgb('#17121c'), [23, 18, 28]);
assert.deepEqual(inkRgb('nonsense'), [0, 0, 0]);

// ---- properties, on random pictures ----
const pictures = fc.tuple(fc.integer({ min: 1, max: 12 }), fc.integer({ min: 1, max: 12 })).chain(([w, h]) =>
  fc.tuple(fc.constant(w), fc.constant(h), fc.array(fc.integer({ min: 0, max: 255 }), { minLength: w * h * 4, maxLength: w * h * 4 }), fc.array(fc.boolean(), { minLength: w * h, maxLength: w * h })));
fc.assert(fc.property(pictures, fc.boolean(), fc.double({ min: 0, max: 1, noNaN: true }), ([w, h, bytes, clear], corners, tint) => {
  const before = Uint8ClampedArray.from(bytes);
  clear.forEach((c, i) => { if (c) before[i * 4 + 3] = 0; });
  const after = Uint8ClampedArray.from(before);
  const n = inkOutline(after, w, h, { color: '#17121c', corners, tint });
  const drawn = (x: number, y: number): boolean => x >= 0 && y >= 0 && x < w && y < h && must(before[(y * w + x) * 4 + 3], 'before[(y * w + x) * 4 + 3]') > 0;
  let inked = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (drawn(x, y)) { for (let k = 0; k < 4; k++) assert.equal(after[i + k], before[i + k], 'the art is never changed'); continue; }
    const touches = drawn(x - 1, y) || drawn(x + 1, y) || drawn(x, y - 1) || drawn(x, y + 1)
      || (corners && (drawn(x - 1, y - 1) || drawn(x + 1, y - 1) || drawn(x - 1, y + 1) || drawn(x + 1, y + 1)));
    // exactly the clear pixels that touch the art become solid ink; the rest stay clear
    if (!touches) { assert.equal(after[i + 3], 0); continue; }
    assert.equal(after[i + 3], 255);
    inked++;
    if (tint === 0) assert.deepEqual([...after.slice(i, i + 3)], INK);
    // a tinted line is never brighter than the brightest art, darkened, or than the flat colour
    else for (let k = 0; k < 3; k++) assert.ok(must(after[i + k], 'after[i + k]') <= Math.max(must(INK[k], 'INK[k]'), 108), 'the line stays dark');
  }
  assert.equal(n, inked);
  // and the outline is one pixel: inking with corners never inks less than without
  if (!corners) { const more = Uint8ClampedArray.from(before); assert.ok(inkOutline(more, w, h, flat(true)) >= n); }
}), { numRuns: 300 });

// ---- the real files: assets/ink.json names real folders, and every inked sheet has room for its outlines ----
const ASSETS = new URL('../assets/', import.meta.url).pathname;
const rule: InkRule = inkFile;
assert.match(rule.color, /^#[0-9a-f]{6}$/i);
assert.ok(rule.tint >= 0 && rule.tint <= 1);
for (const [prefix, st] of Object.entries(rule.styles ?? {})) {
  assert.ok(rule.folders.some(f => prefix.startsWith(f)), `ink.json style ${prefix} is in an inked folder`);
  assert.ok(st.tint === undefined || (st.tint >= 0 && st.tint <= 1));
}
for (const f of rule.folders) assert.ok(readdirSync(join(ASSETS, f)).length > 0, `ink.json folder ${f}`);
for (const s of rule.skip) { readFileSync(join(ASSETS, s)); assert.ok(rule.folders.some(f => s.startsWith(f)), `${s} is skipped but not in an inked folder`); }
assert.ok(inks(rule, 'characters/mage/walk.png') && inks(rule, 'props/tree.png'));
assert.ok(!inks(rule, 'props/tower-room.png') && !inks(rule, 'fx/warn-ring-large.png') && !inks(rule, 'tiles/dirt.png') && !inks(rule, 'ui/kit/panel.png'));

/** The alpha of every pixel of an 8-bit RGBA PNG (what PixelLab and our scripts write). */
function pngAlpha(path: string): { w: number; h: number; alpha: Uint8Array } {
  const b = readFileSync(join(ASSETS, path));
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  assert.deepEqual([b[24], b[25], b[28]], [8, 6, 0], `${path} should be an 8-bit RGBA PNG, not interlaced`);
  const idat: Buffer[] = [];
  for (let at = 8; at < b.length;) {
    const len = b.readUInt32BE(at), type = b.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') idat.push(b.subarray(at + 8, at + 8 + len));
    at += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * 4, out = new Uint8Array(h * stride), alpha = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)] ?? 0, line = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const left = i >= 4 ? out[y * stride + i - 4] ?? 0 : 0, up = y ? out[(y - 1) * stride + i] ?? 0 : 0, corner = y && i >= 4 ? out[(y - 1) * stride + i - 4] ?? 0 : 0;
      const p = left + up - corner, pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - corner);
      const guess = [0, left, up, (left + up) >> 1, pa <= pb && pa <= pc ? left : pb <= pc ? up : corner][filter] ?? 0;
      out[y * stride + i] = ((raw[line + i] ?? 0) + guess) & 255;
    }
    for (let x = 0; x < w; x++) alpha[y * w + x] = out[y * stride + x * 4 + 3] ?? 0;
  }
  return { w, h, alpha };
}

/** Every sheet a character file names, with the size of its frames. */
function sheets(): Array<{ path: string; cell: number }> {
  const out: Array<{ path: string; cell: number }> = [];
  const read = (json: string, folders: string[]): void => {
    const data = parseObj(readFileSync(join(ASSETS, json), 'utf8'));
    for (const clip of Object.values(data)) {
      if (!isRecord(clip)) continue;
      const cell = typeof clip.cell === 'number' ? clip.cell : num(data, 'cell');
      if (typeof clip.sheet === 'string' && clip.sheet) out.push({ path: clip.sheet, cell });
      else if (typeof clip.file === 'string' && clip.file) for (const f of folders) out.push({ path: `${f}/${clip.file}`, cell });
    }
  };
  read('characters/mage/mage.json', []);
  const villagers = readdirSync(join(ASSETS, 'villagers'), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => `villagers/${e.name}`);
  read('villagers/villagers.json', villagers);
  for (const e of readdirSync(join(ASSETS, 'monsters'), { withFileTypes: true })) if (e.isDirectory()) read(`monsters/${e.name}/${e.name}.json`, []);
  return out;
}
const all = sheets();
assert.ok(all.length >= 30, 'found the character sheets');
for (const { path, cell } of all) {
  if (!inks(rule, path)) continue;
  const { w, h, alpha } = pngAlpha(path);
  assert.ok(w % cell === 0 && h % cell === 0, `${path} is whole ${cell}px frames`);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const onBorder = x % cell === 0 || x % cell === cell - 1 || y % cell === 0 || y % cell === cell - 1;
    if (onBorder && alpha[y * w + x]) assert.fail(`${path}: the frame at (${Math.floor(x / cell)}, ${Math.floor(y / cell)}) touches its edge at (${x}, ${y}), so its ink outline would be cut off or leak into the next frame`);
  }
}

// stripOutline: the dark rim of a picture goes, its light inside and a dark line inside it stay
{
  const w = 7, h = 7, px = new Uint8ClampedArray(w * h * 4);
  const set = (x: number, y: number, v: number): void => { px.set([v, v, v, 255], (y * w + x) * 4); };
  for (let y = 1; y < 6; y++) for (let x = 1; x < 6; x++) set(x, y, x === 1 || x === 5 || y === 1 || y === 5 ? 20 : 200);
  set(3, 3, 20); // a dark dot in the middle
  assert.equal(stripOutline(px, w, h, 2), 16, 'the sixteen rim pixels are cleared');
  assert.equal(px[(1 * w + 1) * 4 + 3], 0);
  assert.equal(px[(2 * w + 2) * 4 + 3], 255, 'light pixels stay though they are now at the edge');
  assert.equal(px[(3 * w + 3) * 4 + 3], 255, 'a dark pixel inside stays');
}

console.log('ink ok');
