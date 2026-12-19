// The request board and the quest log. The board (opened by using the board in the square) shows the notes pinned
// to it, and choosing one takes the request. The quest log (the R key) lists the story's goal with how to do it,
// the requests the mage has taken with their hints and how far along each is, and what has ended; choosing a quest
// follows it in the quest tracker (questView.ts). Both work by key and by tap. Neither changes the World: taking a
// note or following a quest is handed back to the play scene, which presses it as part of the next step's intent.
import { assetImage } from '../../engine/assets';
import { cell, H, sprite, view, type Ctx } from '../../engine/gfx';
import { touchActive } from '../../engine/input';
import type { Tag } from '../../game/effects';
import { ITEMS } from '../../game/data/items';
import { MONSTERS } from '../../game/data/monsters';
import { ALL_REQUESTS, type Goal, type RequestRow } from '../../game/data/requests';
import { RUNES } from '../../game/data/runes';
import { villagerRow } from '../../game/data/villagers';
import type { Reward } from '../../game/progress';
import { boardRequests, lastDay, requestProgress, takenRequests } from '../../game/requests';
import { objective } from '../../game/story';
import type { World } from '../../game/world';
import { currentQuest } from '../questView';
import { objectiveText } from '../storyView';
import type { UiInput } from '../controls';
import { closeHint, dim, keysOnly, listMove, tappedOutside } from '../menu';
import { bar, fitSize, fitWrap, icon, iconCentred, inRect, kitColor, kitSprite, label, panel, type Rect, uiFont, lineH } from '../ui';
import type { Overlay } from './overlay';
import { wrapText } from './talk';
import { hintFor } from '../settings';
import { must } from '../../must';

const font = (): string => uiFont(16);
/** The gap between lines of a note's text. */
const lineGap = (): number => lineH(13);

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
      label(c, row.title, r.x + 8, r.y + 24, { size: fitSize(c, row.title, r.w - 14, 20) });
      const text = fitWrap(c, row.text, r.w - 16, 16, 5, 13);
      text.lines.forEach((line, k) => label(c, line, r.x + 8, r.y + 39 + k * text.gap, { size: text.size }));
      label(c, rewardText(row.reward), r.x + 20, r.y + r.h - 24, { color: 'text_muted' });
      label(c, this.isTaken(row) ? `Taken  ·  ${daysLeftText(this.world, row)}` : daysLeftText(this.world, row), r.x + (this.isTaken(row) ? 21 : 8), r.y + r.h - 10, { color: 'text_muted' });
    });
    const chosen = notes[this.selected];
    label(c, (chosen && !this.isTaken(chosen) ? keysOnly(`${hintFor('interact')}: take this note     `) : '') + closeHint(), b.x + b.w - PAD - 2, b.y + b.h - 10, { align: 'right', color: 'cream', outline: true });
  }
}

// --- the quest log --------------------------------------------------------------------------------------------

