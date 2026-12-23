// How a menu's highlight moves: the piece that marks the selected item (the select ring, the primary button)
// pops when it lands on a new item, with a short flash, and dips when the item is chosen. ui.ts asks here each
// time it draws a highlight piece, so every menu gets the same motion without knowing about it.
//
// Nothing here draws or reads a clock: main.ts hands in the time once a frame, so tests/menuFeel.ts runs it in Node.

/** Pixels the highlight grows on each side, for each 60th of a second since it landed: out, back, a little in, settled. */
export const POP = [3, 3, 2, 2, 1, 1, 0, -1, -1, 0];
/** And since its item was chosen: in, then back with a small overshoot. */
export const PRESS = [-2, -2, -2, -1, 0, 1, 1, 0];
/** How bright the flash over a highlight that just landed is, for each 60th of a second. */
export const FLASH = [0.5, 0.4, 0.3, 0.2, 0.1];
const TICK_MS = 1000 / 60;

interface Seen { born: number; frame: number }
let frame = 0, now = 0, pressed = -Infinity;
let seen = new Map<string, Seen>();

/** A new frame is about to be drawn, at this time in milliseconds. Highlights not drawn last frame are forgotten. */
export function feelFrame(ms: number): void {
  for (const [key, s] of seen) if (s.frame < frame) seen.delete(key);
  frame++;
  now = ms;
}

/** The item under the highlight was chosen: every highlight on screen dips. */
export function feelPress(): void { pressed = now; }

/**
 * Hold every highlight at rest (true) or let it move again. The dev build holds them while its clock is stopped, so
 * a picture taken by a script shows the menu as it settles and not some moment of a pop that the real clock picked.
 */
let still = false;
export function feelStill(on: boolean): void { still = on; }

/** How far along something is that a menu started at `born` (a time from feelNow) and that takes `ms`: 0 to 1, and 1 at once while menus are held still. */
export const feelThrough = (born: number, ms: number): number => (still ? 1 : Math.max(0, Math.min(1, (now - born) / ms)));
export const feelNow = (): number => now;

/** Forget everything (tests). */
export function feelReset(): void { frame = 0; now = 0; pressed = -Infinity; seen = new Map(); still = false; }

/**
 * A highlight piece is being drawn at this place (a key made of its name and rectangle). Returns how far to grow
 * it on each side, in whole pixels, and how bright a flash to put over it (0 for none). A highlight that was not
 * there on the frame before has just landed, so it pops.
 */
export function feelHighlight(key: string): { grow: number; flash: number } {
  let s = seen.get(key);
  if (!s) { s = { born: now, frame }; seen.set(key, s); }
  s.frame = frame;
  if (still) return { grow: 0, flash: 0 };
  // a hair is added so a frame that is exactly a tick later counts as one, whatever the rounding of the clock
  const age = Math.floor((now - s.born) / TICK_MS + 0.001), since = Math.floor((now - pressed) / TICK_MS + 0.001);
  return { grow: (POP[age] ?? 0) + (PRESS[since] ?? 0), flash: FLASH[age] ?? 0 };
}
