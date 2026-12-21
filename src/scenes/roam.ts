// The full 3D look (an experiment): which stage is on, its camera, and the light of the hour. The world is the same
// one the HD stage shows, handed over by the same view (hdView.ts); this file says where the camera is and lets the
// player turn it, builds the land of the area he is in, and works out the sky and the sun.
//
// Looks only: the rules still know a flat map and eight ways to walk. With the camera turned, `steer` turns what the
// player pushes into the map's own ways. The numbers are Claude's picks.
import { propFigure, plantProp } from './figureProps';
import { Full3d, type Stage } from '../engine/full3d';
import type { Air, Land } from '../engine/land';
import { H, view } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { areaW, type Area, type Prop } from '../game/area';
import { MINE } from '../game/areas/mine';
import { tideLevel } from '../game/areas/sea';
import { hd, nightOf } from './hdView';
import { buildLand, seaPx, WATER_LEVEL, woodsRound } from './landBuild';
import { tapTarget } from './layout';
import { isIndoors } from './shadows';

type Rgb = readonly [number, number, number];

/** The views the camera button goes round: how steeply it looks down, how far off it stands, how wide it sees, and whether it swings round behind him as he walks. */
export const VIEWS = [
  { id: 'open', name: 'Open', pitch: 0.42, dist: 330, fov: 48, follow: false },
  { id: 'behind', name: 'Behind', pitch: 0.27, dist: 205, fov: 54, follow: true },
  { id: 'high', name: 'High', pitch: 0.92, dist: 430, fov: 40, follow: false },
] as const;
export type ViewId = typeof VIEWS[number]['id'];

const LIMITS = { pitch: [0.10, 1.35], dist: [110, 640] } as const;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
const smooth = (a: number, b: number, v: number): number => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The switch: today's stage and its canvas, kept while full 3D is on, and the full 3D stage, made the first time it is asked for. */
const flat: { stage: Stage | null; canvas: HTMLCanvasElement | null } = { stage: null, canvas: null };
let full: Full3d | null = null, on = false;
/** Is the world shown in full 3D now? */
export const roaming = (): Full3d | null => (on ? full : null);

/** Show the world in full 3D, or as the diorama. False if this device cannot. */
export function setRoaming(want: boolean): boolean {
  if (want === on) return true;
  if (!flat.canvas) { flat.stage = hd.stage; flat.canvas = hd.canvas; }
  if (want && !full) {
    const canvas = document.createElement('canvas');
    canvas.id = 'full3d'; canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;image-rendering:auto;visibility:hidden';
    full = Full3d.make(canvas);
    if (!full) return false;
    flat.canvas?.after(canvas);
    listen();
  }
  on = want;
  hd.canvas = on && full ? full.canvas : flat.canvas; hd.stage = on ? full : flat.stage;
  // main.ts shows and hides the canvas in use, so the one left behind is hidden here
  const idle = on ? flat.canvas : full?.canvas;
  if (idle) idle.style.visibility = 'hidden';
  // the window's shape is worked out again for the canvas now shown (main.ts)
  window.dispatchEvent(new Event('resize'));
  return true;
}

// ---------------------------------------------------------------- the camera
interface Lens { yaw: number; pitch: number; dist: number; fov: number }
const cam: Lens = { yaw: 0, pitch: VIEWS[0].pitch, dist: VIEWS[0].dist, fov: VIEWS[0].fov }, to: Lens = { ...cam };
let which: ViewId = 'open', handled = 0, busy = false, x = 0, y = 0, placed: string | null = null, hole = 0, arm = 0;

