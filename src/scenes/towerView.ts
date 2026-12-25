// How the tower's room looks beyond its props. The alchemy bench: broken until it is mended, then bubbling while a
// brew is on and glinting once the potion is ready. The windows, which show the sky for the time of day. (The room's
// light is the HD stage's: hdView.ts; the fire in the fireplace is toon particles, held by worldLooks.ts with the other
// props' fires.) It reads the World and holds no state. The colours and strengths are Claude's picks.
import { cell, type Ctx } from '../engine/gfx';
import { BENCH_USE, canBrew } from '../game/alchemy';
import type { Face, Prop } from '../game/area';
import { floorOpen, HOME_FLOOR } from '../game/areas/floors';
import { WINDOWS } from '../game/areas/tower';
import { WORK_WINDOWS, WORKSHOP } from '../game/areas/workshop';
import { TOP_WINDOWS, TOWER_TOP } from '../game/areas/towerTop';
import type { SkyId } from '../game/data/skies';
import { weatherNow } from '../game/sky';
import type { World } from '../game/world';
import { areaHere } from '../game/here';
import type { ParticleFx } from './particleFx';

/** The bench's sprite for the state it is in. */
export const benchSprite = (world: World, bench?: Prop): string => {
  if (canBrew(world)) return bench?.sprite ?? 'props/bench.png';
  // unmended, it has a broken picture for each way it can face (scripts/tower.py)
  const face = bench?.face ?? 's';
  return face === 's' ? 'props/bench-broken.png' : `props/bench-broken-${face}.png`;
};

/** Where the cauldron sits on the bench sprite, measured from the bench's base point. */
export const CAULDRON = { x: -14, y: -42 };
/** The same for a bench that has been turned (furniture.ts), by the way it faces. Read off the turned sprites. */
const CAULDRON_TURNED: Partial<Record<Face, { x: number; y: number }>> = { e: { x: -1, y: -41 }, n: { x: 15, y: -40 }, w: { x: 0, y: -50 } };

/** Over the bench's cauldron, as toon particles: steam and bubbles while it brews, a sparkle when the potion is ready. */
export function brewFx(parts: ParticleFx, world: World, props: readonly Prop[] = areaHere(world).props): void {
  const brew = world.tower.brew;
  if (!brew) return;
  const bench = props.find(p => p.use === BENCH_USE);
  if (!bench) return;
  // the cauldron's mouth is measured on the sprite, so it is that far up the bench's card: as high as it is north
  const at = CAULDRON_TURNED[bench.face ?? 's'] ?? CAULDRON;
  parts.hold('brew', brew.ready ? 'brew-ready' : 'brew-bubbles', bench.x + at.x, bench.y, -at.y);
}

const WINDOW = 'props/tower-window.png', WINDOW_W = 32, WINDOW_H = 48;
/** The pictures in the window's sheet, left to right. */
export const WINDOW_FRAMES = ['dawn', 'day', 'dusk', 'night'] as const;
/** When each picture is the whole of what the window shows, in minutes of the day. Between two of them it fades. The hours are day.ts's. */
const WINDOW_AT: Array<[minutes: number, frame: number]> = [[6 * 60, 0], [7.5 * 60, 1], [17 * 60, 1], [19 * 60, 2], [21 * 60, 3]];

/** What the windows show at a time of day: one picture, with the next one over it at `k` (0 to 1). */
export function windowMix(minutes: number): { from: number; to: number; k: number } {
  let before: [minutes: number, frame: number] | undefined;
  for (const [t1, f1] of WINDOW_AT) {
    if (minutes <= t1) {
      if (!before) return { from: f1, to: f1, k: 0 };
      const [t0, f0] = before;
      return { from: f0, to: f1, k: f0 === f1 ? 0 : (minutes - t0) / (t1 - t0) };
    }
    before = [t1, f1];
  }
  const last = before?.[1] ?? 0;
  return { from: last, to: last, k: 0 };
}

