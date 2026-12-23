// The talk box: what a villager says when the mage talks to them, with their portrait, name and hearts. The play
// scene opens it on a 'talk' event. The line types itself out, babbled in the speaker's voice (see Babbler in
// sound.ts and assets/audio/voices.json); confirm or a tap finishes it, then closes the box.
import { cell, H, view, type Ctx } from '../../engine/gfx';
import { villagerRow } from '../../game/data/villagers';
import { hearts, MAX_HEARTS } from '../../game/villagers';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { nextHint } from '../menu';
import { Babbler, voiceFor } from '../sound';
import { fitWrap, icon, label, panel, type Rect, uiFont, lineH } from '../ui';
import type { Overlay } from './overlay';

/** Letters shown per step while the line types out: 45 a second, slow enough to hear it said. */
const TYPE_SPEED = 0.75;
/** What is said: the size of its letters, and the gap between its rows. */
export const TEXT_SIZE = 16, LINE_H = 15;

/** Where the talk box is on the screen: the cutscenes' lines stand in the same one. */
export function talkBox(): Rect { const w = Math.min(view.w - 24, 520); return { x: Math.round((view.w - w) / 2), y: H - 100, w, h: 92 }; }
/** How far in from the box's edge what is said begins. */
const SIDE = 16;
/** Somebody's portrait: the part of a sheet that shows them from the waist up, and how many times its size it is drawn. */
export interface Bust { sheet: string; x: number; y: number; w: number; h: number; k: number }
/** Whoever speaks stands behind the box at its left, big, with nothing round them: the box's top edge hides where their picture is cut. Draw it before the box. */
export function drawBust(c: Ctx, b: Rect, { sheet, x, y, w, h, k }: Bust): void { cell(c, sheet, x, y, w, h, b.x + 8, b.y + 2 - h * k, k); }

/** From one heart in the corner to the next. */
const HEART_W = 11;

/** Break text into lines no wider than `width` game pixels, in the font the context has set. */
export function wrapText(measure: (s: string) => number, text: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(next) > width) { lines.push(line); line = word; } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

/** Somebody's words in the talk box: their name, what they do or (instead) a short line for the top right corner, how much room their hearts take in that corner, the line and how many of its letters are written. */
export interface Said { name: string; role?: string; tag?: string; corner?: number; line: string; shown: number }
/** The words in the box: the name over the line, and the "next" hint once the line is written out. Everyone who speaks in a talk box is written by this, in a cutscene too. */
export function drawSaid(c: Ctx, b: Rect, { name, role, tag, corner = 0, line, shown }: Said): void {
  const x = b.x + SIDE;
  label(c, name, x, b.y + 24, { size: 20 });
  const nameW = c.measureText(name).width;
  if (role && !tag) label(c, role, x + nameW + 8, b.y + 24, { color: 'text_muted' });
  if (tag) label(c, tag, b.x + b.w - SIDE - corner, b.y + 24, { align: 'right', color: 'text_muted' });
  // two lines take the box's width; a third runs along the bottom beside the "next" hint, so a long line is wrapped
  // short of it (and, with the bigger touch text, a little smaller if it needs to be to stay on three lines)
  c.font = uiFont(TEXT_SIZE);
  const hintW = c.measureText(nextHint()).width + 10;
  const two = fitWrap(c, line, b.w - SIDE * 2, TEXT_SIZE, 2);
  const { lines, size } = two.lines.join(' ') === line ? two : fitWrap(c, line, b.w - SIDE * 2 - hintW, TEXT_SIZE, 3);
  let left = Math.floor(shown);
  lines.forEach((text, i) => {
    if (left > 0) label(c, text.slice(0, left), x, b.y + 42 + i * lineH(LINE_H), { size });
    left -= text.length + 1;
  });
  if (shown >= line.length) label(c, nextHint(), b.x + b.w - SIDE, b.y + b.h - 12, { align: 'right', color: 'text_muted' });
}

export class TalkOverlay implements Overlay {
  private shown = 0;
  private row;
  private voice: Babbler;

  /** `tag` is a short line for the top right corner: which request the villager is talking about. */
  /** `more` is the pages after the first, when they have more to say: each is read like the first. */
  constructor(private world: World, private villager: string, private line: string, private tag?: string, private more: string[] = []) { this.row = villagerRow(villager); this.voice = new Babbler(voiceFor(villager)); }

  update(ui: UiInput): 'close' | void {
    const done = this.shown >= this.line.length;
    if (ui.cancel) return 'close';
    if (ui.confirm || ui.tap) {
      if (done) {
        const next = this.more.shift();
        if (next === undefined) return 'close';
        this.line = next; this.shown = 0;
        return;
      }
      this.shown = this.line.length;
      return;
    }
    const before = Math.floor(this.shown);
    this.shown = Math.min(this.line.length, this.shown + TYPE_SPEED);
    // skipping to the end says nothing: only letters that type out are spoken
    this.voice.step(this.line, before, Math.floor(this.shown));
  }

  draw(c: Ctx): void {
    const b = talkBox();
    // the portrait is the villager's south-facing standing frame, three times its size, until there is portrait art
    if (this.row) drawBust(c, b, { sheet: `${this.row.sprite}/idle.png`, x: 0, y: 2, w: 48, h: 32, k: 3 });
    panel(c, 'panel_parchment', b);
    const full = hearts(this.world, this.villager);
    for (let i = 0; i < MAX_HEARTS; i++) icon(c, i < full ? 'icon_heart' : 'icon_heart_empty', b.x + b.w - SIDE - (MAX_HEARTS - i) * HEART_W, b.y + 14);
  }

  drawText(c: Ctx): void {
    drawSaid(c, talkBox(), { name: this.row?.name ?? this.villager, role: this.row?.role, tag: this.tag, corner: MAX_HEARTS * HEART_W + 8, line: this.line, shown: this.shown });
  }
}
