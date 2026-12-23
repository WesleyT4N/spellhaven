// What the asset lab draws between its two panels: a sprite or a folder of them, a character clip in every
// direction, an effect with the mage standing in, a model turning or fitted over its sprite. lab.ts holds the
// lab's settings and its panels; each drawing here reads those settings (LabView) and hands back what it showed
// (Shown), which lab.ts writes over the picture and uses to tell which sprite of a folder was clicked.
import { assetData, assetImage, assetModel, drawable } from '../../engine/assets';
import { PITCH, eachCorner, type Four } from '../../engine/diorama';
import type { Face, V } from '../../engine/modelFile';
import { cell, view, within, H, TILE, type Ctx } from '../../engine/gfx';
import { MONSTER_BODY } from '../../game/actors';
import { MONSTER_FEET } from '../../game/monsters';
import { STEP_HZ } from '../../game/clock';
import { EFFECTS, anchorOf, fxFrame, fxSteps, isEffectName } from '../../game/fx';
import { STAFF_H } from '../../game/spells';
import { drawFrame } from '../../scenes/worldFx';
import { clipFrame, type Catalogue, type JsonObject } from './catalogue';
import { isRecord } from '../../guards';

export type Background = 'grass' | 'dark' | 'light' | 'checker';
/** The widths of the lab's two panels, in screen pixels. */
export const LEFT_W = 220, RIGHT_W = 320;
/** The width of the one panel a small screen (a phone) has, on the right. */
export const SMALL_W = 264;
/** How wide the two panels are now: none on a small screen's left, and none at all while its panel is folded away. lab.ts sets it. */
export const panels = { left: LEFT_W, right: RIGHT_W };
/** How far to the side of the caster the staff tip is (worldFx.ts uses the same number). */
const STAFF_X = 13;
/** Steps of nothing between two plays of an effect that plays once. */
const GAP = 30;
/** A corner of a quad: 0 top left, 1 top right, 2 bottom left, 3 bottom right. */
type Corner = 0 | 1 | 2 | 3;

/** What the drawings read of the lab: the picked entry of each tab that draws, and the view settings. */
export interface LabView {
  readonly catalogue: Catalogue;
  readonly tab: string;
  readonly pick: { readonly sprites: string; readonly anims: string; readonly fx: string; readonly models: string; readonly sounds: string };
  readonly t: number;
  readonly paused: boolean;
  readonly fitted: boolean;
  readonly zoom: number;
  readonly bg: Background;
  readonly grid: number;
  readonly dir: string;
  readonly marks: boolean;
  readonly stand: 'none' | 'feet' | 'staff';
  readonly flip: boolean;
  readonly angle: number;
  readonly along: ReadonlySet<string>;
}

/** What a drawing showed: the lines written above it, the notes under its parts, and where each sprite of a folder landed. */
export interface Shown {
  info: string[];
  notes: Array<{ text: string; x: number; y: number }>;
  tiles: Array<{ key: string; x: number; y: number; w: number; h: number }>;
}

/** A character sheet's foot point, where it gives one. */
function footOf(sheet: JsonObject): { x: number; y: number } | null {
  const f = sheet.foot;
  return isRecord(f) && typeof f.x === 'number' && typeof f.y === 'number' ? { x: f.x, y: f.y } : null;
}

/** Frames a second of what is playing: the picked effect on the Effects tab, the picked clip otherwise. */
export function fpsOf(lab: LabView): number {
  const fx = lab.pick.fx;
  if (lab.tab === 'fx') return isEffectName(fx) ? EFFECTS[fx].fps : 12;
  const e = lab.catalogue.clips.find(x => `${x.json}#${x.clip}` === lab.pick.anims);
  const clip = e && assetData<JsonObject>(e.json)?.[e.clip];
  return isRecord(clip) && typeof clip.fps === 'number' && clip.fps > 0 ? clip.fps : 10;
}

/** Draw the picked entry of the lab's tab (any but the test ground, which is the play scene's own drawing) and say what was shown. */
export function drawTab(c: Ctx, lab: LabView): Shown {
  const out: Shown = { info: [], notes: [], tiles: [] };
  const s = stageRect(), cx = Math.round(s.x + s.w / 2), cy = Math.round(s.y + s.h / 2) + 10;
  if (lab.tab === 'sprites') drawSprites(c, lab, out, s, cx, cy);
  else if (lab.tab === 'anims') drawAnim(c, lab, out, cx, cy);
  else if (lab.tab === 'fx') drawEffect(c, lab, out, cx, cy);
  else if (lab.tab === 'models') drawModel(c, lab, out, cx, cy);
  else { drawBackground(c, lab, 1, 0, 0); drawSound(lab, out); }
  return out;
}

