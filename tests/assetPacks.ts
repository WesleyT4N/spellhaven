// The packs a build puts the art and the short sounds in (scripts/assetPacks.ts): every file is there, whole, and no
// two overlap. The pictures are read back from the packed files, so what the player sees is each PNG to the pixel.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import fc from 'fast-check';
import { PAGE_MAX_H, PAGE_W, assetFiles, joinFiles, layPage, makePacks, pageOf, pixels, type Art } from '../scripts/assetPacks';
import { must } from '../src/must';
import { tries } from './helpers/depth';

const file = (path: string): Buffer => readFileSync(new URL(`../assets/${path}`, import.meta.url));

// ---- laying out: whatever the sizes, each picture has a place of its own and its pixels are there
const art = fc.array(fc.record({ w: fc.integer({ min: 1, max: 700 }), h: fc.integer({ min: 1, max: 60 }) }), { minLength: 1, maxLength: 25 })
  .map(sizes => sizes.map(({ w, h }, i): Art => ({ path: `props/${i}.png`, w, h, rgba: new Uint8Array(w * h * 4).fill(i + 1) })));
fc.assert(fc.property(art, all => {
  const page = layPage('props', all);
  assert.ok(page.w === PAGE_W && page.h <= PAGE_MAX_H);
  let covered = 0;
  for (const a of all) {
    const [x, y, w, h] = must(page.cells[a.path], a.path);
    assert.deepEqual([w, h], [a.w, a.h]);
    assert.ok(x >= 0 && y >= 0 && x + w <= page.w && y + h <= page.h, `${a.path} is on the page`);
    // every byte of its cell is its own, so nothing was laid over it
    for (let r = y; r < y + h; r++) assert.ok(page.rgba.subarray((r * PAGE_W + x) * 4, (r * PAGE_W + x + w) * 4).every(v => v === a.rgba[0]), `${a.path} is whole`);
    covered += w * h;
  }
  let drawn = 0;
  for (let i = 3; i < page.rgba.length; i += 4) if (page.rgba[i]) drawn++;
  assert.equal(drawn, covered, 'and the rest is clear');
}), { numRuns: tries(40) });
assert.throws(() => layPage('ui', [{ path: 'ui/wide.png', w: PAGE_W + 1, h: 1, rgba: new Uint8Array(0) }]), /ui\/wide\.png/);

const { bytes, spans } = joinFiles([{ path: 'a', bytes: Uint8Array.of(1, 2) }, { path: 'b', bytes: Uint8Array.of(3) }]);
assert.deepEqual([[...bytes], spans], [[1, 2, 3], { a: [0, 2], b: [2, 1] }]);

// ---- the packs of the game's own files
const { dir, index } = await makePacks();
const pngs = assetFiles('.png'), sounds = assetFiles('.mp3', 'audio/sfx/');
assert.deepEqual(index.pages.flatMap(p => Object.keys(p.cells)).sort(), pngs, 'every PNG is on a page, once');
assert.deepEqual(Object.keys(index.spans).sort(), sounds, 'every short sound is in the sound pack');
for (const p of index.pages) {
  const page = await pixels(readFileSync(join(dir, `${p.name}.webp`)));
  for (const [path, [x, y, w, h]] of Object.entries(p.cells)) {
    assert.equal(pageOf(path), p.name);
    const own = await pixels(file(path));
    assert.deepEqual([w, h], [own.w, own.h], path);
    let wrong = 0;
    for (let i = 0; i < own.rgba.length; i += 4) {
      const at = ((y + Math.floor(i / 4 / w)) * page.w + x + (i / 4) % w) * 4;
      if (own.rgba[i + 3] !== page.rgba[at + 3]) wrong++;
      // a clear pixel's colour shows nowhere
      else if (own.rgba[i + 3] && (own.rgba[i] !== page.rgba[at] || own.rgba[i + 1] !== page.rgba[at + 1] || own.rgba[i + 2] !== page.rgba[at + 2])) wrong++;
    }
    assert.equal(wrong, 0, `${path} is the same picture on the page`);
  }
}
const all = readFileSync(join(dir, 'sfx.mp3'));
for (const [path, [at, size]] of Object.entries(index.spans)) assert.ok(all.subarray(at, at + size).equals(file(path)), `${path} is the same sound in the pack`);

console.log('asset packs ok');
