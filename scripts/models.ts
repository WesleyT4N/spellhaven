// Bake the HD stage's models into glTF files: `npm run models`.
//
// Runs the models' source (art-src/models/models.ts) and writes one .glb file for each sprite that has a model, under
// assets/models/ by the sprite's path (assets/props/inn.png -> assets/models/props/inn.glb). The layout of a file is
// in src/engine/modelFile.ts. Two kinds of model are written:
// - the hand-made ones (`SOURCES`), shape for shape, with the hinge of a tree that can be felled;
// - a box for every sprite whose entry in assets/props/shapes.json is `box`, fitted to the size and foot point the
//   areas give that sprite (a piece of furniture turned another way is another sprite, with its own box).
// Files left over from a sprite that no longer has a model are deleted. tests/models.ts checks that every file is
// what this would write now, and that the glTF validator finds no error in it.
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GROWTH_SOURCES } from '../art-src/models/growth';
import { HALL_SOURCES } from '../art-src/models/hall';
import { MOUNTAIN_SOURCES } from '../art-src/models/mountain';
import { HINGE, SOURCES as MADE, boxOf } from '../art-src/models/models';
import { AREAS } from '../src/game/areas';
import { TABLE_SIZE, TABLE_SPRITE } from '../src/features/supper/rules/tables';
import { writeModel, type ModelFile } from '../src/engine/modelFile';
import { addModel } from '../src/engine/assets';
import { depthOf, ownShape, shapeOf, shapes } from '../src/scenes/shapes';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ASSETS = join(ROOT, 'assets');
export const MODELS_DIR = join(ASSETS, 'models');

/** A PNG's size, from its header. */
export function pngSize(path: string): { w: number; h: number } {
  const b = readFileSync(join(ASSETS, path));
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

/** Sprites a prop wears instead of its own (any way it is turned), by the sprite they stand in for: they take its size. */
const WORN_FOR: Record<string, string> = { 'props/bench-broken': 'props/bench' };

/** The size and foot point each box sprite is placed with in the areas (its own facing's, for furniture turned another way). */
export function boxSizes(): Map<string, { w: number; h: number; fx: number; fy: number }> {
  const out = new Map<string, { w: number; h: number; fx: number; fy: number }>();
  const note = (sprite: string | undefined, w: number, h: number, foot: { x: number; y: number }, where: string): void => {
    if (!sprite || shapeOf(sprite).shape !== 'box') return;
    const s = { w, h, fx: foot.x, fy: foot.y }, had = out.get(sprite);
    if (had && (had.w !== s.w || had.h !== s.h || had.fx !== s.fx || had.fy !== s.fy)) throw new Error(`${where}: ${sprite} is placed at two sizes (${JSON.stringify(had)} and ${JSON.stringify(s)}); a box is fitted to one`);
    out.set(sprite, s);
  };
  for (const area of Object.values(AREAS)) for (const p of area.props) {
    for (const sprite of [p.sprite, ...(p.stages ?? [])]) note(sprite, p.w, p.h, p.foot, area.id);
    for (const f of Object.values(p.faces ?? {})) if (f) note(f.sprite, f.w, f.h, f.foot, area.id);
  }
  // what a feature stands in an area only now and then (supper in the square)
  note(TABLE_SPRITE, TABLE_SIZE.w, TABLE_SIZE.h, TABLE_SIZE.foot, 'supper');
  // pictures a prop wears in place of its own while the game runs, at its size (the tower's bench before it is mended, towerView.ts)
  for (const [worn, own] of Object.entries(WORN_FOR)) for (const turn of ['', '-e', '-n', '-w']) {
    const s = out.get(`${own}${turn}.png`);
    if (s) note(`${worn}${turn}.png`, s.w, s.h, { x: s.fx, y: s.fy }, 'worn');
  }
  return out;
}

/** Every hand-made model, by sprite. */
export const SOURCES = { ...MADE, ...GROWTH_SOURCES, ...HALL_SOURCES, ...MOUNTAIN_SOURCES };

/** Every model file as it should be: its path under assets/models/ and its bytes. */
export function bake(): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  const sizes = new Map<string, { w: number; h: number }>();
  const sizeOf = (p: string): { w: number; h: number } => { let s = sizes.get(p); if (!s) sizes.set(p, s = pngSize(p)); return s; };
  const put = (file: ModelFile): void => {
    const sprites: Record<string, { w: number; h: number }> = { [file.sprite]: sizeOf(file.sprite) };
    for (const m of file.shapes) for (const f of [...m.faces, ...m.windows]) if (f.tex) sprites[f.tex] = sizeOf(f.tex);
    files.set(file.sprite.replace(/\.png$/, '.glb'), writeModel(file, sprites));
  };
  for (const [sprite, shapesOf] of Object.entries(SOURCES)) {
    const name = sprite.replace(/^.*\//, '').replace(/\.png$/, '');
    put({ sprite, shapes: shapesOf, names: shapesOf.map((_, i) => shapesOf.length > 1 ? `${name} ${i}` : name), ...(HINGE[sprite] !== undefined ? { hinge: HINGE[sprite] } : {}) });
  }
  for (const [sprite, s] of boxSizes()) {
    // its back, its sides and its far legs are where one picture draws them: a turned sprite has them only from an entry of its own, and is otherwise a plain top and front
    const e = shapeOf(sprite), own = ownShape(sprite);
    const box = boxOf(s.w, s.h, s.fx, s.fy, depthOf(sprite), own ? e.back ?? 0 : 0, own && !!e.sides, own && !!e.legs);
    put({ sprite, shapes: [box], names: [sprite.replace(/^.*\//, '').replace(/\.png$/, '')], size: s });
  }
  return files;
}

/** Every .glb file now under assets/models/, by path under it. */
export function bakedFiles(dir = MODELS_DIR): string[] {
  let out: string[] = [];
  let names: string[] = [];
  try { names = readdirSync(dir); } catch { return out; }
  for (const n of names) {
    const p = join(dir, n);
    if (n.endsWith('.glb')) out.push(relative(MODELS_DIR, p).split('\\').join('/'));
    else if (!n.includes('.')) out = out.concat(bakedFiles(p));
  }
  return out.sort();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const files = bake();
  for (const old of bakedFiles()) if (!files.has(old)) { rmSync(join(MODELS_DIR, old)); console.log(`removed models/${old}`); }
  let kb = 0;
  for (const [path, bytes] of files) {
    const to = join(MODELS_DIR, path);
    mkdirSync(dirname(to), { recursive: true });
    writeFileSync(to, bytes);
    kb += bytes.length / 1024;
  }
  const boxes = Object.entries(shapes()).filter(([, s]) => s.shape === 'box').map(([k]) => `${k}.png`).filter(k => !files.has(k.replace(/\.png$/, '.glb')));
  console.log(`wrote ${files.size} model files, ${kb.toFixed(0)} KB, to assets/models/`);
  if (boxes.length) console.log(`box sprites no area places (no file): ${boxes.join(', ')}`);
}

/** Read every model file under assets/models/ into the asset registry, as the browser does at boot (for tests and tools in Node). */
export function loadBakedModels(): void {
  for (const f of bakedFiles()) addModel(new Uint8Array(readFileSync(join(MODELS_DIR, f))));
}
