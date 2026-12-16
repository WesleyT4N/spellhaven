// Exports the town from the TypeScript game into the Godot experiment: the map, the ground baked into one picture,
// every prop with its shape and (for models) its faces, and the mage's sheets, inked as the web game inks them.
// The TypeScript game stays the source: run `npx tsx godot/tools/export.ts` from the repo root after it changes.
//
// Writes godot/data/town.json and pictures under godot/art/.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { inkOutline, inks, inkStyle, stripOutline, type InkRule } from '../../src/engine/ink';
import { areaH, areaW, TERRAINS } from '../../src/game/area';
import { town } from '../../src/game/areas/town';
import { decalAt, groundLayers, stonesAt } from '../../src/game/ground';
import { DODGE_REST, DODGE_SPEED, DODGE_STEPS, WALK_SPEED, ACCEL_STEPS, STOP_STEPS } from '../../src/game/mage';
import { modelFor } from '../../src/scenes/hdModels';
import { shapeOf } from '../../src/scenes/shapes';
import { blank, blit, readPng, writePng, type Image } from './png';

const ROOT = join(import.meta.dirname, '..', '..');
const OUT = join(ROOT, 'godot');
const ART = join(OUT, 'art');
const RULE = JSON.parse(readFileSync(join(ROOT, 'assets/ink.json'), 'utf8')) as InkRule;
const PAD = 1;

const cache = new Map<string, Image>();
const load = (path: string): Image => {
  let i = cache.get(path);
  if (!i) cache.set(path, i = readPng(join(ROOT, 'assets', path)));
  return i;
};
/** The picture as the web game draws it: inked with a clear pixel round it when ink.json says so. Returns the image and its padding. */
function inked(path: string): { img: Image; pad: number } {
  const src = load(path);
  if (!inks(RULE, path)) return { img: src, pad: 0 };
  const img = blank(src.w + PAD * 2, src.h + PAD * 2);
  blit(img, src, 0, 0, src.w, src.h, PAD, PAD);
  inkOutline(img.px, img.w, img.h, inkStyle(RULE, path));
  return { img, pad: PAD };
}
/** The picture a model wears: its drawn outline taken off, because the renderer inks models itself. */
function bare(path: string): Image {
  const src = load(path), img = { w: src.w, h: src.h, px: new Uint8ClampedArray(src.px) };
  stripOutline(img.px, img.w, img.h);
  return img;
}
const save = (rel: string, img: Image): string => { mkdirSync(dirname(join(ART, rel)), { recursive: true }); writePng(join(ART, rel), img); return 'res://art/' + rel; };

rmSync(ART, { recursive: true, force: true });
mkdirSync(join(OUT, 'data'), { recursive: true });

// The ground: every tile's layers, then the paving stones, then the small details, as groundView.ts draws them. Props
// that lie flat (plots, the cabbage patch) go on it too.
const W = areaW(town), H = areaH(town), TILE = 32;
const ground = blank(W, H);
const cell = (path: string, sx: number, sy: number, w: number, h: number, x: number, y: number): void => {
  const { img, pad } = inked(path);
  blit(ground, img, sx + pad, sy + pad, w, h, x, y);
};
for (let ty = 0; ty < town.rows; ty++) for (let tx = 0; tx < town.cols; tx++) for (const l of groundLayers(town, tx, ty)) cell(l.sheet, l.sx, l.sy, TILE, TILE, tx * TILE, ty * TILE);
for (let ty = 0; ty < town.rows; ty++) for (let tx = 0; tx < town.cols; tx++) for (const s of stonesAt(town, tx, ty)) cell(s.sheet, s.sx, 0, s.w, s.h, s.x, s.y);
for (let ty = 0; ty < town.rows; ty++) for (let tx = 0; tx < town.cols; tx++) {
  const d = decalAt(town, tx, ty);
  if (!d) continue;
  const { img, pad } = inked(d.sprite);
  blit(ground, img, 0, 0, img.w, img.h, Math.round(d.x - (img.w - pad * 2) / 2) - pad, Math.round(d.y - (img.h - pad * 2) / 2) - pad);
}
const props: unknown[] = [];
for (const p of town.props) {
  if (!p.sprite) continue;
  const kind = shapeOf(p.sprite).shape;
  if (kind === 'flat' || kind === 'decal') {
    const { img, pad } = inked(p.sprite);
    blit(ground, img, 0, 0, img.w, img.h, p.x - p.foot.x - pad, p.y - p.foot.y - pad);
  }
}
const groundPath = save('ground/town.png', ground);