/** The part of the screen between the two panels, in game pixels. */
export function stageRect(): { x: number; y: number; w: number; h: number } {
  const cv = document.getElementById('game')?.getBoundingClientRect();
  if (!cv || !cv.width) return { x: 0, y: 0, w: view.w, h: H };
  const k = view.w / cv.width;
  const x0 = Math.max(0, (panels.left - cv.left) * k), x1 = Math.min(view.w, (window.innerWidth - panels.right - cv.left) * k);
  return x1 - x0 < 64 ? { x: 0, y: 0, w: view.w, h: H } : { x: Math.round(x0), y: 0, w: Math.round(x1 - x0), h: H };
}

/** The zoom to draw at: the chosen one, or the largest whole one that fits a w by h thing on the stage. */
function zoomFor(lab: LabView, w: number, hgt: number): number {
  if (lab.zoom) return lab.zoom;
  const s = stageRect();
  return Math.max(1, Math.min(6, Math.floor(Math.min((s.w - 16) / w, (s.h - 56) / hgt))));
}

function drawBackground(c: Ctx, lab: LabView, z: number, ox: number, oy: number): void {
  if (lab.bg === 'dark' || lab.bg === 'light') { c.fillStyle = lab.bg === 'dark' ? '#1f252c' : '#fff6e6'; c.fillRect(0, 0, view.w, H); return; }
  const size = lab.bg === 'grass' ? TILE * z : 8 * z;
  for (let y = ((oy % size) + size) % size - size; y < H; y += size) for (let x = ((ox % size) + size) % size - size; x < view.w; x += size) {
    if (lab.bg === 'grass') {
      const img = assetImage('tiles/cobble.png'); // plain grass is tile 0 of every atlas
      if (img) c.drawImage(img, 0, 0, TILE, TILE, x, y, size, size);
    } else {
      c.fillStyle = (Math.round((x - ox) / size) + Math.round((y - oy) / size)) % 2 ? '#3a3340' : '#2a2230';
      c.fillRect(x, y, size, size);
    }
  }
}

/** A cross on a point, in screen game pixels, so it stays one pixel thin at any zoom. */
function cross(c: Ctx, x: number, y: number, color = '#ff3b6b'): void {
  c.fillStyle = color;
  c.fillRect(Math.round(x) - 4, Math.round(y), 9, 1);
  c.fillRect(Math.round(x), Math.round(y) - 4, 1, 9);
}

function box(c: Ctx, x: number, y: number, w: number, hgt: number): void {
  c.strokeStyle = 'rgba(255, 227, 122, 0.7)';
  c.lineWidth = 1;
  c.strokeRect(Math.round(x) + 0.5, Math.round(y) + 0.5, Math.round(w) - 1, Math.round(hgt) - 1);
}

/** Draw the play scene between the panels: for as long as it draws, the screen is as wide as the stage. */
export function onStage(c: Ctx, s: { x: number; w: number }, draw: () => void): void {
  c.save();
  c.beginPath();
  c.rect(s.x, 0, s.w, H);
  c.clip();
  c.translate(s.x, 0);
  try { within(s, draw); } finally { c.restore(); }
}

/**
 * A model file: the model turning, each face wearing its piece of the sprite, or (`fitted`) its sprite with the
 * model's edges drawn over it as the stage sees them from the front, where every corner lands on its own pixel.
 * Drawn with the canvas, not the stage, so it shows the file as it is.
 */
