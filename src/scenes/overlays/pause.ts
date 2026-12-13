// The pause menu: the first overlay, and the pattern for the others. It works by key and by tap.
import { H, view, type Ctx } from '../../engine/gfx';
import type { UiInput } from '../controls';
import { inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

export class PauseOverlay implements Overlay {
  private box(): Rect { return { x: Math.round(view.w / 2) - 90, y: H / 2 - 52, w: 180, h: 104 }; }
  private button(): Rect { const b = this.box(); return { x: b.x + 25, y: b.y + 58, w: 130, h: 28 }; }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || ui.confirm || (ui.tap && inRect(ui.tap, this.button()))) return 'close';
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(0, 0, view.w, H);
    panel(c, 'panel_parchment', this.box());
    panel(c, 'button_primary', this.button());
  }

  drawText(c: Ctx): void {
    const b = this.box(), btn = this.button();
    label(c, 'Paused', b.x + b.w / 2, b.y + 36, { size: 32, align: 'center' });
    label(c, 'Back to the game', btn.x + btn.w / 2, btn.y + 17, { align: 'center', color: 'cream' });
  }
}
