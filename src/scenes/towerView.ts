// How the tower's room looks beyond its props. The alchemy bench: broken until it is mended, then bubbling while a
// brew is on and glinting once the potion is ready. The fire in the fireplace. The windows, which show the sky for
// the time of day. And the room's light: plain by day, dimmer and bluer as night comes, with the fire's warm glow
// over it. It reads the World and holds no state; the looping effect sheets keep time by the World's step count, so
// they are not in the play scene's list of effects. The colours and strengths are Claude's picks.
import { cell, H, view, type Ctx } from '../engine/gfx';
import { BENCH_USE, canBrew } from '../game/alchemy';
import type { Prop } from '../game/area';
import { areaOf } from '../game/areas';
import { FIREPLACE, ROOM, WINDOWS } from '../game/areas/tower';
import { fxFrame } from '../game/fx';
import type { World } from '../game/world';
import { skyColour } from './day';
import { drawFrame } from './worldFx';

/** The bench's sprite for the state it is in. */
export const benchSprite = (world: World): string => canBrew(world) ? 'props/bench.png' : 'props/bench-broken.png';

/** Where the cauldron sits on the bench sprite, measured from the bench's base point. */
export const CAULDRON = { x: -14, y: -42 };

/** Over the bench, in map pixels: steam and bubbles while it brews, a sparkle when the potion is ready. */
export function drawBench(c: Ctx, world: World): void {
  const brew = world.tower.brew;
  if (!brew) return;
  const bench = areaOf(world.mage.area).props.find(p => p.use === BENCH_USE);
  if (!bench) return;
  const name = brew.ready ? 'brew-ready' : 'brew-bubbles';
  drawFrame(c, name, fxFrame({ name, t: world.step }), bench.x + CAULDRON.x, bench.y + CAULDRON.y);
}

const WINDOW = 'props/tower-window.png', WINDOW_W = 32, WINDOW_H = 48;
/** The pictures in the window's sheet, left to right. */
export const WINDOW_FRAMES = ['dawn', 'day', 'dusk', 'night'] as const;
/** When each picture is the whole of what the window shows, in minutes of the day. Between two of them it fades. The hours are day.ts's. */
const WINDOW_AT: Array<[minutes: number, frame: number]> = [[6 * 60, 0], [7.5 * 60, 1], [17 * 60, 1], [19 * 60, 2], [21 * 60, 3]];

/** What the windows show at a time of day: one picture, with the next one over it at `k` (0 to 1). */
export function windowMix(minutes: number): { from: number; to: number; k: number } {
  if (minutes <= WINDOW_AT[0][0]) return { from: WINDOW_AT[0][1], to: WINDOW_AT[0][1], k: 0 };
  for (let i = 1; i < WINDOW_AT.length; i++) {
    const [t0, f0] = WINDOW_AT[i - 1], [t1, f1] = WINDOW_AT[i];
    if (minutes <= t1) return { from: f0, to: f1, k: f0 === f1 ? 0 : (minutes - t0) / (t1 - t0) };
  }
  const last = WINDOW_AT[WINDOW_AT.length - 1][1];
  return { from: last, to: last, k: 0 };
}

/** The windows on the back wall, in map pixels. */
function drawWindows(c: Ctx, world: World): void {
  const { from, to, k } = windowMix(world.time.minutes);
  for (const at of WINDOWS) {
    cell(c, WINDOW, from * WINDOW_W, 0, WINDOW_W, WINDOW_H, at.x, at.y);
    if (k <= 0) continue;
    c.save();
    c.globalAlpha = k;
    cell(c, WINDOW, to * WINDOW_W, 0, WINDOW_W, WINDOW_H, at.x, at.y);
    c.restore();
  }
}

/** What the room draws right over one of its props, so it keeps that prop's place in the draw order: the windows on the room's wall, the fire in the fireplace. */
export function drawOnProp(c: Ctx, world: World, p: Prop, area = world.mage.area): void {
  if (area !== 'tower') return;
  if (p.id === 'room') drawWindows(c, world);
  else if (p.id === 'fireplace') drawFrame(c, 'hearth-fire', fxFrame({ name: 'hearth-fire', t: world.step }), p.x, p.y);
}

type Rgb = [number, number, number];
/** How tall the back wall is drawn, as in scripts/tower.py. */
const WALL_H = 64;
/** How far the room follows the sky's colour outside. The room never gets as dark as the town. */
const ROOM_FOLLOWS = 0.6;
/** The colour the room is multiplied by: the sky's, most of the way back to white. */
export const roomTint = (minutes: number): Rgb => skyColour(minutes).map(v => Math.round(255 - (255 - v) * ROOM_FOLLOWS)) as Rgb;
/** How strong the fire's glow is, 0 to 1: faint in daylight, strongest in the dark. */
export const fireGlow = (minutes: number): number => { const [r] = roomTint(minutes); return 0.12 + 0.3 * Math.min(1, (255 - r) / 100); };

/** The room's light, over the finished room and under the HUD: the tint for the hour, then the fire's glow, which swells and sinks slowly. */
export function drawRoomLight(c: Ctx, world: World, cam: { x: number; y: number }): void {
  const [r, g, b] = roomTint(world.time.minutes);
  c.save();
  if (r !== 255 || g !== 255 || b !== 255) {
    c.globalCompositeOperation = 'multiply';
    c.fillStyle = `rgb(${r}, ${g}, ${b})`;
    c.fillRect(0, 0, view.w, H);
  }
  const t = world.step, glow = fireGlow(world.time.minutes) * (1 + 0.07 * Math.sin(t / 19) + 0.04 * Math.sin(t / 7.3));
  const x = FIREPLACE.x - cam.x, y = FIREPLACE.y - 14 - cam.y, reach = 150;
  const light = c.createRadialGradient(x, y, 4, x, y, reach);
  light.addColorStop(0, `rgba(255, 176, 90, ${glow})`);
  light.addColorStop(0.45, `rgba(255, 140, 64, ${glow * 0.45})`);
  light.addColorStop(1, 'rgba(255, 120, 50, 0)');
  // the glow stays inside the room: its floor, and the wall standing behind it
  c.beginPath();
  c.arc(ROOM.cx - cam.x, ROOM.cy - cam.y, ROOM.r + 1, 0, Math.PI * 2);
  c.arc(ROOM.cx - cam.x, ROOM.cy - WALL_H - cam.y, ROOM.r + 1, 0, Math.PI * 2);
  c.rect(ROOM.cx - ROOM.r - 1 - cam.x, ROOM.cy - WALL_H - cam.y, ROOM.r * 2 + 2, WALL_H);
  c.clip();
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = light;
  c.fillRect(x - reach, y - reach, reach * 2, reach * 2);
  c.restore();
}
