// A column of buttons worked by key or by tap, shared by the title screen and the overlays that offer a choice.
import type { Ctx } from '../engine/gfx';
import type { UiInput } from './controls';
import { inRect, label, panel, type Rect } from './ui';

/** One step of input for a list of buttons. Returns the index of the button that was chosen, or null. */
export function menuInput(state: { index: number }, ui: UiInput, rects: Rect[]): number | null {
  if (ui.up) state.index = (state.index + rects.length - 1) % rects.length;
  if (ui.down) state.index = (state.index + 1) % rects.length;
  if (ui.tap) {
    const i = rects.findIndex(r => inRect(ui.tap!, r));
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
  rects.forEach((r, i) => label(c, labels[i], r.x + r.w / 2, r.y + r.h / 2 + 5, { align: 'center', color: i === index ? 'cream' : 'text' }));
}
