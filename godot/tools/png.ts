// A small PNG reader and writer for the exporter: 8-bit images only (grey, RGB, palette, grey+alpha, RGBA), no
// interlacing. That covers every file under assets/. Pixels come out as RGBA, four bytes each.
import { readFileSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';

export interface Image { w: number; h: number; px: Uint8ClampedArray }

export function readPng(path: string): Image {
  const b = readFileSync(path);
  let o = 8, w = 0, h = 0, depth = 0, type = 0, interlace = 0;
  let palette: Buffer | null = null, trns: Buffer | null = null;
  const idat: Buffer[] = [];
  while (o < b.length) {
    const len = b.readUInt32BE(o), kind = b.toString('ascii', o + 4, o + 8), d = b.subarray(o + 8, o + 8 + len);
    if (kind === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; interlace = d[12]; }
    else if (kind === 'PLTE') palette = d;
    else if (kind === 'tRNS') trns = d;
    else if (kind === 'IDAT') idat.push(d);
    else if (kind === 'IEND') break;
    o += 12 + len;
  }
  if (depth !== 8 || interlace) throw new Error(`${path}: only 8-bit, non-interlaced PNGs (depth ${depth}, interlace ${interlace})`);
  const ch = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!ch) throw new Error(`${path}: colour type ${type}`);
  const raw = inflateSync(Buffer.concat(idat)), stride = w * ch, rows = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= ch ? rows[y * stride + x - ch] : 0, up = y ? rows[(y - 1) * stride + x] : 0, ul = y && x >= ch ? rows[(y - 1) * stride + x - ch] : 0;
      let v = raw[src + x];
      if (f === 1) v += a;
      else if (f === 2) v += up;
      else if (f === 3) v += (a + up) >> 1;
      else if (f === 4) { const p = a + up - ul, pa = Math.abs(p - a), pb = Math.abs(p - up), pc = Math.abs(p - ul); v += pa <= pb && pa <= pc ? a : pb <= pc ? up : ul; }
      rows[y * stride + x] = v & 255;
    }
  }
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const s = i * ch, t = i * 4;
    if (type === 6) { px[t] = rows[s]; px[t + 1] = rows[s + 1]; px[t + 2] = rows[s + 2]; px[t + 3] = rows[s + 3]; }
    else if (type === 2) { px[t] = rows[s]; px[t + 1] = rows[s + 1]; px[t + 2] = rows[s + 2]; px[t + 3] = 255; }
    else if (type === 0) { px[t] = px[t + 1] = px[t + 2] = rows[s]; px[t + 3] = 255; }
    else if (type === 4) { px[t] = px[t + 1] = px[t + 2] = rows[s]; px[t + 3] = rows[s + 1]; }
    else { const k = rows[s]; px[t] = palette![k * 3]; px[t + 1] = palette![k * 3 + 1]; px[t + 2] = palette![k * 3 + 2]; px[t + 3] = trns && k < trns.length ? trns[k] : 255; }
  }
  return { w, h, px };
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc(b: Buffer): number { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(kind: string, d: Buffer): Buffer {
  const out = Buffer.alloc(12 + d.length);
  out.writeUInt32BE(d.length, 0); out.write(kind, 4, 'ascii'); d.copy(out, 8);
  out.writeUInt32BE(crc(out.subarray(4, 8 + d.length)), 8 + d.length);
  return out;
}

export function writePng(path: string, img: Image): void {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(img.w, 0); ihdr.writeUInt32BE(img.h, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((img.w * 4 + 1) * img.h);
  for (let y = 0; y < img.h; y++) Buffer.from(img.px.buffer, img.px.byteOffset + y * img.w * 4, img.w * 4).copy(raw, y * (img.w * 4 + 1) + 1);
  writeFileSync(path, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]));
}

export const blank = (w: number, h: number): Image => ({ w, h, px: new Uint8ClampedArray(w * h * 4) });

/** Draw part of `src` onto `dst` at (dx, dy), over what is there (source-over). */
export function blit(dst: Image, src: Image, sx: number, sy: number, w: number, h: number, dx: number, dy: number): void {
  dx = Math.round(dx); dy = Math.round(dy);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = dx + x, Y = dy + y, u = sx + x, v = sy + y;
    if (X < 0 || Y < 0 || X >= dst.w || Y >= dst.h || u < 0 || v < 0 || u >= src.w || v >= src.h) continue;
    const s = (v * src.w + u) * 4, d = (Y * dst.w + X) * 4, a = src.px[s + 3] / 255;
    if (!a) continue;
    const da = dst.px[d + 3] / 255, oa = a + da * (1 - a);
    for (let k = 0; k < 3; k++) dst.px[d + k] = Math.round((src.px[s + k] * a + dst.px[d + k] * da * (1 - a)) / oa);
    dst.px[d + 3] = Math.round(oa * 255);
  }
}
