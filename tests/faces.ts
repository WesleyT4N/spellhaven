// Steady faces: every frame of a character shows the same face as its standing frame, pixel for pixel, or it jitters as
// the frames play. art-src/faces.json says where each face is, and which clips are meant to change it. Every character
// and monster must be named there, so new art is checked the day it comes in ("Steady faces" in docs/ASSETS.md).
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { isList, isRecord, isStrings } from '../src/guards';
import { must } from '../src/must';
import { list, num, obj, parseObj, str, type Obj } from './helpers/json';
import { readPng, type Picture } from './helpers/png';

const ROOT = new URL('..', import.meta.url).pathname, ASSETS = join(ROOT, 'assets');
const about = parseObj(readFileSync(join(ROOT, 'art-src', 'faces.json'), 'utf8')), faces = obj(about, 'faces'), lively = obj(about, 'lively');
/** The directions that show a face. The other three are seen from behind. */
const FACING = ['south', 'south-east', 'east', 'south-west', 'west'];
/** How far a face may move from the standing frame's, in pixels. */
const REACH = 10;

/** One frame on its sheet, as its cell's top left. A clip in smaller cells is drawn in the middle of the full cell. */
interface Frame { sheet: Picture; x: number; y: number }
interface Clip { name: string; frames: number; at: (dir: string, frame: number) => Frame | undefined }

const read = new Map<string, Picture>();
const sheetOf = (path: string): Picture => { const old = read.get(path), pic = old ?? readPng(join(ASSETS, path)); read.set(path, pic); return pic; };

/** Every clip a layout file names, for one character. */
function clipsOf(name: string, layout: Obj): Clip[] {
  const cell = num(layout, 'cell'), rows = list(layout, 'rows'), out: Clip[] = [];
  for (const [clip, c] of Object.entries(layout)) {
    if (!isRecord(c) || !(typeof c.sheet === 'string' || typeof c.file === 'string')) continue;
    const sheet = sheetOf(typeof c.sheet === 'string' ? c.sheet : `${name}/${str(c, 'file')}`), size = typeof c.cell === 'number' ? c.cell : cell, pad = (cell - size) / 2;
    const columns = isStrings(c.columns) ? c.columns : undefined, frames = columns ? 1 : num(c, 'frames');
    // the smaller cell's clear edge is left off, so the frame's own corner is `pad` up and left of it
    out.push({ name: clip, frames, at: (dir, frame) => {
      // a sheet one row high has a column for each direction, or shows only the first
      const row = sheet.h > size || !columns ? rows.indexOf(dir) : 0, column = columns ? columns.indexOf(dir) : frame;
      return row < 0 || (row + 1) * size > sheet.h || column < 0 ? undefined : { sheet, x: column * size - pad, y: row * size - pad };
    } });
  }
  return out;
}

/** A pixel of a frame as one number; all clear pixels are the same. */
function pixel(f: Frame, x: number, y: number): number {
  const u = f.x + x, v = f.y + y;
  if (u < 0 || v < 0 || u >= f.sheet.w || v >= f.sheet.h) return -1;
  const i = (v * f.sheet.w + u) * 4, { px } = f.sheet;
  return px[i + 3] ? ((px[i] ?? 0) << 16) | ((px[i + 1] ?? 0) << 8) | (px[i + 2] ?? 0) : -1;
}

/** How many pixels of the standing frame's face `f` does not have, where it fits best. */
function offBy(still: Frame, f: Frame, at: ReadonlyArray<readonly [number, number]>): number {
  const face = at.map(([x, y]) => pixel(still, x, y));
  let best = Infinity;
  for (let dy = -REACH; dy <= REACH && best; dy++) for (let dx = -REACH; dx <= REACH && best; dx++) {
    let off = 0;
    for (let i = 0; i < at.length && off < best; i++) { const [x, y] = must(at[i], 'a pixel of the face'); if (pixel(f, x + dx, y + dy) !== face[i]) off++; }
    best = Math.min(best, off);
  }
  return best;
}

/** The pixels of a face's boxes. */
function pixelsOf(boxes: unknown[], what: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const b of boxes) {
    const [x0, y0, x1, y1] = isList(b) ? b : [];
    assert.ok(typeof x0 === 'number' && typeof y0 === 'number' && typeof x1 === 'number' && typeof y1 === 'number' && x0 <= x1 && y0 <= y1, `${what}: a box is [left, top, right, bottom]`);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push([x, y]);
  }
  return out;
}

