// The two request screens. The request board (opened by using the board in the square) shows the notes pinned to
// it, and choosing one takes the request. The request log (the R key) lists what the mage has taken, with the hint
// and how far along each is, and what has ended. Both work by key and by tap. Neither changes the World: taking a
// note is handed back to the play scene, which presses it as part of the next step's intent.
import { H, view, type Ctx } from '../../engine/gfx';
import { ITEMS } from '../../game/data/items';
import { ALL_REQUESTS, type RequestRow } from '../../game/data/requests';
import { villagerRow } from '../../game/data/villagers';
import type { Reward } from '../../game/progress';
import { boardRequests, lastDay, requestProgress, takenRequests } from '../../game/requests';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { closeHint, dim, keysOnly, listMove, tappedOutside } from '../menu';
import { icon, inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';
import { wrapText } from './talk';
import { hintFor } from '../settings';
import { must } from '../../must';

const FONT = '16px "Jersey 10", monospace', LINE_H = 13;
const nameOf = (id: string): string => villagerRow(id)?.name ?? id;

/** A reward in words: "20 gold, 3 Turnip". */
export function rewardText(reward: Reward): string {
  const parts = reward.gold ? [`${reward.gold} gold`] : [];
  for (const i of reward.items ?? []) parts.push(`${i.count} ${ITEMS.find(x => x.id === i.item)?.name ?? i.item}`);
  return parts.join(', ');
}

/** How long a request has left, in words. */
export function daysLeftText(world: World, row: RequestRow): string {
  const st = world.requests.byId[row.id], left = st ? lastDay(row, st) - world.time.day : 0;
  return left <= 0 ? 'Today only' : left === 1 ? 'Until tomorrow' : `${left + 1} days left`;
}

// --- the board ------------------------------------------------------------------------------------------------

const COLS = 3, NOTE_W = 148, NOTE_H = 130, GAP = 8, PAD = 12, HEAD = 32, FOOT = 22;

export class BoardOverlay implements Overlay {
  selected = 0;
  /** Notes taken while the board is open. The World only hears of them once it steps again, so the board keeps its own list. */
  private took = new Set<string>();

  constructor(private world: World, private onTake: (id: string) => void) {}

  private notes(): RequestRow[] { return boardRequests(this.world); }
  private isTaken(row: RequestRow): boolean { return this.took.has(row.id) || this.world.requests.byId[row.id]?.taken === true; }

  private box(): Rect {
    const rows = Math.max(1, Math.ceil(this.notes().length / COLS));
    const w = COLS * NOTE_W + (COLS - 1) * GAP + PAD * 2, h = HEAD + rows * NOTE_H + (rows - 1) * GAP + FOOT + PAD;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2), w, h };
  }
  private note(i: number): Rect {
    const b = this.box();
    return { x: b.x + PAD + (i % COLS) * (NOTE_W + GAP), y: b.y + HEAD + Math.floor(i / COLS) * (NOTE_H + GAP), w: NOTE_W, h: NOTE_H };
  }

  private take(i: number): void {
    const row = this.notes()[i];
    if (!row || this.isTaken(row)) return;
    this.took.add(row.id);
    this.onTake(row.id);
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const n = this.notes().length;
    if (!n) { if (ui.confirm || ui.tap) return 'close'; return; }
    if (ui.left && this.selected % COLS > 0) this.selected--;
    if (ui.right && this.selected % COLS < COLS - 1 && this.selected + 1 < n) this.selected++;
    if (ui.up && this.selected >= COLS) this.selected -= COLS;
    if (ui.down && this.selected + COLS < n) this.selected += COLS;
    if (ui.confirm) this.take(this.selected);
    if (tappedOutside(ui, this.box())) return 'close';
    if (ui.tap) {
      const tap = ui.tap;
      // a tap picks a note; a tap on the picked note takes it
      for (let i = 0; i < n; i++) if (inRect(tap, this.note(i))) { if (i === this.selected) this.take(i); else this.selected = i; }
    }
  }

  draw(c: Ctx): void {
    dim(c);
    panel(c, 'panel_wood', this.box());
    this.notes().forEach((row, i) => {
      const r = this.note(i);
      if (i === this.selected) panel(c, 'select_ring_30', { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 });
      panel(c, 'panel_note', r);
      icon(c, 'icon_pin', r.x + Math.round(r.w / 2) - 3, r.y + 3);
      icon(c, 'icon_coin', r.x + 8, r.y + r.h - 33);
      if (this.isTaken(row)) icon(c, 'icon_seal', r.x + 8, r.y + r.h - 19);
    });
  }

  drawText(c: Ctx): void {
    const b = this.box(), notes = this.notes();
    label(c, 'Request board', b.x + PAD + 2, b.y + 23, { size: 24, color: 'cream', outline: true });
    label(c, `Day ${this.world.time.day}`, b.x + b.w - PAD - 2, b.y + 21, { align: 'right', color: 'cream', outline: true });
    if (!notes.length) {
      label(c, 'No notes today. People pin what they need here.', b.x + b.w / 2, b.y + HEAD + NOTE_H / 2, { align: 'center', color: 'cream', outline: true });
      label(c, closeHint(), b.x + b.w - PAD - 2, b.y + b.h - 10, { align: 'right', color: 'cream', outline: true });
      return;
    }
    notes.forEach((row, i) => {
      const r = this.note(i);
      label(c, row.title, r.x + 8, r.y + 24, { size: 20 });
      c.font = FONT;
      wrapText(s => c.measureText(s).width, row.text, r.w - 16).slice(0, 5).forEach((line, k) => label(c, line, r.x + 8, r.y + 39 + k * LINE_H));
      label(c, rewardText(row.reward), r.x + 20, r.y + r.h - 24, { color: 'text_muted' });
      label(c, this.isTaken(row) ? `Taken  ·  ${daysLeftText(this.world, row)}` : daysLeftText(this.world, row), r.x + (this.isTaken(row) ? 21 : 8), r.y + r.h - 10, { color: 'text_muted' });
    });
    const chosen = notes[this.selected];
    label(c, (chosen && !this.isTaken(chosen) ? keysOnly(`${hintFor('interact')}: take this note     `) : '') + closeHint(), b.x + b.w - PAD - 2, b.y + b.h - 10, { align: 'right', color: 'cream', outline: true });
  }
}