// Which map corners are water, for the solid ground rule.
const corners = Array.from(town.corners, c => TERRAINS[c]);

// The props. A model keeps its faces in the sprite's own pixels: [X right of the foot, Y back, H up].
const textures = new Map<string, string>();
const bareTex = (path: string): string => {
  let t = textures.get(path);
  if (!t) textures.set(path, t = save('bare/' + path, bare(path)));
  return t;
};
const cards = new Map<string, { tex: string; pad: number }>();
const cardTex = (path: string): { tex: string; pad: number } => {
  let c = cards.get(path);
  if (!c) { const { img, pad } = inked(path); cards.set(path, c = { tex: save('inked/' + path, img), pad }); }
  return c;
};
for (const p of town.props) {
  if (!p.sprite) continue;
  const kind = shapeOf(p.sprite).shape;
  if (kind === 'flat' || kind === 'decal') continue;
  const base = { id: p.id, sprite: p.sprite, x: p.x, y: p.y, w: p.w, h: p.h, foot: p.foot, solid: p.solid ?? null };
  const model = kind === 'model' || kind === 'box' ? modelFor(p.sprite, p.id, { w: p.w, h: p.h, foot: p.foot }) : undefined;
  if (model) {
    const tex = bareTex(p.sprite);
    const face = (f: typeof model.faces[number]): unknown => ({ p: f.p, uv: f.uv, shade: f.shade, flat: !!f.flat, tex: f.tex ? bareTex(f.tex) : tex, size: f.tex ? [load(f.tex).w, load(f.tex).h] : [load(p.sprite).w, load(p.sprite).h], sway: f.sway ?? null });
    props.push({ ...base, kind: 'model', faces: model.faces.map(face), windows: model.windows.map(face) });
  } else {
    const c = cardTex(p.sprite);
    props.push({ ...base, kind: 'card', tex: c.tex, pad: c.pad });
  }
}

// The mage: the sheets this slice uses, inked.
const mageJson = JSON.parse(readFileSync(join(ROOT, 'assets/characters/mage/mage.json'), 'utf8'));
const sheet = (path: string): { tex: string; pad: number } => cardTex(path);
const mage = {
  cell: mageJson.cell, foot: mageJson.foot, rows: mageJson.rows,
  idle: { ...sheet(mageJson.idle.sheet), cell: mageJson.idle.cell, columns: mageJson.idle.columns },
  walk: { ...sheet(mageJson.walk.sheet), frames: mageJson.walk.frames, fps: mageJson.walk.fps },
  dodge: { ...sheet(mageJson.dodge.sheet), frames: mageJson.dodge.frames, fps: mageJson.dodge.fps },
  rules: { walkSpeed: WALK_SPEED, accelSteps: ACCEL_STEPS, stopSteps: STOP_STEPS, dodgeSteps: DODGE_STEPS, dodgeSpeed: DODGE_SPEED, dodgeRest: DODGE_REST },
};

// Every prop's blocked ground, flat ones included (the cabbage patch blocks), for the walking rule.
const solids = town.props.filter(p => p.solid).map(p => ({ x: p.x, y: p.y, ...p.solid! }));

// A plain grass tile for the ground beyond the map's edge.
let grass = '';
for (let ty = 0; ty < town.rows && !grass; ty++) for (let tx = 0; tx < town.cols && !grass; tx++) {
  const ok = [0, 1].every(dx => [0, 1].every(dy => TERRAINS[town.corners[(ty + dy) * (town.cols + 1) + tx + dx]] === 'grass')) && !decalAt(town, tx, ty);
  if (!ok) continue;
  const t = blank(TILE, TILE);
  blit(t, ground, tx * TILE, ty * TILE, TILE, TILE, 0, 0);
  grass = save('ground/grass.png', t);
}

const out = { cols: town.cols, rows: town.rows, tile: TILE, w: W, h: H, start: town.start, ground: groundPath, grass, corners, props, solids, mage };
writeFileSync(join(OUT, 'data/town.json'), JSON.stringify(out));
console.log(`town.json: ${props.length} props, ${textures.size} model pictures, ${cards.size} card pictures`);
