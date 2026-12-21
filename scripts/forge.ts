// Makes the forged characters from their one source (art-src/forge/): run with `npm run forge`, or
// `npm run forge -- mage capling` for some of them. Three looks come out, each a pack (packs/, see src/packUrls.ts):
//   packs/smooth/  3D figures with a smooth skin, and packs/blocks/ the same built of cubes: figures/<name>.glb
//   packs/pixel/   sprite sheets of the same poses, laid out as the sheets under assets/ are, with their own layouts
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { CAST } from '../art-src/forge/cast';
import { groundSheets } from '../art-src/forge/ground';
import { png } from '../art-src/forge/png';
import { VILLAGE } from '../art-src/forge/village';
import { drawFigure } from '../art-src/forge/sprites';
import { WILDS } from '../art-src/forge/wilds';
import { writeFigure, type Figure } from '../src/engine/figureFile';
import { DIRS } from '../src/game/actors';
import { isRecord } from '../src/guards';
import { YAW } from '../src/scenes/figurePose';

/** How coarse the smooth skin is, how far from true it may be with fewer faces (a character is seen closer than a house), how wide a cube is (a boss is seen whole, so its cubes are bigger), and how many more frames a clip gets than the sheet it stands in for: drawing one costs nothing. */
const SKIN = 1.5, OFF = 0.14, OFF_WORLD = 0.3, CUBE = 1.5, BOSS_CUBE = 2.5, MORE = 4 / 3;
const VILLAGERS = ['maren', 'tobin', 'isolde', 'wick', 'fen'];
/** Monsters that stand bigger than they were sculpted, to match the bodies the rules give them. */
const SIZE: Partial<Record<string, number>> = { 'bark-ram': 1.3, 'balm-toad': 1.25, 'drip-slime': 1.22, 'shell-crab': 1.08, 'rubble-mite': 1.18, 'dusk-moth': 1.08, 'bramble-imp': 1.08 };
const only = process.argv.slice(2);

function save(path: string, bytes: Uint8Array | string): void { mkdirSync(dirname(path), { recursive: true }); writeFileSync(path, bytes); }
function json(path: string): Record<string, unknown> {
  const v: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!isRecord(v)) throw new Error(`${path} is not a layout`);
  return v;
}

/** One sheet: a cell for each frame across and each yaw down. */
function sheet(f: Figure, clip: string, ks: readonly number[], yaws: readonly number[], size: number, foot: { x: number; y: number }): Buffer {
  const w = ks.length * size, out = new Uint8Array(w * yaws.length * size * 4);
  yaws.forEach((yaw, r) => ks.forEach((k, c) => {
    const px = drawFigure(f, clip, k, yaw, { w: size, h: size, fx: foot.x, fy: foot.y });
    for (let y = 0; y < size; y++) out.set(px.subarray(y * size * 4, (y + 1) * size * 4), ((r * size + y) * w + c * size) * 4);
  }));
  return png(out, w, yaws.length * size);
}
/** Where in a clip each of its frames is: a clip that loops never shows its end, which is its start again. */
const beats = (n: number, loops: boolean): number[] => Array.from({ length: n }, (_, i) => loops ? i / n : n > 1 ? i / (n - 1) : 0);
const yawOf = (d: unknown): number => (typeof d === 'string' ? YAW[d] : undefined) ?? 0;
const yawsOf = (v: unknown): number[] => Array.isArray(v) ? v.map(yawOf) : [0];
const numOf = (v: unknown, k: string, or = 0): number => { const n = isRecord(v) ? v[k] : undefined; return typeof n === 'number' ? n : or; };
const textOf = (v: unknown, k: string): string => { const t = isRecord(v) ? v[k] : undefined; return typeof t === 'string' ? t : ''; };
const more = (clip: Record<string, unknown>): Record<string, unknown> => { const n = Math.round(numOf(clip, 'frames') * MORE); return { ...clip, frames: n, fps: numOf(clip, 'fps') * n / numOf(clip, 'frames', 1), note: undefined }; };
/** The clips that do not loop. */
const ONCE = /windup|attack|hurt|death|tuck|dodge|knockout|cast$|channel|wallCast|consume/;

