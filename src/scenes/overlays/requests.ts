// The quest log (the R key). It lists the story's goal with how to do it, the requests the mage has taken with how
// far along each is, and what has ended; choosing a quest follows it in the quest tracker (questView.ts). It works by
// key and by tap. It does not change the World: following a quest is handed back to the play scene, which presses it
// as part of the next step's intent. The side that shows one request is requestDetail.ts's, as on the board (board.ts).
import { H, sprite, view, type Ctx } from '../../engine/gfx';
import { touchActive } from '../../engine/input';
import { ALL_REQUESTS, type RequestRow } from '../../game/data/requests';
import { takenRequests } from '../../game/requests';
import { objective } from '../../game/story';
import type { World } from '../../game/world';
import { currentQuest } from '../questView';
import { objectiveText } from '../storyView';
import type { UiInput } from '../controls';
import { dim, listMove, tappedOutside } from '../menu';
import { icon, inRect, kitColor, label, panel, type Rect, uiFont, lineH } from '../ui';
import type { Overlay } from './overlay';
import { daysLeft, drawRequest, drawRequestText, keycapAt } from './requestDetail';
import { wrapText } from './talk';
import { hintFor } from '../settings';
import { must } from '../../must';

const font = (): string => uiFont(16);
/** The gap between lines of a note's text. */
const lineGap = (): number => lineH(13);

const PAD = 12, HEAD = 32, LIST_W = 150, ROW_H = 18, LOG_H = 236;
/** How far (game pixels) a finger pressed on the list must slide before it scrolls the list and does not pick a quest. */
const SLIDE = 5;
const MARKER = 'ui/story/marker.png';

/** A line of the quest log: the story's goal, or a request. */
export type LogEntry = { kind: 'story'; goal: string; hint?: string } | { kind: 'request'; row: RequestRow };

/**
 * What the log lists: the story's goal, the requests the mage has taken, then the requests that have ended, newest
 * first. A daily job he never took is not listed: it came off the board without a word.
 */
export function logEntries(world: World, touch?: boolean): LogEntry[] {
  const ended = ALL_REQUESTS.filter(r => { const st = world.requests.byId[r.id]; return st && st.status !== 'open' && (!r.daily || st.taken); })
    .sort((a, b) => must(world.requests.byId[b.id], `request ${b.id}`).ended - must(world.requests.byId[a.id], `request ${a.id}`).ended);
  const o = objective(world), story: LogEntry[] = [];
  if (o) { const t = objectiveText(o, touch); story.push(t.hint ? { kind: 'story', goal: t.goal, hint: t.hint } : { kind: 'story', goal: t.goal }); }
  return [...story, ...[...takenRequests(world), ...ended].map((row): LogEntry => ({ kind: 'request', row }))];
}

/**
 * The quest log (the requests key): every quest, and the one the quest tracker follows. Choosing a quest that is
 * still open follows it instead (choosing the one followed goes back to the story's goal). Like the board, the
 * choice is handed back to the play scene for the next step, and the log keeps its own copy until then.
 */
export class QuestLogOverlay implements Overlay {
  selected = 0;
  /** The first quest shown: when there are more than the list holds, it scrolls (keys, the wheel, or a finger slid up and down it). */
  top = 0;
  /** A finger or the mouse pressed on the list: where, the list's scroll then, and whether it has slid far enough to scroll. */
  private press: { x: number; y: number; top: number; slid: boolean } | null = null;
  /** The request followed, as the World will have it once it hears of this log's choices. */
  private tracked: string | null;

  /** `touch` picks the form of the story's how-to line; left out, it follows the screen (the script editor's preview sets it). */
  constructor(private world: World, private onTrack: (id: string) => void = () => undefined, private touch?: boolean) { this.tracked = world.requests.tracked; }