function drawModel(c: Ctx, lab: LabView, out: Shown, cx: number, cy: number): void {
  const [path, shape] = lab.pick.models.split('#'), e = lab.catalogue.models.find(m => m.path === path);
  const file = e && assetModel(e.sprite), m = file?.shapes[Number(shape) || 0], img = e && assetImage(e.sprite);
  drawBackground(c, lab, 1, 0, 0);
  if (!e || !file || !m || !img) { if (e) out.info.push(`${e.path}: not loaded`); return; }
  // the foot point the model was fitted to: a corner at (X, Y, H) lands on the sprite's pixel (fx + X, fy - Y - H)
  const all = [...m.faces, ...m.windows], [fx, fy] = m.foot ?? [img.width / 2, img.height];
  const z = zoomFor(lab, img.width * 1.4, img.height + 40);
  const lx = Math.round(cx - img.width * z / 2), ty = Math.round(cy - img.height * z / 2);
  if (lab.fitted) {
    c.imageSmoothingEnabled = false;
    c.drawImage(img, lx, ty, img.width * z, img.height * z);
    c.strokeStyle = 'rgba(255, 227, 122, 0.8)'; c.lineWidth = 1;
    for (const f of all) {
      const [p0, p1, p2, p3] = f.p, on = (p: V): readonly [number, number] => [lx + (fx + p[0]) * z, ty + (fy - p[1] - p[2]) * z];
      c.beginPath(); c.moveTo(...on(p0)); for (const p of [p1, p3, p2]) c.lineTo(...on(p)); c.closePath(); c.stroke();
    }
    cross(c, lx + fx * z, ty + fy * z);
  } else {
    // the turning model: from the stage's own angle, faces far to near
    const a = lab.t * 0.012, ca = Math.cos(a), sa = Math.sin(a), sp = Math.sin(PITCH * Math.PI / 180), cp = Math.cos(PITCH * Math.PI / 180);
    const ox = lx + fx * z, oy = ty + fy * z;
    const at = (p: V): [number, number, number] => {
      const x = p[0] * ca - p[1] * sa, y = p[0] * sa + p[1] * ca;
      return [ox + x * z, oy - (y * sp + p[2] * cp) * z, y * cp - p[2] * sp];
    };
    const faces = all.map(f => ({ f, q: eachCorner(f.p, at) })).sort((u, v) => (v.q[0][2] + v.q[3][2]) - (u.q[0][2] + u.q[3][2]));
    for (const { f, q } of faces) for (const t of [[0, 1, 2], [2, 1, 3]] as const) texTri(c, lab, f, q, t);
  }
  out.info.push(`${e.path}${file.shapes.length > 1 ? `, shape ${Number(shape) || 0} of ${file.shapes.length}` : ''}`, `${m.faces.length} faces${m.windows.length ? `, ${m.windows.length} windows lit at night` : ''}`, `made from ${e.sprite}${file.hinge !== undefined ? `, hinges ${file.hinge}px up its trunk` : ''}`);
}

/** One triangle of a face, wearing its piece of the picture, darkened or lightened by the face's shade. */
function texTri(c: Ctx, lab: LabView, f: Face, q: Four<[number, number, number]>, t: readonly [Corner, Corner, Corner]): void {
  const [i, j, k] = t, img = assetImage(f.tex ?? lab.catalogue.models.find(m => m.path === lab.pick.models.split('#')[0])?.sprite ?? '');
  if (!img) return;
  const [x0, y0] = q[i], [x1, y1] = q[j], [x2, y2] = q[k], [u0, v0] = f.uv[i], [u1, v1] = f.uv[j], [u2, v2] = f.uv[k];
  const d = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
  if (Math.abs(d) < 1e-6 || Math.abs((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)) < 0.01) return;
  const A = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / d, B = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / d;
  const C = ((x2 - x0) * (u1 - u0) - (x1 - x0) * (u2 - u0)) / d, D = ((y2 - y0) * (u1 - u0) - (y1 - y0) * (u2 - u0)) / d;
  c.save();
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.clip();
  c.transform(A, B, C, D, x0 - A * u0 - C * v0, y0 - B * u0 - D * v0);
  c.drawImage(img, 0, 0);
  c.restore();
  if (f.shade !== 1) {
    c.fillStyle = f.shade < 1 ? `rgba(20, 16, 30, ${Math.min(0.8, 1 - f.shade)})` : `rgba(255, 246, 220, ${Math.min(0.5, f.shade - 1)})`;
    c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.lineTo(x2, y2); c.closePath(); c.fill();
  }
}

