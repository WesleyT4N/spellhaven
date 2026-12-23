// A list longer than its box: which rows show, and how the keys, the wheel and a finger slid up or down it move them. The
// screen that has it says where the box is and what choosing a row does. It draws its own scroll bar.
import type { Ctx } from '../engine/gfx';
import type { UiInput } from './controls';
import { listMove } from './menu';
import { inRect, kitColor, type Rect } from './ui';

/** How far (game pixels) a finger pressed on the list must slide before it scrolls the list and does not pick a row. */
const SLIDE = 5;
/** Room the bar takes at the right of the rows. */
const BAR = 6;

export class ScrollList {
  selected = 0;
  /** The first row shown. */
  top = 0;
  /** A finger or the mouse pressed on the list: where, the list's scroll then, and whether it has slid far enough to scroll. */
  private press: { x: number; y: number; top: number; slid: boolean } | null = null;

  /** `rows` of `rowH` pixels show at once, in the box `rect` gives. */
  constructor(private rect: () => Rect, private rowH: number, readonly rows: number) {}

  reset(): void { this.selected = 0; this.top = 0; this.press = null; }
  shown(i: number): boolean { return i >= this.top && i < this.top + this.rows; }
  /** Where row i of n stands as the list is scrolled now (above or below the box when it is not shown). A list that scrolls leaves room for its bar. */
  row(i: number, n: number): Rect {
    const l = this.rect();
    return { x: l.x + 5, y: l.y + 5 + (i - this.top) * this.rowH, w: l.w - 10 - (n > this.rows ? BAR : 0), h: this.rowH };
  }
  private scrollTo(top: number, n: number): void { this.top = Math.max(0, Math.min(top, n - this.rows)); }

  /** One step of input for a list of n rows. */
  update(ui: UiInput, n: number): void {
    const was = this.selected;
    this.selected = Math.max(0, Math.min(listMove(ui, this.selected, n), n - 1));
    // the keys move the choice, and the list scrolls to keep it in sight
    if (this.selected !== was) this.scrollTo(Math.min(Math.max(this.top, this.selected - this.rows + 1), this.selected), n);
    if (ui.wheel) this.scrollTo(this.top + ui.wheel, n);
    if (ui.tap && inRect(ui.tap, this.rect())) this.press = { x: ui.tap.x, y: ui.tap.y, top: this.top, slid: false };
    const press = this.press;
    if (!press) { this.scrollTo(this.top, n); return; }
    // slid up or down, the press scrolls the list with the finger; let go without sliding, it was a tap on a row
    const at = ui.point ?? ui.drop ?? null;
    if (at && Math.abs(at.y - press.y) >= SLIDE) press.slid = true;
    if (at && press.slid) this.scrollTo(press.top - Math.round((at.y - press.y) / this.rowH), n);
    if (ui.point && !ui.drop) return;
    this.press = null;
    if (press.slid) return;
    for (let i = 0; i < n; i++) if (this.shown(i) && inRect(press, this.row(i, n))) this.selected = i;
  }

  /** The bar down the right side of a list of n rows: how much is above and below. Nothing when they all show. */
  drawBar(c: Ctx, n: number): void {
    if (n <= this.rows) return;
    const l = this.rect(), y0 = l.y + 5, h = this.rows * this.rowH, x = l.x + l.w - 9;
    const thumb = Math.max(10, Math.round(h * this.rows / n)), y = y0 + Math.round((h - thumb) * this.top / (n - this.rows));
    c.fillStyle = kitColor('text_muted', '#000');
    c.globalAlpha = 0.3; c.fillRect(x, y0, 3, h); c.globalAlpha = 1;
    c.fillRect(x, y, 3, thumb);
  }
}