// --- the log --------------------------------------------------------------------------------------------------

const LIST_W = 150, ROW_H = 18, LOG_H = 236;
const ENDED: Record<string, string> = { done: 'Done', failed: 'Spoiled', expired: 'Ran out', closed: 'Closed' };

/**
 * What the log lists: the requests the mage has taken, then the ones that have ended, newest first. A daily job
 * he never took is not listed: it came off the board without a word.
 */
export function logEntries(world: World): RequestRow[] {
  const ended = ALL_REQUESTS.filter(r => { const st = world.requests.byId[r.id]; return st && st.status !== 'open' && (!r.daily || st.taken); })
    .sort((a, b) => must(world.requests.byId[b.id], `request ${b.id}`).ended - must(world.requests.byId[a.id], `request ${a.id}`).ended);
  return [...takenRequests(world), ...ended];
}

export class RequestLogOverlay implements Overlay {
  selected = 0;

  constructor(private world: World) {}

  private box(): Rect { const w = Math.min(480, view.w - 24); return { x: Math.round((view.w - w) / 2), y: Math.round((H - LOG_H) / 2) - 6, w, h: LOG_H }; }
  private listBox(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + HEAD, w: LIST_W, h: b.h - HEAD - PAD }; }
  private sideBox(): Rect { const b = this.box(), l = this.listBox(); return { x: l.x + l.w + 6, y: l.y, w: b.w - PAD * 2 - l.w - 6, h: l.h }; }
  private rowBox(i: number): Rect { const l = this.listBox(); return { x: l.x + 4, y: l.y + 6 + i * ROW_H, w: l.w - 8, h: ROW_H }; }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const n = logEntries(this.world).length;
    this.selected = listMove(ui, this.selected, n);
    if (tappedOutside(ui, this.box())) return 'close';
    if (ui.tap) {
      const tap = ui.tap;
      for (let i = 0; i < n; i++) if (inRect(tap, this.rowBox(i))) this.selected = i;
    }
  }

  draw(c: Ctx): void {
    dim(c);
    panel(c, 'panel_wood', this.box());
    panel(c, 'panel_parchment_flat', this.listBox());
    panel(c, 'panel_parchment_flat', this.sideBox());
    const entries = logEntries(this.world);
    if (entries[this.selected]) {
      const r = this.rowBox(this.selected);
      panel(c, 'select_ring_30', { x: r.x - 1, y: r.y, w: r.w + 2, h: r.h });
    }
    entries.forEach((row, i) => {
      const r = this.rowBox(i), status = must(this.world.requests.byId[row.id], `request ${row.id}`).status;
      icon(c, status === 'open' ? 'icon_pin' : status === 'done' ? 'icon_seal' : 'icon_heart_empty', r.x + 4, r.y + (status === 'open' ? 6 : 4));
    });
  }

  drawText(c: Ctx): void {
    const b = this.box(), side = this.sideBox(), world = this.world, entries = logEntries(world);
    label(c, 'Requests', b.x + PAD + 2, b.y + 23, { size: 24, color: 'cream', outline: true });
    label(c, closeHint('requests'), b.x + b.w - PAD - 2, b.y + 21, { align: 'right', color: 'cream', outline: true });
    entries.forEach((row, i) => {
      const r = this.rowBox(i), open = must(world.requests.byId[row.id], `request ${row.id}`).status === 'open';
      label(c, row.title, r.x + 17, r.y + 13, { color: open ? 'text' : 'text_muted' });
    });
    c.font = FONT;
    const measure = (s: string): number => c.measureText(s).width;
    const row = entries[this.selected];
    if (!row) {
      wrapText(measure, 'Nothing yet. Talk to people in town, and read the board by the well.', side.w - 20)
        .forEach((line, i) => label(c, line, side.x + 10, side.y + 24 + i * LINE_H, { color: 'text_muted' }));
      return;
    }
    const st = must(world.requests.byId[row.id], `request ${row.id}`), open = st.status === 'open';
    label(c, row.title, side.x + 10, side.y + 26, { size: 24 });
    label(c, `For ${nameOf(row.from)}  ·  ${open ? daysLeftText(world, row) : ENDED[st.status]}`, side.x + 10, side.y + 42, { color: 'text_muted' });
    let y = side.y + 62;
    c.font = FONT;
    for (const line of wrapText(measure, row.text, side.w - 20)) { label(c, line, side.x + 10, y); y += LINE_H; }
    if (open && row.hint) {
      y += 6;
      c.font = FONT;
      for (const line of wrapText(measure, row.hint, side.w - 20)) { label(c, line, side.x + 10, y, { color: 'text_muted' }); y += LINE_H; }
    }
    const p = requestProgress(world, row.id);
    if (open) label(c, `Progress ${p.done} of ${p.of}`, side.x + 10, side.y + side.h - 26);
    label(c, `Reward: ${rewardText(row.reward)}`, side.x + 10, side.y + side.h - 11, { color: 'text_muted' });
  }
}