function drawSprites(c: Ctx, lab: LabView, out: Shown, s: { x: number; y: number; w: number; h: number }, cx: number, cy: number): void {
  const key = lab.pick.sprites;
  if (key.endsWith('/*')) {
    // a whole folder, laid out in rows; a click on one opens it
    const all = lab.catalogue.sprites.filter(e => `${e.group}/*` === key).flatMap(e => { const img = drawable(e.path); return img ? [{ e, img }] : []; });
    const gap = 6;
    const layout = (z: number): { rows: Array<typeof all>; height: number } => {
      let line: typeof all = [];
      const rows = [line];
      let x = 0, height = 0, tall = 0;
      for (const it of all) {
        if (x > 0 && x + it.img.width > (s.w - 16) / z) { line = []; rows.push(line); height += tall + gap; x = 0; tall = 0; }
        line.push(it); x += it.img.width + gap; tall = Math.max(tall, it.img.height);
      }
      return { rows, height: height + tall };
    };
    let z = lab.zoom || 4;
    while (!lab.zoom && z > 1 && layout(z).height > (s.h - 56) / z) z--;
    const { rows, height } = layout(z);
    drawBackground(c, lab, z, cx, cy);
    let y = Math.max(s.y + 40, cy - Math.round(height * z / 2));
    for (const r of rows) {
      const width = r.reduce((w, it) => w + it.img.width + gap, -gap), tall = Math.max(0, ...r.map(it => it.img.height));
      let x = cx - Math.round(width * z / 2);
      for (const it of r) {
        const d = it.img, p = d.pad, w = d.width * z, hh = d.height * z;
        c.drawImage(d.img, x - p * z, y + (tall * z - hh) - p * z, w + 2 * p * z, hh + 2 * p * z);
        out.tiles.push({ key: it.e.path, x, y, w, h: tall * z });
        x += w + gap * z;
      }
      y += (tall + gap) * z;
    }
    out.info = [`assets/${key.slice(0, -1)}`, `${all.length} sprites at ${z}x`];
    return;
  }
  const img = drawable(key);
  if (!img) { drawBackground(c, lab, 1, 0, 0); return; }
  const z = zoomFor(lab, img.width, img.height);
  const x = cx - Math.round(img.width * z / 2), y = cy - Math.round(img.height * z / 2);
  drawBackground(c, lab, z, x, y);
  c.drawImage(img.img, x - img.pad * z, y - img.pad * z, (img.width + 2 * img.pad) * z, (img.height + 2 * img.pad) * z);
  if (lab.grid) {
    c.fillStyle = 'rgba(255, 227, 122, 0.55)';
    for (let gx = 0; gx <= img.width; gx += lab.grid) c.fillRect(x + gx * z, y, 1, img.height * z);
    for (let gy = 0; gy <= img.height; gy += lab.grid) c.fillRect(x, y + gy * z, img.width * z, 1);
  }
  out.info = [`assets/${key}`, `${img.width} by ${img.height} px at ${z}x${img.pad ? ', inked' : ''}${lab.grid ? `, ${Math.floor(img.width / lab.grid)} by ${Math.floor(img.height / lab.grid)} cells of ${lab.grid}` : ''}`];
}

function drawAnim(c: Ctx, lab: LabView, out: Shown, cx: number, cy: number): void {
  const e = lab.catalogue.clips.find(x => `${x.json}#${x.clip}` === lab.pick.anims);
  const sheet = e && assetData<JsonObject>(e.json);
  if (!e || !sheet || typeof sheet.cell !== 'number') { drawBackground(c, lab, 1, 0, 0); return; }
  const size = sheet.cell;
  const dirs = lab.dir !== 'all' && e.dirs.includes(lab.dir) ? [lab.dir] : e.dirs;
  const cols = Math.min(4, dirs.length), rows = Math.ceil(dirs.length / cols), gapY = 10;
  const z = zoomFor(lab, cols * size, rows * (size + gapY));
  const x0 = cx - Math.round(cols * size * z / 2), y0 = cy - Math.round(rows * (size + gapY) * z / 2);
  drawBackground(c, lab, z, x0, y0);
  const foot = footOf(sheet);
  let shown = '';
  dirs.forEach((dir, i) => {
    const x = x0 + (i % cols) * size * z, y = y0 + Math.floor(i / cols) * (size + gapY) * z;
    const f = clipFrame(sheet, e.clip, dir, Math.floor(lab.t), STEP_HZ);
    const img = f && drawable(f.sheet);
    if (f && img) c.drawImage(img.img, f.sx + img.pad, f.sy + img.pad, f.size, f.size, x + f.pad * z, y + f.pad * z, f.size * z, f.size * z);
    if (f) shown = `frame ${f.frame + 1} of ${f.frames}`;
    if (lab.marks) {
      box(c, x, y, size * z, size * z);
      if (foot) {
        cross(c, x + foot.x * z, y + foot.y * z);
        // a monster's sheet also gets the two boxes the rules give every monster: its feet (yellow) and its hurt box (orange)
        if (e.json.startsWith('monsters/')) {
          const at = (b: { halfW: number; halfD: number }, color: string): void => {
            c.strokeStyle = color;
            c.strokeRect(x + (foot.x - b.halfW) * z + 0.5, y + (foot.y - b.halfD) * z + 0.5, b.halfW * 2 * z - 1, b.halfD * 2 * z - 1);
          };
          at(MONSTER_FEET, '#ffe37a'); at(MONSTER_BODY, '#ff7a3c');
        }
      }
    }
    out.notes.push({ text: dir, x: x + size * z / 2, y: y + size * z + 9 });
  });
  out.info = [`${e.name}  (assets/${e.json})`, `${shown} at ${fpsOf(lab)} fps, ${size}px cell at ${z}x${lab.paused ? ', paused' : ''}`];
}

