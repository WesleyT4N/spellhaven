// The full 3D look (an experiment): which stage is on, its camera, and the light of the hour. The world is the same
// one the HD stage shows, handed over by the same view (hdView.ts); this file stands the camera, builds the land of the
// area he is in, and works out the sky and the sun.
//
// Looks only: the rules still know a flat map. The camera looks down from the south and never turns, as in the pixel
// look (Wes, 2026-12-21: "Can we keep it top down"), so up on the stick is up the map. The numbers are Claude's picks.
import { propFigure, plantProp } from './figureProps';
import { Full3d, type Stage } from '../engine/full3d';
import type { Air, Land } from '../engine/land';
import { H, view } from '../engine/gfx';
import { areaW, type Area, type Prop } from '../game/area';
import { MINE } from '../game/areas/mine';
import { tideLevel } from '../game/areas/sea';
import { hd, nightOf } from './hdView';
import { buildLand, seaPx, WATER_LEVEL, woodsRound } from './landBuild';
import { isIndoors } from './shadows';

type Rgb = readonly [number, number, number];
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
/** How steeply the camera looks down, how far off it stands and how wide it sees: at the mage's feet a map pixel is about one of the game's, as in the pixel look. */
const TOP = { yaw: 0, pitch: 0.79, dist: 1430, fov: 14 };
/** The room's walls stand close round him, so there it comes in. */
const ROOM_DIST = 0.72;
let cam = { ...TOP }, x = 0, y = 0, placed: string | null = null, hole = 0;
/** Stand the camera somewhere else: for the dev script and pictures. */
export function placeCamera(yaw: number, pitch: number, dist: number, fov = TOP.fov): void { cam = { yaw, pitch, dist, fov }; }

/** Where a point of the map is on the screen, or, for one that is behind the camera or off to a side, somewhere past the screen's edge on that side. */
export function onScreen(px: number, py: number, up: number): { x: number; y: number } {
  const at = full?.project(px, py, up) ?? { x: 0, y: 0 };
  if (at.x >= 0 && at.x <= view.w && at.y >= 0 && at.y <= H) return at;
  const dx = px - x, dy = py - y, c = Math.cos(cam.yaw), s = Math.sin(cam.yaw), l = Math.hypot(dx, dy) || 1;
  return { x: view.w / 2 + (dx * c - dy * s) / l * view.w, y: H / 2 + (dx * s + dy * c) / l * view.w };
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

/**
 * Set the stage for a frame, before the view begins it: the land under it, the light of the hour, and the camera on
 * `at` (whoever it follows). Gives the flat camera the view should reckon with: the screen centred on him.
 */
export function aimStage(s: Full3d, area: Area, at: { x: number; y: number }, kick: { x: number; y: number }, minutes: number, props: readonly Prop[]): { x: number; y: number } {
  const jump = placed !== area.id || Math.hypot(at.x - x, at.y - y) > 200;
  if (jump) { x = at.x; y = at.y; placed = area.id; hole = 0; }
  x += (at.x - x) * 0.35; y += (at.y - y) * 0.35;
  s.land(landOf(area), area.id === MINE);
  s.air = airOf(area.id, minutes);
  const room = isIndoors(area.id);
  s.room = room ? [32, 64, areaW(area) - 32, 264] : null;
  s.view = { x: x + kick.x, y: y + kick.y, h: 24, yaw: cam.yaw, pitch: cam.pitch, dist: cam.dist * (room ? ROOM_DIST : 1), fov: cam.fov };
  hole += ((hidden(s, props) ? 1 : 0) - hole) * 0.18; s.window = hole < 0.03 ? 0 : hole;
  return { x: Math.round(x - view.w / 2), y: Math.round(y - H / 2) };
}
