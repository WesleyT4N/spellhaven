// The pause menu: the first overlay, and the pattern for the others. It works by key and by tap. Leaving the
// game from here saves it.
import { H, view, type Ctx } from '../../engine/gfx';
import type { UiInput } from '../controls';
import { drawButtons, drawButtonText, menuInput } from '../menu';
import { label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

export class PauseOverlay implements Overlay {
  private menu = { index: 0 };
  /** `onQuit` is called when the player chooses to save and leave. */
  constructor(private onQuit: () => void = () => {}) {}

  private box(): Rect { return { x: Math.round(view.w / 2) - 90, y: H / 2 - 52, w: 180, h: 138 }; }
  private buttons(): Rect[] { const b = this.box(); return [0, 1].map(i => ({ x: b.x + 25, y: b.y + 58 + i * 34, w: 130, h: 28 })); }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const chosen = menuInput(this.menu, ui, this.buttons());
    if (chosen === null) return;
    if (chosen === 1) this.onQuit();
    return 'close';
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(0, 0, view.w, H);
    panel(c, 'panel_parchment', this.box());
    drawButtons(c, this.buttons(), this.menu.index);
  }

  drawText(c: Ctx): void {
    const b = this.box();
    label(c, 'Paused', b.x + b.w / 2, b.y + 36, { size: 32, align: 'center' });
    drawButtonText(c, this.buttons(), ['Back to the game', 'Save and quit'], this.menu.index);
  }
}
