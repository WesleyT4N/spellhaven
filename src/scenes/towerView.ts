// How the tower's room looks beyond its props. The alchemy bench: broken until it is mended, then bubbling while a
// brew is on and glinting once the potion is ready. The fire in the fireplace. The windows, which show the sky for
// the time of day. (The room's light is the HD stage's: hdView.ts.) It reads the World and holds no state; the looping effect sheets keep time by the World's step count, so
// they are not in the play scene's list of effects. The colours and strengths are Claude's picks.
import { cell, type Ctx } from '../engine/gfx';
import { BENCH_USE, canBrew } from '../game/alchemy';
import type { Face, Prop } from '../game/area';
import { WINDOWS } from '../game/areas/tower';
import { fxFrame } from '../game/fx';
import type { World } from '../game/world';
import { areaHere } from '../game/here';
import { drawFrame } from './worldFx';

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

/** Over the bench, in map pixels: steam and bubbles while it brews, a sparkle when the potion is ready. */
export function drawBench(c: Ctx, world: World, props: readonly Prop[] = areaHere(world).props): void {
  const brew = world.tower.brew;
  if (!brew) return;
  const bench = props.find(p => p.use === BENCH_USE);
  if (!bench) return;
  const name = brew.ready ? 'brew-ready' : 'brew-bubbles', at = CAULDRON_TURNED[bench.face ?? 's'] ?? CAULDRON;
  drawFrame(c, name, fxFrame({ name, t: world.step }), bench.x + at.x, bench.y + at.y);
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
