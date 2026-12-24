// Reading the game's PNG files in the tests, without a browser. Not a test itself: tests/run.ts runs only the files directly in tests/.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

export interface Picture {
  w: number; h: number;
  /** Red, green, blue and alpha of each pixel, row by row. */
  px: Uint8Array;
}

/** An 8-bit RGBA PNG (what PixelLab and our scripts write). */
export function readPng(path: string): Picture {
  const b = readFileSync(path);
  const w = b.readUInt32BE(16), h = b.readUInt32BE(20);
  assert.deepEqual([b[24], b[25], b[28]], [8, 6, 0], `${path} should be an 8-bit RGBA PNG, not interlaced`);
  const idat: Buffer[] = [];
  for (let at = 8; at < b.length;) {
    const len = b.readUInt32BE(at), type = b.toString('latin1', at + 4, at + 8);
    if (type === 'IDAT') idat.push(b.subarray(at + 8, at + 8 + len));
    at += len + 12;
  }
  const raw = inflateSync(Buffer.concat(idat)), stride = w * 4, px = new Uint8Array(h * stride);
  for (let y = 0; y < h; y++) {
    const filter = raw[y * (stride + 1)] ?? 0, line = y * (stride + 1) + 1;
    for (let i = 0; i < stride; i++) {
      const left = i >= 4 ? px[y * stride + i - 4] ?? 0 : 0, up = y ? px[(y - 1) * stride + i] ?? 0 : 0, corner = y && i >= 4 ? px[(y - 1) * stride + i - 4] ?? 0 : 0;
      const p = left + up - corner, pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - corner);
      const guess = [0, left, up, (left + up) >> 1, pa <= pb && pa <= pc ? left : pb <= pc ? up : corner][filter] ?? 0;
      px[y * stride + i] = ((raw[line + i] ?? 0) + guess) & 255;
    }
  }
  return { w, h, px };
}
