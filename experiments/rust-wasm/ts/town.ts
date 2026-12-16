// The town as the slice knows it: the TypeScript twin of crate/src/town.rs, reading the same town.bin.
export const TILE = 32, HEAD_ROOM = 24, WALKER_HALF_W = 7, WALKER_HALF_D = 4;
/** Floats a corner (x, y, h, u, v, tex, sway, glow, shade) and corners a quad. */
export const F = 9, QUAD = F * 4;

export interface Solid { x: number; y: number; halfW: number; up: number; down: number }
export interface Town {
  cols: number; rows: number; start: { x: number; y: number };
  gridW: number; gridH: number; water: Uint8Array; solids: Solid[];
  panels: Float32Array; cards: Float32Array; shadows: Float32Array;
}

/** Read town.bin's bytes once inflated (raw deflate: see bake/pack.py). */
export function readTown(raw: Uint8Array): Town {
  const d = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  let at = 0;
  const u32 = (): number => { const v = d.getUint32(at, true); at += 4; return v; };
  const f32 = (): number => { const v = d.getFloat32(at, true); at += 4; return v; };
  const cols = u32(), rows = u32(), sx = u32(), sy = u32(), gridW = u32(), gridH = u32();
  const water = raw.slice(at, at + gridW * gridH); at += gridW * gridH;
  const solids: Solid[] = [];
  for (let n = u32(); n > 0; n--) solids.push({ x: f32(), y: f32(), halfW: f32(), up: f32(), down: f32() });
  const quads = (): Float32Array => { const n = u32() * QUAD, a = new Float32Array(n); for (let i = 0; i < n; i++) a[i] = f32(); return a; };
  const panels = quads(), cards = quads(), shadows = quads();
  return { cols, rows, start: { x: sx, y: sy }, gridW, gridH, water, solids, panels, cards, shadows };
}

export const townW = (t: Town): number => t.cols * TILE;
export const townH = (t: Town): number => t.rows * TILE;

function waterCorner(t: Town, cx: number, cy: number): boolean {
  if (cx < 0 || cy < 0 || cx > t.cols || cy > t.rows) return false;
  return t.water[cy * t.gridW + cx] > 0;
}

/** Can feet (half width, half depth) be centred at (x, y)? Map edge, water and solid props block. */
export function canStand(t: Town, x: number, y: number, hw: number, hd: number): boolean {
  if (x < hw || y < HEAD_ROOM || x > townW(t) - hw || y > townH(t) - hd) return false;
  if (waterCorner(t, Math.round(x / TILE), Math.round(y / TILE))) return false;
  for (const s of t.solids) if (Math.abs(x - s.x) < s.halfW + hw && y + hd > s.y - s.up && y - hd < s.y + s.down) return false;
  return true;
}