  private box(): Rect { const w = Math.min(480, view.w - 24); return { x: Math.round((view.w - w) / 2), y: Math.round((H - LOG_H) / 2) - 6, w, h: LOG_H }; }
  private listBox(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + HEAD, w: LIST_W, h: b.h - HEAD - PAD }; }
  private sideBox(): Rect { const b = this.box(), l = this.listBox(); return { x: l.x + l.w + 6, y: l.y, w: b.w - PAD * 2 - l.w - 6, h: l.h }; }
  /** How many quests the list shows at once. */
  private rows(): number { return Math.max(1, Math.floor((this.listBox().h - 8) / ROW_H)); }
  /** Where quest i stands in the list as it is scrolled now (above or below the list when it is not shown). A scrolling list leaves room for its bar. */
  private rowBox(i: number, n: number): Rect {
    const l = this.listBox(), bar = n > this.rows() ? 6 : 0;
    return { x: l.x + 4, y: l.y + 6 + (i - this.top) * ROW_H, w: l.w - 8 - bar, h: ROW_H };
  }
  private shown(i: number): boolean { return i >= this.top && i < this.top + this.rows(); }
  private scrollTo(top: number, n: number): void { this.top = Math.max(0, Math.min(top, n - this.rows())); }

  /** The key of the quest the tracker shows, as questView.ts names it. */
  private followed(): string | undefined { return currentQuest(this.world, this.tracked)?.key; }
  private keyOf(e: LogEntry): string { return e.kind === 'story' ? `story:${objective(this.world)?.beat ?? ''}` : `request:${e.row.id}`; }
  private open(e: LogEntry): boolean { return e.kind === 'story' || this.world.requests.byId[e.row.id]?.status === 'open'; }

  private follow(i: number): void {
    const e = logEntries(this.world, this.touch)[i];
    if (!e || !this.open(e)) return;
    const id = e.kind === 'story' ? '' : e.row.id;
    // the same rule as the World's (requests.ts): the one already followed, or the story, goes back to the story
    this.tracked = id && id !== this.tracked ? id : null;
    this.onTrack(id);
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const n = logEntries(this.world, this.touch).length;
    const was = this.selected;
    this.selected = listMove(ui, this.selected, n);
    // the keys move the choice, and the list scrolls to keep it in sight
    if (this.selected !== was) this.scrollTo(Math.min(Math.max(this.top, this.selected - this.rows() + 1), this.selected), n);
    if (ui.confirm) this.follow(this.selected);
    if (ui.wheel) this.scrollTo(this.top + ui.wheel, n);
    if (tappedOutside(ui, this.box())) return 'close';
    // the close button, and the follow button on the quest shown
    if (ui.tap && inRect(ui.tap, this.closeBox())) return 'close';
    if (ui.tap && inRect(ui.tap, this.followBox())) { this.follow(this.selected); return; }
    if (ui.tap && inRect(ui.tap, this.listBox())) this.press = { x: ui.tap.x, y: ui.tap.y, top: this.top, slid: false };
    const press = this.press;
    if (!press) { this.scrollTo(this.top, n); return; }
    // slid up or down, the press scrolls the list with the finger; let go without sliding, it was a tap on a quest
    const at = ui.point ?? ui.drop ?? null;
    if (at && Math.abs(at.y - press.y) >= SLIDE) press.slid = true;
    if (at && press.slid) this.scrollTo(press.top - Math.round((at.y - press.y) / ROW_H), n);
    if (ui.point && !ui.drop) return;
    this.press = null;
    if (press.slid) return;
    // a tap picks a quest; a tap on the picked quest follows it
    for (let i = 0; i < n; i++) if (this.shown(i) && inRect(press, this.rowBox(i, n))) { if (i === this.selected) this.follow(i); else this.selected = i; }
  }

  draw(c: Ctx): void {
    dim(c);
    const b = this.box(), side = this.sideBox(), world = this.world;
    panel(c, 'panel_wood', b);
    panel(c, 'panel_parchment_flat', this.listBox());
    panel(c, 'panel_parchment_flat', side);
    icon(c, 'menu_requests', b.x + PAD - 2, b.y + 5);
    const close = this.closeBox();
    panel(c, 'button_secondary', close);
    if (!touchActive()) panel(c, 'keycap', keycapAt(close, 'Esc'));
    const entries = logEntries(world, this.touch), followed = this.followed(), n = entries.length;
    if (entries[this.selected] && this.shown(this.selected)) {
      const r = this.rowBox(this.selected, n);
      panel(c, 'select_ring_30', { x: r.x - 1, y: r.y, w: r.w + 2, h: r.h });
    }
    // a list longer than it can show scrolls: a bar down its right side says how much is above and below
    const rows = this.rows();
    if (n > rows) {
      const l = this.listBox(), y0 = l.y + 6, h = rows * ROW_H, x = l.x + l.w - 8;
      c.globalAlpha = 0.3; c.fillStyle = kitColor('text_muted', '#000'); c.fillRect(x, y0, 3, h); c.globalAlpha = 1;
      const thumb = Math.max(10, Math.round(h * rows / n)), ty = y0 + Math.round((h - thumb) * this.top / (n - rows));
      c.fillStyle = kitColor('text_muted', '#000'); c.fillRect(x, ty, 3, thumb);
    }
    entries.forEach((e, i) => {
      if (!this.shown(i)) return;
      const r = this.rowBox(i, n);
      // a quest that ends today wears the moon at the end of its row
      if (e.kind === 'request' && this.open(e) && daysLeft(world, e.row) <= 1) icon(c, 'icon_moon', r.x + r.w - 12, r.y + 5);
      // the gold marker is the quest on show in the tracker
      if (this.keyOf(e) === followed) { sprite(c, MARKER, r.x + 1, r.y + 3); return; }
      if (e.kind === 'story') { c.globalAlpha = 0.45; sprite(c, MARKER, r.x + 1, r.y + 3); c.globalAlpha = 1; return; }
      const status = must(world.requests.byId[e.row.id], `request ${e.row.id}`).status;
      icon(c, status === 'open' ? 'icon_pin' : status === 'done' ? 'icon_seal' : 'icon_heart_empty', r.x + 4, r.y + (status === 'open' ? 6 : 4));
    });
    const chosen = entries[this.selected];
    if (!chosen) return;
    // follow: the tracker's marker on a button, full when this quest is the one on show
    if (this.open(chosen)) {
      const f = this.followBox(), on = this.keyOf(chosen) === followed;
      if (!on) c.globalAlpha = 0.55;
      panel(c, 'button_secondary', f);
      sprite(c, MARKER, f.x + Math.round((f.w - 13) / 2), f.y + Math.round((f.h - 13) / 2));
      c.globalAlpha = 1;
      if (!touchActive()) panel(c, 'keycap', keycapAt(f, hintFor('interact')));
    }
    if (chosen.kind === 'story') return;
    drawRequest(c, world, chosen.row, side);
  }

  drawText(c: Ctx): void {
    const b = this.box(), side = this.sideBox(), world = this.world, entries = logEntries(world, this.touch);
    const chosen = entries[this.selected];
    label(c, 'Quests', b.x + PAD + 24, b.y + 23, { size: 24, color: 'cream', outline: true });
    const close = this.closeBox();
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    if (!touchActive()) { const k = keycapAt(close, 'Esc'); label(c, 'Esc', k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
    if (chosen && this.open(chosen) && !touchActive()) {
      const key = hintFor('interact'), k = keycapAt(this.followBox(), key);
      label(c, key, k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' });
    }
    c.font = font();
    entries.forEach((e, i) => {
      if (!this.shown(i)) return;
      const r = this.rowBox(i, entries.length);
      const text = e.kind === 'story' ? e.goal : e.row.title;
      const moon = e.kind === 'request' && this.open(e) && daysLeft(world, e.row) <= 1 ? 12 : 0;
      label(c, fit(c, text, r.w - 20 - moon), r.x + 17, r.y + 13, { color: this.open(e) ? 'text' : 'text_muted' });
    });
    const measure = (s: string): number => { c.font = font(); return c.measureText(s).width; };
    if (!chosen) return;
    if (chosen.kind === 'story') {
      // the story's goal and how to do it: words are the clearest way to say these
      let y = side.y + 24;
      const w = side.w - 20 - (this.followBox().w + 6);
      c.font = uiFont(20);
      for (const line of wrapText(s => c.measureText(s).width, chosen.goal, w)) { label(c, line, side.x + 10, y, { size: 20 }); y += lineH(17); }
      if (chosen.hint) {
        y += 6;
        for (const line of wrapText(measure, chosen.hint, side.w - 20)) { label(c, line, side.x + 10, y, { color: 'text_muted' }); y += lineGap(); }
      }
      return;
    }
    drawRequestText(c, world, chosen.row, side, this.followBox().w);
  }

  // --- where the detail side's parts stand ---
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  private followBox(): Rect { const s = this.sideBox(); return { x: s.x + s.w - 40, y: s.y + 6, w: 32, h: 28 }; }
}

/** A line cut short with an ellipsis to fit a width, in the font set on `c`. */
function fit(c: Ctx, text: string, w: number): string {
  c.font = font();
  if (c.measureText(text).width <= w) return text;
  let t = text;
  while (t.length > 1 && c.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
