// How the time of day looks: the colour the world is tinted and the clock in the corner of the HUD. Both read
// world.time and hold no state. The colours are Claude's pick, not final art direction.
import { H, view, type Ctx } from '../engine/gfx';
import { clockText, DAY_END, phaseOf } from '../game/time';
import { touchActive } from '../engine/input';
import type { World } from '../game/world';
import { icon, label, panel } from './ui';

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
  if (minutes <= SKY[0][0]) return SKY[0][1];
  for (let i = 1; i < SKY.length; i++) {
    const [t1, c1] = SKY[i], [t0, c0] = SKY[i - 1];
    if (minutes <= t1) { const k = (minutes - t0) / (t1 - t0); return [0, 1, 2].map(j => Math.round(c0[j] + (c1[j] - c0[j]) * k)) as Rgb; }
  }
  return SKY[SKY.length - 1][1];
}

/** Tint everything drawn so far (the world, not the HUD) for the time of day. */
export function drawDaylight(c: Ctx, minutes: number): void {
  const [r, g, b] = skyColour(minutes);
  if (r === 255 && g === 255 && b === 255) return;
  c.save();
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = `rgb(${r}, ${g}, ${b})`;
  c.fillRect(0, 0, view.w, H);
  c.restore();
}

/** The clock sits top right, under the touch menu buttons when they are on screen. */
const box = (): { x: number; y: number; w: number; h: number } => ({ x: view.w - 8 - 96, y: touchActive() ? 44 : 8, w: 96, h: 42 });
/** Where the clock panel ends, for what the HUD lists under it. */
export const clockBottom = (): number => { const b = box(); return b.y + b.h; };

/** The clock panel, top right. */
export function drawClock(c: Ctx, world: World): void {
  const b = box();
  panel(c, 'panel_parchment', b);
  if (phaseOf(world.time.minutes) === 'night') icon(c, 'icon_moon', b.x + 10, b.y + 22);
}

export function drawClockText(c: Ctx, world: World): void {
  const b = box(), t = world.time;
  label(c, `Day ${t.day}`, b.x + b.w / 2, b.y + 19, { align: 'center' });
  // the last hour before 1 AM is written in red: bed, or pass out
  label(c, clockText(t.minutes, 10), b.x + b.w / 2 + (phaseOf(t.minutes) === 'night' ? 6 : 0), b.y + 34,
    { align: 'center', color: t.minutes >= DAY_END - 60 ? 'hp' : 'text_muted' });
}