function mage(f: Figure): void {
  const s = json('assets/characters/mage/mage.json'), foot = { x: numOf(s.foot, 'x'), y: numOf(s.foot, 'y') }, cell = numOf(s, 'cell');
  const out: Record<string, unknown> = { ...s, note: 'Made by scripts/forge.ts from art-src/forge/cast.ts, laid out as assets/characters/mage/mage.json is.', scale: 1, carryAt: { y: 47 } };
  for (const [clip, v] of Object.entries(s)) {
    if (!isRecord(v) || !textOf(v, 'sheet')) continue;
    const path = `packs/pixel/${textOf(v, 'sheet')}`;
    if ('columns' in v) {
      const c = numOf(v, 'cell'), yaws = yawsOf(v.columns), pad = (cell - c) / 2, w = c * yaws.length, px = new Uint8Array(w * c * 4);
      yaws.forEach((yaw, i) => { const one = drawFigure(f, clip, 0, yaw, { w: c, h: c, fx: foot.x - pad, fy: foot.y - pad }); for (let y = 0; y < c; y++) px.set(one.subarray(y * c * 4, (y + 1) * c * 4), (y * w + i * c) * 4); });
      save(path, png(px, w, c)); out[clip] = { ...v, note: undefined };
    } else {
      const m = more(v); out[clip] = m;
      save(path, sheet(f, clip, beats(numOf(m, 'frames'), !ONCE.test(clip)), yawsOf(s.rows), cell, foot));
    }
  }
  save('packs/pixel/characters/mage/mage.json', JSON.stringify(out, null, 2) + '\n');
}
function villager(f: Figure): void {
  const s = json('assets/villagers/villagers.json'), foot = { x: numOf(s.foot, 'x'), y: numOf(s.foot, 'y') }, cell = numOf(s, 'cell'), walk = isRecord(s.walk) ? more(s.walk) : {};
  const c = 48, w = c * DIRS.length, px = new Uint8Array(w * c * 4), pad = (cell - c) / 2;
  DIRS.forEach((d, i) => { const one = drawFigure(f, 'idle', 0, yawOf(d), { w: c, h: c, fx: foot.x - pad, fy: foot.y - pad }); for (let y = 0; y < c; y++) px.set(one.subarray(y * c * 4, (y + 1) * c * 4), (y * w + i * c) * 4); });
  save(`packs/pixel/villagers/${f.name}/idle.png`, png(px, w, c));
  save(`packs/pixel/villagers/${f.name}/walk.png`, sheet(f, 'walk', beats(numOf(walk, 'frames'), true), yawsOf(s.rows), cell, foot));
  save('packs/pixel/villagers/villagers.json', JSON.stringify({ ...s, note: 'Made by scripts/forge.ts, laid out as assets/villagers/villagers.json is.', walk }, null, 2) + '\n');
}
function monster(f: Figure): void {
  const s = json(`assets/monsters/${f.name}/${f.name}.json`), foot = { x: numOf(s.foot, 'x'), y: numOf(s.foot, 'y') }, cell = numOf(s, 'cell');
  const out: Record<string, unknown> = { ...s, note: 'Made by scripts/forge.ts from art-src/forge/cast.ts, facing south, laid out as the file of the same name under assets/ is.' };
  for (const [clip, v] of Object.entries(s)) {
    if (!isRecord(v) || !textOf(v, 'sheet')) continue;
    const m = more(v); out[clip] = 'from' in v ? { ...m, from: 0 } : m;
    save(`packs/pixel/${textOf(v, 'sheet')}`, sheet(f, clip, beats(numOf(m, 'frames'), !ONCE.test(clip)), [0], cell, foot));
  }
  save(`packs/pixel/monsters/${f.name}/${f.name}.json`, JSON.stringify(out, null, 2) + '\n');
  save(`packs/pixel/monsters/${f.name}.png`, sheet(f, 'idle', [0], [0], cell > 56 ? cell : 48, cell > 56 ? foot : { x: 24, y: 43 }));
}

/** A figure `k` times as big. */
function sized(f: Figure, k: number): Figure {
  return k === 1 ? f : { ...f, tall: f.tall * k, pos: f.pos.map(v => v * k), bones: f.bones.map(b => ({ ...b, at: [b.at[0] * k, b.at[1] * k, b.at[2] * k] })) };
}

let bytes = 0;
for (const make of CAST) {
  const s = make();
  if (only.length && !only.includes(s.name)) continue;
  const boss = s.tall > 60, k = SIZE[s.name] ?? 1, smooth = sized(s.smooth(SKIN, boss ? OFF * 1.5 : OFF), k), blocks = sized(s.cubes((boss ? BOSS_CUBE : CUBE) / k), k), fine = sized(s.smooth(), k);
  for (const [look, f] of [['smooth', smooth], ['blocks', blocks]] as const) { const b = writeFigure(f); bytes += b.length; save(`packs/${look}/figures/${s.name}.glb`, b); }
  if (s.name === 'mage') mage(fine); else if (VILLAGERS.includes(s.name)) villager(fine); else monster(fine);
  console.log(`${s.name}: ${smooth.index.length / 3} faces smooth, ${blocks.index.length / 3} in blocks, ${smooth.bones.length} bones`);
}
// the world: only as smooth 3D figures, in packs/world/
for (const make of [...VILLAGE, ...WILDS]) {
  const s = make();
  if (only.length && !only.includes('world') && !only.includes(s.name)) continue;
  const f = s.smooth(SKIN, OFF_WORLD), b = writeFigure(f); bytes += b.length;
  save(`packs/world/figures/${s.name}.glb`, b);
  console.log(`${s.name}: ${f.index.length / 3} faces, ${Math.round(b.length / 1024)} KB`);
}
if (!only.length || only.includes('world') || only.includes('ground')) {
  // the paving keeps today's layout of stones, so that the game can go on picking which of them are pale
  const read = json('assets/tiles/cobble-stones.json').stones, stones = (Array.isArray(read) ? read : []).map(v => ({ sx: numOf(v, 'sx'), w: numOf(v, 'w'), h: numOf(v, 'h'), dx: numOf(v, 'dx'), dy: numOf(v, 'dy') }));
  for (const [path, p] of Object.entries(groundSheets(stones, Math.max(...stones.map(s => s.sx + s.w)), Math.max(...stones.map(s => s.h))))) save(`packs/world/${path}`, png(p.px, p.w, p.h));
}
console.log(`figures: ${Math.round(bytes / 1024)} KB`);
