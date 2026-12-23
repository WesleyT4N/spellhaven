// The request board, opened by using the board in the square: the notes pinned to it as a list, and the one picked in
// full beside it, as the quest log shows a request (requestDetail.ts). Its button takes the request. It works by key
// and by tap. It does not change the World: taking a note is handed back to the play scene, which presses it as part of
// the next step's intent.
import { H, view, type Ctx } from '../../engine/gfx';
import { touchActive } from '../../engine/input';
import type { RequestRow } from '../../game/data/requests';
import { boardRequests } from '../../game/requests';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { dim, listMove, tappedOutside } from '../menu';
import { hintFor } from '../settings';
import { fitSize, icon, iconCentred, inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';
import { daysLeft, drawRequest, drawRequestText, drawReward, drawRewardText, keycapAt } from './requestDetail';

const PAD = 12, HEAD = 34, GAP = 6, LIST_W = 206, HIGH = 268, FOOT = 34;
/** A row is as tall as a finger needs, and shorter once there are more notes than fit that way. */
const ROW_H = 38;

export class BoardOverlay implements Overlay {
  selected = 0;
  /** Notes taken while the board is open. The World only hears of them once it steps again, so the board keeps its own list. */
  private took = new Set<string>();

  constructor(private world: World, private onTake: (id: string) => void) {}

  private notes(): RequestRow[] { return boardRequests(this.world); }
  private isTaken(row: RequestRow): boolean { return this.took.has(row.id) || this.world.requests.byId[row.id]?.taken === true; }

  private box(): Rect { const w = Math.min(500, view.w - 12); return { x: Math.round((view.w - w) / 2), y: Math.round((H - HIGH) / 2), w, h: HIGH }; }
  private listBox(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + HEAD, w: LIST_W, h: b.h - HEAD - PAD }; }
  private sideBox(): Rect { const b = this.box(), l = this.listBox(); return { x: l.x + l.w + GAP, y: l.y, w: b.w - PAD * 2 - l.w - GAP, h: l.h }; }
  private rowBox(i: number, n: number): Rect {
    const l = this.listBox(), h = Math.min(ROW_H, Math.floor((l.h - 8) / n));
    return { x: l.x + 4, y: l.y + 4 + i * h, w: l.w - 8, h };
  }
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  /** The button that takes the note, under what the note says. */
  private takeBox(): Rect { const s = this.sideBox(); return { x: Math.round(s.x + s.w / 2 - 54), y: s.y + s.h - FOOT + 1, w: 108, h: 26 }; }
  /** The part of the side the note itself has: all but the button's. */
  private noteBox(): Rect { const s = this.sideBox(); return { ...s, h: s.h - FOOT }; }

  private take(i: number): void {
    const row = this.notes()[i];
    if (!row || this.isTaken(row)) return;
    this.took.add(row.id);
    this.onTake(row.id);
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.box())) return 'close';
    const n = this.notes().length, tap = ui.tap;
    if (tap && inRect(tap, this.closeBox())) return 'close';
    if (!n) return ui.confirm ? 'close' : undefined;
    this.selected = listMove(ui, this.selected, n);
    if (ui.confirm || (tap && inRect(tap, this.takeBox()))) { this.take(this.selected); return; }
    if (!tap) return;
    // a tap picks a note; a tap on the picked note takes it
    for (let i = 0; i < n; i++) if (inRect(tap, this.rowBox(i, n))) { if (i === this.selected) this.take(i); else this.selected = i; return; }
  }

  draw(c: Ctx): void {
    dim(c);
    const notes = this.notes(), n = notes.length, close = this.closeBox(), chosen = notes[this.selected];
    panel(c, 'panel_wood', this.box());
    panel(c, 'button_secondary', close);
    if (!touchActive()) panel(c, 'keycap', keycapAt(close, 'Esc'));
    if (!chosen) return;
    panel(c, 'panel_parchment_flat', this.listBox());
    panel(c, 'panel_parchment_flat', this.sideBox());
    notes.forEach((row, i) => {
      const r = this.rowBox(i, n), low = r.y + r.h - 15;
      if (i === this.selected) panel(c, 'select_ring_30', { x: r.x - 1, y: r.y, w: r.w + 2, h: r.h });
      // a pin holds a note he has not taken; one he has wears a tick (drawText)
      if (!this.isTaken(row)) iconCentred(c, 'icon_pin', r.x + 13, r.y + 11);
      icon(c, 'icon_moon', r.x + 9, low + 1);
      drawReward(c, row, r.x + r.w - 7, low);
    });
    drawRequest(c, this.world, chosen, this.noteBox());
    const take = this.takeBox(), taken = this.isTaken(chosen);
    if (taken) c.globalAlpha = 0.5;
    panel(c, taken ? 'button_secondary' : 'button_primary', take);
    c.globalAlpha = 1;
    if (!taken && !touchActive()) panel(c, 'keycap', keycapAt(take, hintFor('interact')));
  }

  drawText(c: Ctx): void {
    const b = this.box(), notes = this.notes(), n = notes.length, close = this.closeBox(), chosen = notes[this.selected];
    label(c, 'Request board', b.x + PAD + 2, b.y + 24, { size: 24, color: 'cream', outline: true });
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    const cap = (at: Rect, key: string): void => { if (touchActive()) return; const k = keycapAt(at, key); label(c, key, k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); };
    cap(close, 'Esc');
    if (!chosen) {
      label(c, 'No notes today. People pin what they need here.', b.x + b.w / 2, b.y + b.h / 2, { align: 'center', color: 'cream', outline: true });
      return;
    }
    notes.forEach((row, i) => {
      const r = this.rowBox(i, n), low = r.y + r.h - 15, left = daysLeft(this.world, row);
      label(c, row.title, r.x + 23, r.y + 16, { size: fitSize(c, row.title, r.w - 30, 16) });
      if (this.isTaken(row)) label(c, '✓', r.x + 13, r.y + 16, { align: 'center', color: 'good' });
      label(c, String(left), r.x + 23, low + 10, { color: left <= 1 ? 'hp' : 'text_muted' });
      drawRewardText(c, row, r.x + r.w - 7, low);
    });
    drawRequestText(c, this.world, chosen, this.noteBox(), 0);
    const take = this.takeBox(), taken = this.isTaken(chosen);
    label(c, taken ? 'Taken' : 'Take', take.x + take.w / 2, take.y + 17, { align: 'center', color: taken ? 'text_muted' : 'cream' });
    if (!taken) cap(take, hintFor('interact'));
  }
}