function drawEffect(c: Ctx, lab: LabView, out: Shown, cx: number, cy: number): void {
  const name = lab.pick.fx;
  if (!isEffectName(name)) { drawBackground(c, lab, 1, 0, 0); return; }
  const d = EFFECTS[name], [anchorX, anchorY] = anchorOf(d);
  // leave room for the mage beside a small effect
  const z = zoomFor(lab, Math.max(d.frameWidth, 96), Math.max(d.frameHeight, 96));
  // the frame box is centred on the stage; (ax, ay) is where the anchor lands
  const ax = cx + Math.round((anchorX - d.frameWidth / 2) * z), ay = cy + Math.round((anchorY - d.frameHeight / 2) * z);
  drawBackground(c, lab, z, ax, ay);
  const cycle = d.loop ? fxSteps(name) : fxSteps(name) + GAP;
  const t = Math.floor(lab.t) % Math.max(1, cycle);
  const names = [name, ...[...lab.along].filter(isEffectName)];
  const layer = (which: string): void => {
    for (const n of names) {
      if (EFFECTS[n].layer !== which && !(which === 'front' && EFFECTS[n].layer !== 'behind')) continue;
      if (!EFFECTS[n].loop && t >= fxSteps(n)) continue; // played through: wait for the next round
      drawFrame(c, n, fxFrame({ name: n, t }), 0, 0, lab.flip, lab.angle * Math.PI / 180);
    }
  };
  c.save();
  c.translate(ax, ay);
  c.scale(z, z);
  layer('behind');
  if (lab.stand !== 'none') drawStandIn(c, lab);
  layer('front');
  c.restore();
  if (lab.marks) {
    if (!lab.angle) box(c, ax - (lab.flip ? d.frameWidth - anchorX : anchorX) * z, ay - anchorY * z, d.frameWidth * z, d.frameHeight * z);
    cross(c, ax, ay);
  }
  const shown = !d.loop && t >= fxSteps(name) ? 'between plays' : `frame ${fxFrame({ name, t }) + 1} of ${d.frames}`;
  out.info = [`${name}  (assets/${d.file})`, `${shown} at ${d.fps} fps, ${d.loop ? 'loops' : 'plays once'}, draws ${d.layer}, ${d.frameWidth} by ${d.frameHeight} px at ${z}x${lab.paused ? ', paused' : ''}`];
}

/** The mage standing where a caster or target would be: feet on the anchor, or staff tip on it. */
function drawStandIn(c: Ctx, lab: LabView): void {
  const e = lab.catalogue.clips.find(x => x.clip === 'idle') ?? lab.catalogue.clips[0];
  const sheet = e && assetData<JsonObject>(e.json);
  const f = sheet && clipFrame(sheet, e.clip, e.dirs.includes('south') ? 'south' : e.dirs[0] ?? 'south', 0, STEP_HZ);
  const foot = sheet && footOf(sheet);
  if (!f || !foot) return;
  const fx = lab.stand === 'staff' ? (lab.flip ? STAFF_X : -STAFF_X) : 0, fy = lab.stand === 'staff' ? STAFF_H : 0;
  cell(c, f.sheet, f.sx, f.sy, f.size, f.size, fx - foot.x + f.pad, fy - foot.y + f.pad);
}

function drawSound(lab: LabView, out: Shown): void {
  const e = lab.catalogue.sounds.find(x => x.name === lab.pick.sounds);
  out.info = e ? [e.name, e.files.map(f => `assets/${f}`).join(', ')] : ['No sounds yet'];
}
