// A page of story over black: a few lines that appear one after another, then the world comes up from under
// them. The play scene opens one as a new game begins and the first time the mage steps into his tower
// (the lines are CARDS in game/data/story.ts). Confirm or a tap shows the next line, then closes it.
import { H, view, type Ctx } from '../../engine/gfx';
import type { UiInput } from '../controls';
import { hintFor } from '../settings';
import { label } from '../ui';
import { wrapText } from './talk';
import type { Overlay } from './overlay';

/** Steps a line takes to fade in, steps before the next one follows by itself, and steps the page takes to lift. */
const LINE_IN = 40, LINE_GAP = 150, LIFT = 36;
const TEXT_SIZE = 18, LINE_H = 20;

export class StoryCardOverlay implements Overlay {
  /** Steps since the card opened, and the step each line began to show. */
  private t = 0;
  private began: number[] = [0];
  /** Steps into lifting off, once every line has been read. */
  private lifting = -1;

  /** `dark` is how black the page is, 0 to 1: the opening card hides the world, the tower's lets the room show through. */
  constructor(private lines: string[], private dark = 1) {}

  update(ui: UiInput): 'close' | void {
    this.t++;
    if (this.lifting >= 0) return ++this.lifting >= LIFT ? 'close' : undefined;
    const all = this.began.length >= this.lines.length;
    const since = this.t - (this.began[this.began.length - 1] ?? 0);
    const press = ui.confirm || ui.cancel || ui.tap !== null;
    // the lines follow each other without help; a press hurries the next one in, and after the last it closes the page
    if (!all && (press || since >= LINE_GAP)) { this.began.push(this.t); return; }
    if (all && press && since >= 10) this.lifting = 0;
  }

  private fade(): number { return this.lifting < 0 ? 1 : 1 - this.lifting / LIFT; }

  draw(c: Ctx): void {
    c.fillStyle = `rgba(12, 10, 24, ${this.dark * this.fade()})`;
    c.fillRect(0, 0, view.w, H);
  }

  drawText(c: Ctx): void {
    const k = this.fade(), mid = view.w / 2;
    c.font = `${TEXT_SIZE}px "Jersey 10", monospace`;
    const blocks = this.lines.map(l => wrapText(s => c.measureText(s).width, l, Math.min(view.w - 60, 420)));
    const total = blocks.reduce((n, b) => n + b.length * LINE_H + 14, -14);
    let y = Math.round(H / 2 - total / 2) + 14;
    blocks.forEach((block, i) => {
      const began = this.began[i];
      c.globalAlpha = began === undefined ? 0 : Math.min(1, (this.t - began) / LINE_IN) * k;
      for (const text of block) { label(c, text, mid, y, { size: TEXT_SIZE, align: 'center', color: 'cream' }); y += LINE_H; }
      y += 14;
    });
    c.globalAlpha = 0.6 * k;
    if (this.lifting < 0) label(c, hintFor('interact'), view.w - 16, H - 14, { align: 'right', color: 'cream' });
    c.globalAlpha = 1;
  }
}