/** The hole in the ruin's back wall, and the sky seen through it, in the windows' order (scripts/raisingart.py). */
const RUIN_SKY = 'props/tower-ruin-sky.png', RUIN_HOLE = { x: 46, y: 5, w: 76, h: 52 };
/** The home's windows, or the workshop's, on the back wall. */
function drawWindows(c: Ctx, world: World, windows: ReadonlyArray<{ x: number; y: number }>): void {
  const { from, to, k } = windowMix(world.time.minutes), ruin = !floorOpen(world, HOME_FLOOR);
  if (ruin) {
    // the ruin has a hole in its wall where the window on the left will be: the sky itself, by the same hours
    const { x, y, w, h } = RUIN_HOLE;
    cell(c, RUIN_SKY, from * w, 0, w, h, x, y);
    if (k > 0) { c.save(); c.globalAlpha = k; cell(c, RUIN_SKY, to * w, 0, w, h, x, y); c.restore(); }
  }
  for (const at of ruin ? windows.slice(1) : windows) {
    cell(c, WINDOW, from * WINDOW_W, 0, WINDOW_W, WINDOW_H, at.x, at.y);
    if (k <= 0) continue;
    c.save();
    c.globalAlpha = k;
    cell(c, WINDOW, to * WINDOW_W, 0, WINDOW_W, WINDOW_H, at.x, at.y);
    c.restore();
  }
}

const TOP_WINDOW = 'props/tower-top-window.png', TOP_RAIN = 'props/tower-top-rain.png', TOP_W = 200, TOP_H = 56;
/** The row of the top floor's window sheet each sky is on. */
export const SKY_ROWS = ['clear', 'rain', 'fog', 'storm'] as const satisfies readonly SkyId[];
/** Frames of the rain on the panes, and steps each is shown: a storm's runs faster. */
export const RAIN_FRAMES = 4;
const RAIN_STEPS = { rain: 6, storm: 4 } as const;

/** The top floor's tall windows: the hills and the sea at this hour, under today's sky. */
function drawTopWindows(c: Ctx, world: World): void {
  const { from, to, k } = windowMix(world.time.minutes), sky = weatherNow(world), row = SKY_ROWS.indexOf(sky) * TOP_H, { x, y } = TOP_WINDOWS;
  cell(c, TOP_WINDOW, from * TOP_W, row, TOP_W, TOP_H, x, y);
  if (k > 0) {
    c.save();
    c.globalAlpha = k;
    cell(c, TOP_WINDOW, to * TOP_W, row, TOP_W, TOP_H, x, y);
    c.restore();
  }
  if (sky === 'rain' || sky === 'storm') cell(c, TOP_RAIN, Math.floor(world.step / RAIN_STEPS[sky]) % RAIN_FRAMES * TOP_W, 0, TOP_W, TOP_H, x, y);
}

/** Where daylight comes into a room, in map pixels across: under each of its windows, and how much of it today's sky lets through. */
export function daylight(world: World): { at: readonly number[]; wide: number; k: number } {
  // (more of it comes in where the wall is down, and there is no fire to help it)
  if (world.mage.area !== TOWER_TOP && !floorOpen(world, HOME_FLOOR)) return { at: [RUIN_HOLE.x + RUIN_HOLE.w / 2, 204], wide: 170, k: 0.8 };
  if (world.mage.area !== TOWER_TOP) return { at: (world.mage.area === WORKSHOP ? WORK_WINDOWS : WINDOWS).map(w => w.x + 16), wide: 96, k: 1 };
  const sky = weatherNow(world);
  return { at: [32, 100, 168].map(x => TOP_WINDOWS.x + x), wide: 120, k: sky === 'clear' ? 1.15 : sky === 'fog' ? 0.95 : sky === 'rain' ? 0.75 : 0.55 };
}

/** What the room draws right over one of its props, so it keeps that prop's place in the draw order: the windows on the room's wall. */
export function drawOnProp(c: Ctx, world: World, p: Prop, area = world.mage.area): void {
  if (p.id !== 'room') return;
  if (area === HOME_FLOOR) drawWindows(c, world, WINDOWS);
  else if (area === WORKSHOP) drawWindows(c, world, WORK_WINDOWS);
  else if (area === TOWER_TOP) drawTopWindows(c, world);
}