// ---- every character and monster has a row ----
const folders = (of: string): string[] => readdirSync(join(ASSETS, of), { withFileTypes: true }).filter(e => e.isDirectory()).map(e => `${of}/${e.name}`);
for (const name of [...folders('characters'), ...folders('villagers')]) assert.ok(name in faces, `${name} has no row under "faces" in art-src/faces.json, so nothing checks that its face keeps still`);
for (const name of folders('monsters')) assert.ok((name in faces) !== (name in lively), `${name} needs a row in art-src/faces.json: under "faces" if its face should keep still, or under "lively" if it is meant to move`);
for (const name of [...Object.keys(faces), ...Object.keys(lively)]) assert.ok(existsSync(join(ASSETS, name)), `art-src/faces.json names ${name}, which is not in assets/`);

// ---- and the face is the same in every frame ----
const wrong: string[] = [];
let checked = 0;
for (const name of Object.keys(faces)) {
  const row = obj(faces, name), layout = parseObj(readFileSync(join(ASSETS, str(row, 'layout')), 'utf8')), still = obj(row, 'still');
  const changes = isRecord(row.changes) ? row.changes : {}, clips = clipsOf(name, layout), from = typeof row.from === 'string' ? row.from : 'idle';
  const standing = must(clips.find(c => c.name === from), `${name}: its clip ${from}`);
  for (const clip of Object.keys(changes)) { assert.ok(clips.some(c => c.name === clip), `${name}: there is no clip ${clip}`); assert.ok(str(changes[clip], 'why')); }
  for (const dir of list(layout, 'rows')) if (typeof dir === 'string' && FACING.includes(dir)) assert.ok(dir in still, `${name}: art-src/faces.json does not say where its face is facing ${dir}`);
  for (const dir of Object.keys(still)) {
    const at = pixelsOf(list(still, dir), `${name} facing ${dir}`), own = must(standing.at(dir, 0), `${name} standing facing ${dir}`);
    assert.ok(at.some(([x, y]) => pixel(own, x, y) >= 0), `${name}: there is nothing where its face should be facing ${dir}`);
    for (const c of clips) {
      const change = changes[c.name], some = isRecord(change) && isList(change.frames) ? change.frames : undefined;
      if (change && !some) continue;
      for (let i = 0; i < c.frames; i++) {
        const f = some?.includes(i) ? undefined : c.at(dir, i);
        if (!f) continue;
        const off = offBy(own, f, at);
        checked++;
        if (off) wrong.push(`${name}, ${c.name}, facing ${dir}, frame ${i}: ${off} of ${at.length} pixels`);
      }
    }
  }
}
assert.deepEqual(wrong, [], `these frames do not have the face of the standing frame. Build them with it (scripts/steady.py), or say in art-src/faces.json why the face changes:\n${wrong.join('\n')}\n`);
assert.ok(checked > 400, 'the faces were looked at');

// ---- and the mage has two hands ----
// PixelLab left a hand on his bag while that same arm throws, so he had three. The bag shows no skin in those frames: each
// box is over the bag, clear of the throwing hand. The throw's first frame is him standing, with that hand still there.
{
  const SKIN = [0xf4ce9c, 0xcc925e, 0xc9884e, 0xe4af72, 0xd99b59, 0xf0bd7a];
  const BAG: Record<string, Array<[number, number, number, number]>> = { south: [[25, 48, 28, 52]], 'south-west': [[25, 46, 28, 50]], east: [[31, 47, 38, 53]], west: [[34, 47, 40, 53]] };
  const clips = clipsOf('characters/mage', parseObj(readFileSync(join(ASSETS, 'characters/mage/mage.json'), 'utf8')));
  for (const [name, from] of [['cast', 1], ['castStrafe', 0]] as const) {
    const clip = must(clips.find(c => c.name === name), `the mage's clip ${name}`);
    for (const [dir, boxes] of Object.entries(BAG)) for (let i = from; i < clip.frames; i++) {
      const f = must(clip.at(dir, i), `${name} facing ${dir}`);
      const hand = pixelsOf(boxes, `his bag facing ${dir}`).filter(([x, y]) => SKIN.includes(pixel(f, x, y)));
      assert.deepEqual(hand, [], `the mage, ${name}, facing ${dir}, frame ${i}: a third hand on his bag`);
    }
  }
}

// ---- and the mage's cells are drawn as they are ----
// enlarged as it is drawn, a face comes out different from frame to frame on a real graphics card, which no test in Node or in a browser without one would see
assert.ok(!('scale' in parseObj(readFileSync(join(ASSETS, 'characters/mage/mage.json'), 'utf8'))), 'mage.json has no scale: scripts/mage.py makes him larger');

console.log(`faces ok (${checked} frames)`);