const LIST_W = 150, ROW_H = 18, LOG_H = 236;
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
    if (!touchActive()) panel(c, 'keycap', this.keycap(close, 'Esc'));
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
      if (!touchActive()) panel(c, 'keycap', this.keycap(f, hintFor('interact')));
    }
    if (chosen.kind === 'story') return;
    const row = chosen.row, st = must(world.requests.byId[row.id], `request ${row.id}`), open = st.status === 'open';
    // who asked: their face in the portrait frame (their south-facing standing frame, as the talk box has it)
    const face = this.faceBox();
    panel(c, 'portrait_frame_32', face);
    const who = villagerRow(row.from);
    if (who) {
      c.save(); c.beginPath(); c.rect(face.x + 3, face.y + 3, face.w - 6, face.h - 6); c.clip();
      cell(c, `${who.sprite}/idle.png`, 0, 0, 48, 48, face.x - 6, face.y - 1);
      c.restore();
    }
    // days left by the moon, or how it ended
    iconCentred(c, open ? 'icon_moon' : st.status === 'done' ? 'icon_seal' : 'icon_heart_empty', side.x + 60, side.y + 41, 2);
    if (!open) return;
    // the ways to do it, as runes and things to bring
    c.font = font();
    for (const t of wayLayout(c, questWays(row.goal), side.x + 10, this.wayY())) {
      if (t.kind === 'icon') iconCentred(c, t.name, t.x + t.w / 2, t.y + 10, t.scale);
      else if (t.kind === 'monster') cell(c, t.sprite, 0, 0, 48, 48, t.x, t.y - 2, 0.5);
    }
    // progress on a bar, the reward as icons
    const p = requestProgress(world, row.id), by = side.y + side.h - 22;
    bar(c, null, 'good', side.x - 3, by, p.of ? p.done / p.of : 0);
    for (const t of rewardLayout(c, row, side.x + side.w - 10, by)) if (t.kind === 'icon') iconCentred(c, t.name, t.x + t.w / 2, by + 5, 2);
  }

  drawText(c: Ctx): void {
    const b = this.box(), side = this.sideBox(), world = this.world, entries = logEntries(world, this.touch);
    const chosen = entries[this.selected];
    label(c, 'Quests', b.x + PAD + 24, b.y + 23, { size: 24, color: 'cream', outline: true });
    const close = this.closeBox();
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    if (!touchActive()) { const k = this.keycap(close, 'Esc'); label(c, 'Esc', k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
    if (chosen && this.open(chosen) && !touchActive()) {
      const key = hintFor('interact'), k = this.keycap(this.followBox(), key);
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
    const row = chosen.row, st = must(world.requests.byId[row.id], `request ${row.id}`), open = st.status === 'open';
    const titleX = side.x + 52, titleW = side.x + side.w - (open ? this.followBox().w + 16 : 10) - titleX;
    label(c, row.title, titleX, side.y + 27, { size: fitSize(c, row.title, titleW, 24) });
    if (open) {
      const left = daysLeft(world, row);
      label(c, String(left), side.x + 72, side.y + 46, { color: left <= 1 ? 'hp' : 'text_muted' });
    }
    // the villager's note: what is asked, in their words
    const note = fitWrap(c, row.text, side.w - 20, 16, open ? 4 : 6, 13);
    note.lines.forEach((line, k) => label(c, line, side.x + 10, side.y + 66 + k * note.gap, { size: note.size, color: open ? 'text' : 'text_muted' }));
    if (!open) return;
    c.font = font();
    for (const t of wayLayout(c, questWays(row.goal), side.x + 10, this.wayY())) {
      if (t.kind === 'text') label(c, t.text, t.x, t.y + 15, { color: t.sep ? 'text_muted' : 'text', size: t.sep ? 20 : 16 });
    }
    const p = requestProgress(world, row.id), by = side.y + side.h - 22;
    label(c, `${p.done}/${p.of}`, side.x + 108, by + 10);
    for (const t of rewardLayout(c, row, side.x + side.w - 10, by)) if (t.kind === 'text') label(c, t.text, t.x, by + 10);
  }

  // --- where the detail side's parts stand ---
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  private followBox(): Rect { const s = this.sideBox(); return { x: s.x + s.w - 40, y: s.y + 6, w: 32, h: 28 }; }
  private faceBox(): Rect { const s = this.sideBox(); return { x: s.x + 8, y: s.y + 8, w: 36, h: 36 }; }
  private wayY(): number { const s = this.sideBox(); return s.y + s.h - 56; }
  /** The keycap with the key that presses a button, on the button's lower left corner (keyboard only). */
  private keycap(r: Rect, key: string): Rect { const w = keycapW(key); return { x: r.x - w + 6, y: r.y + r.h - 9, w, h: 12 }; }
}

const keycapW = (key: string): number => (key.length > 3 ? 30 : key.length > 1 ? 24 : 14);

/** How many days a request has left, today counted: 1 on its last day. */
export function daysLeft(world: World, row: RequestRow): number {
  const st = world.requests.byId[row.id];
  return st ? Math.max(1, lastDay(row, st) - world.time.day + 1) : 1;
}

// --- the ways to do a request, as icons -----------------------------------------------------------------------

/** One thing a way to do a request asks for: a rune cast (n times), a thing brought (n of them) or a monster beaten. */
export type WayPart = { kind: 'icon'; name: string; scale: number; n: number } | { kind: 'monster'; sprite: string; n: number };

const runeIcon = (tag: Tag): string[] => {
  // healing is the spell of water and earth; the other tags are a rune's own
  if (tag === 'heal') return ['rune_tide_20', 'rune_root_20'];
  const rune = RUNES.find(r => r.tag === tag);
  return rune ? [`${rune.icon}_20`] : [];
};
const runes = (tag: Tag, n = 1): WayPart[] => runeIcon(tag).map(name => ({ kind: 'icon', name, scale: 1, n }));

/**
 * The ways to do a request, read from its goal: each way is a list of parts done together. 'any' gives a way for each
 * of its choices; 'all' gives one way with every part, the same part asked several times counted once with its number
 * (six plots watered: water x6). A prop's stage shows the tag that usually gets it there, if the goal names one.
 */
export function questWays(goal: Goal): WayPart[][] {
  switch (goal.kind) {
    case 'tag': return [runes(goal.tag, goal.count ?? 1)];
    case 'items': { const item = ITEMS.find(i => i.id === goal.item); return item ? [[{ kind: 'icon', name: item.icon, scale: 2, n: goal.count }]] : []; }
    case 'defeat': { const m = MONSTERS.find(x => x.id === goal.monster); return m ? [[{ kind: 'monster', sprite: m.sprite, n: goal.count }]] : []; }
    case 'push': return [runes('wind')];
    case 'deed': return goal.deed.startsWith('ward') ? [[{ kind: 'icon', name: 'icon_ward_barrier', scale: 2, n: 1 }]] : [];
    case 'stage': return goal.by ? [runes(goal.by)] : [];
    case 'quench': return [runes('water')];
    case 'tide': return [runes('earth')];
    case 'any': return goal.of.flatMap(questWays).filter(w => w.length > 0);
    case 'all': {
      const parts: WayPart[] = [];
      for (const part of goal.of.flatMap(g => questWays(g)[0] ?? [])) {
        const same = parts.find(p => p.kind === part.kind && (p.kind === 'icon' && part.kind === 'icon' ? p.name === part.name : p.kind === 'monster' && part.kind === 'monster' && p.sprite === part.sprite));
        if (same) same.n += part.n; else parts.push({ ...part });
      }
      return parts.length ? [parts] : [];
    }
  }
}

type Placed = { x: number; y: number; w: number } & (
  | { kind: 'icon'; name: string; scale: number } | { kind: 'monster'; sprite: string } | { kind: 'text'; text: string; sep: boolean });

/** The ways laid out in a row from (x, y): "/" between ways, "+" between the parts of one, "×n" after a part asked n times. */
function wayLayout(c: Ctx, ways: WayPart[][], x: number, y: number): Placed[] {
  const out: Placed[] = [];
  const text = (t: string, sep: boolean): void => {
    c.font = uiFont(sep ? 20 : 16);
    const w = c.measureText(t).width;
    out.push({ kind: 'text', text: t, sep, x: x + (sep ? 2 : 0), y, w }); x += w + (sep ? 8 : 4);
  };
  ways.forEach((way, i) => {
    if (i > 0) text('/', true);
    way.forEach((p, j) => {
      if (j > 0) text('+', true);
      if (p.kind === 'icon') {
        const img = assetImage(kitSprite(p.name)), w = (img?.width ?? 10) * p.scale;
        out.push({ kind: 'icon', name: p.name, scale: p.scale, x, y, w }); x += w + 2;
      } else { out.push({ kind: 'monster', sprite: p.sprite, x, y, w: 24 }); x += 26; }
      if (p.n > 1) text(`×${p.n}`, false); else x += 2;
    });
  });
  return out;
}

/** The reward as icons with numbers, laid out leftward from `right`: gold, the things given, and hearts with the villager. */
function rewardLayout(c: Ctx, row: RequestRow, right: number, y: number): Placed[] {
  const parts: Array<[string, string]> = [];
  if (row.reward.gold) parts.push(['icon_coin', String(row.reward.gold)]);
  for (const i of row.reward.items ?? []) parts.push([ITEMS.find(x => x.id === i.item)?.icon ?? 'icon_seal', String(i.count)]);
  if (row.hearts >= 1) parts.push(['icon_heart', `+${Math.floor(row.hearts)}`]);
  const out: Placed[] = [];
  c.font = font();
  let x = right;
  for (const [name, n] of parts.reverse()) {
    const tw = c.measureText(n).width;
    x -= tw; out.push({ kind: 'text', text: n, sep: false, x, y, w: tw });
    const img = assetImage(kitSprite(name)), w = (img?.width ?? 8) * 2;
    x -= w + 3; out.push({ kind: 'icon', name, scale: 2, x, y, w });
    x -= 8;
  }
  return out;
}

/** A line cut short with an ellipsis to fit a width, in the font set on `c`. */
function fit(c: Ctx, text: string, w: number): string {
  c.font = font();
  if (c.measureText(text).width <= w) return text;
  let t = text;
  while (t.length > 1 && c.measureText(`${t}…`).width > w) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}
