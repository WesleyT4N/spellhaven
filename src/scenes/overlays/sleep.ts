// The question at the bed: sleep until morning, or stay up. Opened by the play scene when the mage uses a bed.
import { H, view, type Ctx } from '../../engine/gfx';
import { clockText } from '../../game/time';
import type { UiInput } from '../controls';
import { dim, drawButtons, drawButtonText, menuInput } from '../menu';
import { label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

export class SleepOverlay implements Overlay {
  private menu = { index: 0 };
  /** `onSleep` is called if the player chooses to sleep. With `rest`, the bed offers lying down until dusk instead (a defense day). */
  constructor(private minutes: number, private onSleep: () => void, private rest = false) {}

  private box(): Rect { return { x: Math.round(view.w / 2) - 110, y: H / 2 - 70, w: 220, h: 140 }; }
  private buttons(): Rect[] { const b = this.box(); return [0, 1].map(i => ({ x: b.x + 35, y: b.y + 62 + i * 34, w: 150, h: 28 })); }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const chosen = menuInput(this.menu, ui, this.buttons());
    if (chosen === null) return;
    if (chosen === 0) this.onSleep();
    return 'close';
  }

  draw(c: Ctx): void {
    dim(c);
    panel(c, 'panel_parchment', this.box());
    drawButtons(c, this.buttons(), this.menu.index);
  }

  drawText(c: Ctx): void {
    const b = this.box();
    label(c, this.rest ? 'Lie down?' : 'Go to bed?', b.x + b.w / 2, b.y + 32, { size: 32, align: 'center' });
    label(c, `It is ${clockText(this.minutes, 10)}.`, b.x + b.w / 2, b.y + 50, { align: 'center', color: 'text_muted' });
    drawButtonText(c, this.buttons(), [this.rest ? 'Rest until 6 PM' : 'Sleep until morning', 'Stay up'], this.menu.index);
  }
}
