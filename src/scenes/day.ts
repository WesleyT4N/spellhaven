// How the time of day looks: the colour the world is tinted and the clock in the corner of the HUD. Both read
// world.time and hold no state. The colours are Claude's pick, not final art direction.
import { view, type Ctx } from '../engine/gfx';
import { clockText, DAY_END, phaseOf } from '../game/calendar';
import { touchActive } from '../engine/input';
import type { World } from '../game/world';
import { hudPart } from './hudParts';
import { icon, label, panel } from './ui';
import { DEFENSE, minutesToNight } from '../game/defense';
import { must } from '../must';

type Rgb = [number, number, number];
/** The colour the world is multiplied by through the day. White changes nothing. */
const SKY: Array<[minutes: number, colour: Rgb]> = [
  [6 * 60, [255, 214, 178]],   // dawn, warm
  [7.5 * 60, [255, 255, 255]],
  [17 * 60, [255, 255, 255]],
  [19 * 60, [255, 190, 140]],  // sunset
  [21 * 60, [128, 132, 196]],  // dusk
  [23 * 60, [84, 96, 170]],    // night
  [DAY_END, [70, 80, 156]],
];

/** The tint for a time of day, blended between the hours listed above. */
export function skyColour(minutes: number): Rgb {
  let [t0, c0] = must(SKY[0], 'the first sky colour');
  if (minutes <= t0) return c0;
  for (const [t1, c1] of SKY.slice(1)) {
    if (minutes <= t1) {
      const k = (minutes - t0) / (t1 - t0), mix = (j: 0 | 1 | 2): number => Math.round(c0[j] + (c1[j] - c0[j]) * k);
      return [mix(0), mix(1), mix(2)];
    }
    [t0, c0] = [t1, c1];
  }
  return c0;
}

/** The clock sits top right, under the touch menu buttons when they are on screen. */
export const clockBox = (): { x: number; y: number; w: number; h: number } => ({ x: view.w - 8 - 96, y: touchActive() ? 44 : 8, w: 96, h: 42 });
/** Where the clock panel ends, for what the HUD lists under it. */
export const clockBottom = (): number => { const b = clockBox(); return b.y + b.h; };

/** The clock panel, top right. */
export function drawClock(c: Ctx, world: World): void {
  const b = clockBox();
  hudPart('clock');
  panel(c, 'panel_parchment', b);
  if (phaseOf(world.time.minutes) === 'night') icon(c, 'icon_moon', b.x + 10, b.y + 22);
  // a skull by the day the monsters come, until they do
  if (minutesToNight(world) !== null) icon(c, 'icon_boss', b.x + 12, b.y + 9);
}

export function drawClockText(c: Ctx, world: World): void {
  const b = clockBox(), t = world.time, raid = minutesToNight(world) !== null;
  hudPart('clock');
  label(c, `Day ${t.day}`, b.x + b.w / 2 + (raid ? 7 : 0), b.y + 19, { align: 'center' });
  // written in red: the last hour before 1 AM (bed, or pass out), and on a raid's day from the inn's bell until the monsters come
  label(c, clockText(t.minutes, 10), b.x + b.w / 2 + (phaseOf(t.minutes) === 'night' ? 6 : 0), b.y + 34,
    { align: 'center', color: t.minutes >= DAY_END - 60 || (raid && t.minutes >= DEFENSE.bell) ? 'hp' : 'text_muted' });
}