export const viewNow = (): ViewId => which;
export function setView3d(id: ViewId): void {
  const v = VIEWS.find(q => q.id === id) ?? VIEWS[0];
  which = v.id; to.pitch = v.pitch; to.dist = v.dist; to.fov = v.fov;
}
/** Turn and tilt the camera by so many radians, and move it nearer or further by a factor. */
export function turnCamera(yaw: number, pitch = 0, zoom = 1): void {
  to.yaw += yaw; to.pitch = clamp(to.pitch + pitch, ...LIMITS.pitch); to.dist = clamp(to.dist * zoom, ...LIMITS.dist); handled = 100;
}
/** Put the camera somewhere at once: for the dev script and pictures. */
export function placeCamera(yaw: number, pitch: number, dist: number, fov = 44): void { Object.assign(to, { yaw, pitch, dist, fov }); Object.assign(cam, to); handled = 1e9; arm = 0; }

/** Drags that turn the camera: any mouse button, or a finger on the right half that is not on a button. Two fingers pinch. */
const drags = new Map<number, { x: number; y: number }>();
function listen(): void {
  const el = document.getElementById('game');
  if (!el) return;
  const spread = (): number => { const [a, b] = [...drags.values()]; return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0; };
  el.addEventListener('pointerdown', e => {
    if (!on || busy) return;
    const r = el.getBoundingClientRect(), at = { x: (e.clientX - r.left) * view.w / r.width, y: (e.clientY - r.top) * H / r.height };
    if (e.pointerType === 'touch' && at.x < view.w / 2) return; // the walk stick's half
    if (tapTarget(at, { touch: touchActive() || e.pointerType === 'touch', clear: true })) return;
    drags.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  el.addEventListener('pointermove', e => {
    const d = drags.get(e.pointerId);
    if (!d || !on) return;
    const before = spread(), dx = e.clientX - d.x, dy = e.clientY - d.y, k = 3.4 / Math.max(320, el.getBoundingClientRect().height);
    d.x = e.clientX; d.y = e.clientY;
    if (before) { const now = spread(); if (now > 10) turnCamera(0, 0, before / now); } else turnCamera(-dx * k, dy * k * 0.7);
  });
  for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, e => { if (e instanceof PointerEvent) drags.delete(e.pointerId); });
  window.addEventListener('keydown', e => {
    if (!on || busy || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyV' && !e.repeat) setView3d(VIEWS[(VIEWS.findIndex(v => v.id === which) + 1) % VIEWS.length]?.id ?? 'open');
    if (e.code === 'Comma') turnCamera(-0.13); else if (e.code === 'Period') turnCamera(0.13);
    if (e.code === 'Equal') turnCamera(0, 0, 0.9); else if (e.code === 'Minus') turnCamera(0, 0, 1.1);
  });
}

/**
 * What he pushes (each of x and y -1, 0 or 1, as the screen has it), turned to the map by the camera. The map knows eight
 * ways, so between two of them it goes back and forth, step by step. `vx`, `vy` is how he really moves: what that still
 * owes to the way he pushes picks the next step, so that he comes out right on the whole.
 */
const owed = { x: 0, y: 0 };
export function steer(px: number, py: number, vx: number, vy: number): { x: number; y: number } {
  if (!on || (!px && !py)) { owed.x = owed.y = 0; return { x: px, y: py }; }
  const a = Math.atan2(py, px) - cam.yaw, ux = Math.cos(a), uy = Math.sin(a), speed = Math.hypot(vx, vy);
  if (speed > 0.3) { owed.x += ux - vx / speed; owed.y += uy - vy / speed; }
  const l = Math.hypot(owed.x, owed.y);
  if (l > 1.5) { owed.x *= 1.5 / l; owed.y *= 1.5 / l; }
  let best = { x: 0, y: 0 }, most = -Infinity;
  for (let i = 0; i < 8; i++) {
    const cx = Math.cos(i * Math.PI / 4), cy = Math.sin(i * Math.PI / 4), along = cx * (ux + owed.x) + cy * (uy + owed.y);
    // only the ways next to the one he pushes, and of those the one that makes up most of what is owed
    if (cx * ux + cy * uy > 0.7072 && along > most) { most = along; best = { x: Math.round(cx), y: Math.round(cy) }; }
  }
  return best;
}

/** Where a point of the map is on the screen, or, for one that is behind the camera or off to a side, somewhere past the screen's edge on that side. */
export function onScreen(px: number, py: number, up: number): { x: number; y: number } {
  const at = full?.project(px, py, up) ?? { x: 0, y: 0 };
  if (at.x >= 0 && at.x <= view.w && at.y >= 0 && at.y <= H) return at;
  const dx = px - x, dy = py - y, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), l = Math.hypot(dx, dy) || 1;
  return { x: view.w / 2 + (dx * c - dy * s) / l * view.w, y: H / 2 + (dx * s + dy * c) / l * view.w };
}

/** One step of the camera: `menu` is open (drags are the menu's), and how he moves. */
export function stepCamera(menu: boolean, vx: number, vy: number): void {
  busy = menu; if (menu) drags.clear();
  if (handled > 0) handled--;
  const v = VIEWS.find(q => q.id === which), speed = Math.hypot(vx, vy);
  if (v?.follow && !handled && speed > 0.4 && !menu) {
    // swing round behind him, less the more he comes toward the camera
    const want = Math.atan2(-vx, -vy), off = ((want - to.yaw) % (2 * Math.PI) + 3 * Math.PI) % (2 * Math.PI) - Math.PI;
    to.yaw += Math.sin(off) * 0.022;
  }
  const k = 0.16;
  cam.yaw += (to.yaw - cam.yaw) * k * 1.6; cam.pitch += (to.pitch - cam.pitch) * k; cam.dist += (to.dist - cam.dist) * k; cam.fov += (to.fov - cam.fov) * k;
}

// ---------------------------------------------------------------- the light of the hour
interface Hour { lit: Rgb; shade: Rgb; zenith: Rgb; horizon: Rgb; cloud: Rgb }
const HOURS: ReadonlyArray<readonly [number, Hour]> = [
  [5 * 60, { lit: [0.50, 0.56, 0.86], shade: [0.30, 0.33, 0.62], zenith: [0.13, 0.18, 0.42], horizon: [0.50, 0.44, 0.62], cloud: [0.52, 0.48, 0.68] }],
  [6 * 60, { lit: [1.02, 0.82, 0.68], shade: [0.62, 0.56, 0.80], zenith: [0.40, 0.55, 0.84], horizon: [1.0, 0.80, 0.68], cloud: [1.0, 0.88, 0.82] }],
  [8 * 60, { lit: [1.04, 1.02, 0.95], shade: [0.72, 0.76, 1.0], zenith: [0.25, 0.56, 0.91], horizon: [0.78, 0.91, 0.97], cloud: [1, 1, 1] }],
  [16.5 * 60, { lit: [1.05, 1.01, 0.92], shade: [0.72, 0.75, 0.99], zenith: [0.25, 0.54, 0.90], horizon: [0.80, 0.91, 0.95], cloud: [1, 1, 0.98] }],
  [18.7 * 60, { lit: [1.08, 0.75, 0.50], shade: [0.62, 0.52, 0.80], zenith: [0.36, 0.42, 0.76], horizon: [1.0, 0.70, 0.50], cloud: [1.0, 0.78, 0.66] }],
  [20 * 60, { lit: [0.74, 0.56, 0.72], shade: [0.42, 0.40, 0.70], zenith: [0.20, 0.23, 0.52], horizon: [0.70, 0.48, 0.58], cloud: [0.66, 0.52, 0.68] }],
  [21.5 * 60, { lit: [0.47, 0.55, 0.88], shade: [0.27, 0.31, 0.60], zenith: [0.07, 0.10, 0.28], horizon: [0.22, 0.27, 0.50], cloud: [0.30, 0.34, 0.56] }],
  [29 * 60, { lit: [0.44, 0.53, 0.88], shade: [0.25, 0.29, 0.58], zenith: [0.05, 0.08, 0.24], horizon: [0.17, 0.23, 0.46], cloud: [0.25, 0.30, 0.52] }],
];
const blend = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function hourAt(minutes: number): Hour {
  const m = minutes < 5 * 60 ? minutes + 1440 : minutes;
  for (let i = 0; i + 1 < HOURS.length; i++) {
    const a = HOURS[i], b = HOURS[i + 1];
    if (!a || !b || m > b[0]) continue;
    const k = smooth(a[0], b[0], m), p = a[1], q = b[1];
    return { lit: blend(p.lit, q.lit, k), shade: blend(p.shade, q.shade, k), zenith: blend(p.zenith, q.zenith, k), horizon: blend(p.horizon, q.horizon, k), cloud: blend(p.cloud, q.cloud, k) };
  }
  return (HOURS[HOURS.length - 1] ?? HOURS[0])?.[1] ?? { lit: [1, 1, 1], shade: [0.7, 0.7, 1], zenith: [0.3, 0.6, 0.9], horizon: [0.8, 0.9, 1], cloud: [1, 1, 1] };
}
/** Where the sun stands: up in the east at six, high in the south at one, down in the west at eight. The moon keeps to the south west. */
function sunAt(minutes: number): Rgb {
  const day = (minutes - 360) / 840, high = Math.sin(Math.PI * clamp(day, 0, 1));
  const sun: Rgb = [Math.cos(Math.PI * clamp(day, 0, 1)) * 0.9 - 0.12, 0.42 + 0.62 * high, 0.44], moon: Rgb = [-0.55, 0.85, 0.42];
  return minutes < 300 ? moon : minutes < 360 ? blend(moon, sun, smooth(300, 360, minutes)) : blend(sun, moon, smooth(1200, 1270, minutes));
}
function airOf(area: string, minutes: number): Air {
  if (isIndoors(area)) {
    const n = nightOf(minutes);
    return { sun: [-0.45, 0.9, 0.55], lit: [0.92 - 0.34 * n, 0.84 - 0.36 * n, 0.78 - 0.24 * n], shade: [0.62 - 0.26 * n, 0.55 - 0.24 * n, 0.68 - 0.18 * n], zenith: [0, 0, 0], horizon: [0, 0, 0], cloud: [0, 0, 0], haze: [2000, 4000], night: 0.55 + 0.3 * n, open: false, shadows: true, sea: -999 };
  }
  if (area === MINE) return { sun: [-0.4, 0.9, 0.5], lit: [0.44, 0.42, 0.58], shade: [0.26, 0.25, 0.42], zenith: [0, 0, 0], horizon: [0.05, 0.04, 0.09], cloud: [0, 0, 0], haze: [160, 620], night: 0.9, open: false, shadows: false, sea: WATER_LEVEL };
  const h = hourAt(minutes);
  return { ...h, sun: sunAt(minutes), haze: [520, 2300], night: nightOf(minutes), open: true, shadows: true, sea: area === 'beach' ? seaPx(tideLevel(minutes)) : WATER_LEVEL };
}

// ---------------------------------------------------------------- the land, and everything set for a frame
const lands = new Map<string, Land>();
/** What each area's land was built from: the mine lays its floors out anew. */
const from = new Map<string, Uint8Array>();
/** The woods beyond an area's edge, for the still scenery. */
export function plantWoods(s: Full3d, a: Area): void {
  woodsRound(a, landOf(a)).forEach((t, i) => { const f = propFigure(t.sprite); if (f) plantProp(s, f, { id: `far-${i}`, x: t.x, y: t.y }, 0, t.size); });
}
function landOf(a: Area): Land {
  const had = lands.get(a.id);
  if (had && (a.sea || from.get(a.id) === a.corners)) return had;
  const l = buildLand(a);
  lands.set(a.id, l); from.set(a.id, a.corners);
  return l;
}

/** Does something tall stand between the camera and him? */
function hidden(s: Full3d, props: readonly Prop[]): boolean {
  const dx = Math.sin(cam.yaw), dy = Math.cos(cam.yaw), rise = Math.tan(cam.pitch);
  for (const p of props) {
    if (!p.solid && p.h < 60) continue;
    const ax = p.x - x, ay = p.y - (p.solid ? p.solid.up / 2 : 0) - y, along = ax * dx + ay * dy;
    if (along < 6 || along > cam.dist) continue;
    const wide = Math.max(p.solid?.halfW ?? 0, p.w * 0.36) + 8;
    if (Math.abs(ax * dy - ay * dx) < wide && p.h * 0.95 > 16 + (along - wide * 0.5) * rise) return true;
  }
  // or a rise of the ground
  const g = s.heightAt(x, y);
  for (let d = 12; d < 160; d += 12) if (s.heightAt(x + dx * d, y + dy * d) > g + 12 + d * rise) return true;
  return false;
}

/** With a low camera, how far back it can stand before a building's wall comes between it and him; it comes in fast and goes back out slowly. */
function armFor(dist: number, props: readonly Prop[]): number {
  let room = dist;
  if (cam.pitch < 0.38) {
    const dx = Math.sin(cam.yaw), dy = Math.cos(cam.yaw), cp = Math.cos(cam.pitch), rise = Math.tan(cam.pitch);
    for (const p of props) {
      if (!p.solid || p.h < 80 || p.solid.halfW < 24) continue;
      // where the line from him to the camera comes under its eaves; if he stands under them himself, where it meets the wall
      const left = p.x - p.solid.halfW - x, right = p.x + p.solid.halfW - x, top = p.y - p.solid.up - y, foot = p.y + p.solid.down - y;
      const pad = left < 34 && right > -34 && top < 34 && foot > -34 ? 6 : 34;
      const across = (lo: number, hi: number, d: number): [number, number] => (Math.abs(d) > 1e-6 ? [Math.min(lo / d, hi / d), Math.max(lo / d, hi / d)] : lo <= 0 && hi >= 0 ? [-Infinity, Infinity] : [Infinity, Infinity]);
      const a = across(left - pad, right + pad, dx), b = across(top - pad, foot + pad, dy), into = Math.max(a[0], b[0]);
      if (into > Math.min(a[1], b[1]) || into < 0 || into * rise + 24 > p.h) continue;
      room = Math.min(room, into / cp);
    }
  }
  const want = Math.max(80, room) / dist;
  arm = arm ? arm + (want - arm) * (want < arm ? 0.5 : 0.05) : want;
  return dist * Math.min(1, arm);
}

/**
 * Set the stage for a frame, before the view begins it: the land under it, the light of the hour, and the camera on
 * `at` (whoever it follows). Gives the flat camera the view should reckon with: the screen centred on him.
 */
export function aimStage(s: Full3d, area: Area, at: { x: number; y: number }, kick: { x: number; y: number }, minutes: number, props: readonly Prop[]): { x: number; y: number } {
  const jump = placed !== area.id || Math.hypot(at.x - x, at.y - y) > 200;
  if (jump) { x = at.x; y = at.y; placed = area.id; hole = 0; if (!isFinite(cam.yaw)) cam.yaw = to.yaw = 0; }
  x += (at.x - x) * 0.35; y += (at.y - y) * 0.35;
  s.land(landOf(area), area.id === MINE);
  s.air = airOf(area.id, minutes);
  const room = isIndoors(area.id);
  s.room = room ? [32, 64, areaW(area) - 32, 264] : null;
  // a room is a doll's house: seen from the front, never from behind its back wall
  const yaw = room ? Math.max(-0.7, Math.min(0.7, Math.atan2(Math.sin(cam.yaw), Math.cos(cam.yaw)))) : cam.yaw;
  s.view = { x: x + kick.x, y: y + kick.y, h: 24, yaw, pitch: room ? Math.max(0.42, cam.pitch) : cam.pitch, dist: room ? Math.min(cam.dist, 330) : armFor(cam.dist, props), fov: cam.fov };
  hole += ((hidden(s, props) ? 1 : 0) - hole) * 0.18; s.window = hole < 0.03 ? 0 : hole;
  return { x: Math.round(x - view.w / 2), y: Math.round(y - H / 2) };
}
