// What every menu does the same way: the dark wash behind it, a column of buttons worked by key or by tap (the
// title screen, pause, the bed's question), a list worked with up and down, closing on a tap outside, and the hint
// that says how to leave. A menu keeps only what is its own.
import { H, view, type Ctx } from '../engine/gfx';
import { touchActive } from '../engine/input';
import type { UiInput } from './controls';
import { hintFor, type ActionId } from './settings';
import { inRect, label, panel, type Rect } from './ui';

/** The dark wash a menu lays over the game behind it. */
export function dim(c: Ctx): void {
  c.fillStyle = 'rgba(0, 0, 0, 0.45)';
  c.fillRect(0, 0, view.w, H);
}

/** Up and down through a list of n rows, stopping at each end. Returns the row now chosen. */
export function listMove(ui: UiInput, selected: number, n: number): number {
  if (ui.up && selected > 0) selected--;
  if (ui.down && selected < n - 1) selected++;
  return selected;
}

/** This step's tap or click landed outside the menu's box: every menu with a box closes on it. */
export const tappedOutside = (ui: UiInput, box: Rect): boolean => ui.tap !== null && !inRect(ui.tap, box);

/** A hint that only makes sense with a keyboard ("C: switch"): empty while touch controls are on screen. */
export const keysOnly = (hint: string): string => (touchActive() ? '' : hint);

/** The corner mark on a line of talk or story that waits to go on: its key, or "Tap" with touch controls on screen. */
export const nextHint = (): string => (touchActive() ? 'Tap' : hintFor('interact'));

/**
 * How to leave a menu, for its hint line: "Esc: close", or "Esc or B: close" for a menu its own key also shuts.
 * With touch controls on screen there is no Esc, so it says to tap outside. Menus ask here and never ask which
 * input is in use themselves.
 */
export function closeHint(key?: ActionId, verb = 'close'): string {
  if (touchActive()) return `Tap outside: ${verb}`;
  return key ? `Esc or ${hintFor(key)}: ${verb}` : `Esc: ${verb}`;
}

/** One step of input for a list of buttons. Returns the index of the button that was chosen, or null. */
export function menuInput(state: { index: number }, ui: UiInput, rects: Rect[]): number | null {
  if (ui.up) state.index = (state.index + rects.length - 1) % rects.length;
  if (ui.down) state.index = (state.index + 1) % rects.length;
  const tap = ui.tap;
  if (tap) {
    const i = rects.findIndex(r => inRect(tap, r));
    if (i >= 0) { state.index = i; return i; }
    return null;
  }
  return ui.confirm ? state.index : null;
}

/** The buttons' sprites: the selected one is the primary button. */
export function drawButtons(c: Ctx, rects: Rect[], index: number): void {
  rects.forEach((r, i) => panel(c, i === index ? 'button_primary' : 'button_secondary', r));
}

export function drawButtonText(c: Ctx, rects: Rect[], labels: string[], index: number): void {
  rects.forEach((r, i) => label(c, labels[i] ?? '', r.x + r.w / 2, r.y + r.h / 2 + 5, { align: 'center', color: i === index ? 'cream' : 'text' }));
}
