// A look away from the mage: black bars close in, the view slides to another spot of the area, a few lines show
// under it one at a time, and the view slides back. The world waits meanwhile, as under any overlay. The play scene
// opens one for the signs of a defense night (the scout at the east gate, and the gate again at dusk).
//
// Whoever is seen there is not in the World: they are stand-ins this overlay hands the play scene to draw with
// the rest (PlayScene.cut), gone again when it closes. Nothing here changes the game.
//
// `MemoryOverlay` is the same look at someone who is only a memory (`MemoryScene`: the last mage at one of her old
// spells, features/trail/): she comes into sight there as the view arrives, says her lines in her own babble voice as
// they type out, and fades as the view goes back.
import { H, view, type Ctx } from '../../engine/gfx';
import type { Actor } from '../../game/actors';
import type { UiInput } from '../controls';
import { nextHint } from '../menu';
import { Babbler, voiceFor } from '../sound';
import { label, uiFont, lineH } from '../ui';
import { wrapText } from './talk';
import type { Overlay } from './overlay';

/** Someone who is only a memory, as the play scene draws them: where they stand, how long they have been there in steps, how far they have come into sight, 0 to 1, whether they are talking, and for how many steps they have been or not been. */
export interface Ghost { x: number; y: number; t: number; shown: number; talking: boolean; been: number; draw: (c: Ctx, g: Ghost) => void }
/** A scene with one: where they stand, what they say, whose voice it is (a row of assets/audio/voices.json) and how they are drawn. */
export interface MemoryScene { x: number; y: number; lines: readonly string[]; speaker: string; draw: Ghost['draw'] }

/** What the play scene draws for a cutscene: where the view is centred, in map pixels, and who stands there. */
export interface Cut { x: number; y: number; extras: Actor[]; ghost?: Ghost }
/** The scene's side of it: the slot the cutscene fills while it runs. */
export interface CutHost { cut: Cut | null }

/** Someone seen in a cutscene. With `flees`, they run off that way (pixels a step) once the last line is read. */
export interface CutActor { actor: Actor; flees?: { x: number; y: number } }

/** Steps: the bars closing, the slide out, the least a line stays, a line by itself, running off, the slide back. */
const BARS = 20, OUT = 80, LINE_MIN = 20, LINE_AUTO = 240, FLEE = 50, BACK = 50;
const BAR_H = 34, TEXT_SIZE = 18, LINE_H = 20;
const ease = (k: number): number => k * k * (3 - 2 * k);

export class CutsceneOverlay implements Overlay {
  protected phase: 'bars' | 'out' | 'lines' | 'flee' | 'back' | 'open' = 'bars';
  protected t = 0;
  protected page = 0;

  /** `from` is where the view starts and ends (the mage), `to` where it looks. */
  constructor(protected host: CutHost, private from: { x: number; y: number }, private to: { x: number; y: number }, protected lines: string[], private cast: CutActor[]) {
    host.cut = { x: from.x, y: from.y, extras: cast.map(c => c.actor) };
  }

  private next(phase: CutsceneOverlay['phase']): void { this.phase = phase; this.t = 0; }

  update(ui: UiInput): 'close' | void {
    const cut = this.host.cut;
    if (!cut) return 'close';
    this.t++;
    for (const c of this.cast) c.actor.t++;
    const press = ui.confirm || ui.tap !== null;
    const at = (k: number): void => { cut.x = this.from.x + (this.to.x - this.from.x) * ease(k); cut.y = this.from.y + (this.to.y - this.from.y) * ease(k); };
    // the cancel key cuts it short: straight to the slide back
    if (ui.cancel && (this.phase === 'out' || this.phase === 'lines')) { at(1); this.next('back'); return; }
    switch (this.phase) {
      case 'bars': if (this.t >= BARS) this.next('out'); break;
      case 'out': at(Math.min(1, this.t / OUT)); if (this.t >= OUT) this.next('lines'); break;
      case 'lines':
        if (this.lineOver(press)) {
          if (++this.page < this.lines.length) this.t = 0;
          else this.next(this.cast.some(c => c.flees) ? 'flee' : 'back');
        }
        break;
      case 'flee':
        for (const c of this.cast) if (c.flees) { c.actor.state = 'approach'; c.actor.x += c.flees.x; c.actor.y += c.flees.y; }
        if (this.t >= FLEE) this.next('back');
        break;
      case 'back': at(1 - Math.min(1, this.t / BACK)); if (this.t >= BACK) this.next('open'); break;
      case 'open': if (this.t >= BARS) { this.host.cut = null; return 'close'; }
    }
  }

  /** Is the line showing done with: read and pressed past, or up long enough by itself? */
  protected lineOver(press: boolean): boolean { return (press && this.t >= LINE_MIN) || this.t >= LINE_AUTO; }
  /** How many letters of the line show. */
  protected letters(): number { return Infinity; }

  /** How far the bars are in, 0 to 1. */
  private bars(): number { return this.phase === 'bars' ? this.t / BARS : this.phase === 'open' ? 1 - this.t / BARS : 1; }

  draw(c: Ctx): void {
    const h = Math.round(BAR_H * ease(Math.max(0, Math.min(1, this.bars()))));
    c.fillStyle = 'rgb(12, 10, 24)';
    c.fillRect(0, 0, view.w, h);
    c.fillRect(0, H - h - (this.phase === 'lines' ? 22 : 0), view.w, h + 22);
  }

  drawText(c: Ctx): void {
    if (this.phase !== 'lines') return;
    const text = this.lines[this.page];
    if (!text) return;
    c.font = uiFont(TEXT_SIZE);
    const rows = wrapText(s => c.measureText(s).width, text, Math.min(view.w - 60, 440));
    c.globalAlpha = Math.min(1, this.t / 20);
    // a line that is typing out is laid out whole, so no word jumps to the next row as it is written
    let left = this.letters();
    let y = H - BAR_H - 22 + Math.round((BAR_H + 22 - rows.length * lineH(LINE_H)) / 2) + 14;
    for (const row of rows) {
      if (left >= row.length) label(c, row, view.w / 2, y, { size: TEXT_SIZE, align: 'center', color: 'cream' });
      else if (left > 0) label(c, row.slice(0, left), Math.round((view.w - c.measureText(row).width) / 2), y, { size: TEXT_SIZE, color: 'cream' });
      left -= row.length + 1;
      y += lineH(LINE_H);
    }
    c.globalAlpha = 0.6;
    label(c, nextHint(), view.w - 12, H - 8, { align: 'right', color: 'cream' });
    c.globalAlpha = 1;
  }
}

/** How fast she talks, in letters a step, and how long a finished line stays by itself, in steps. */
const MEMORY_SPEED = 0.7, MEMORY_REST = 200;

export class MemoryOverlay extends CutsceneOverlay {
  private said = 0;
  private voice: Babbler;

  constructor(host: CutHost, from: { x: number; y: number }, private scene: MemoryScene) {
    super(host, from, { x: scene.x, y: scene.y - 8 }, [...scene.lines], []);
    this.voice = new Babbler(voiceFor(scene.speaker));
  }

  /** She has come into sight and is saying a line. */
  get saying(): boolean { return this.phase === 'lines'; }

  private line(): string { return this.lines[this.page] ?? ''; }
  protected override letters(): number { return Math.floor(this.said); }

  protected override lineOver(press: boolean): boolean {
    const line = this.line(), before = this.said;
    this.said = Math.min(line.length, this.said + MEMORY_SPEED);
    this.voice.step(line, Math.floor(before), Math.floor(this.said));
    if (this.said < line.length) { if (press) { this.said = line.length; this.t = 0; } return false; }
    if (before < line.length) this.t = 0;
    if (!press && this.t < MEMORY_REST) return false;
    this.said = 0;
    return true;
  }

  override update(ui: UiInput): 'close' | void {
    const over = super.update(ui), cut = this.host.cut;
    if (cut) {
      const shown = this.phase === 'bars' || this.phase === 'open' ? 0 : this.phase === 'out' ? Math.max(0, this.t / OUT * 2 - 1) : this.phase === 'back' ? Math.max(0, 1 - this.t / 30) : 1;
      const talking = this.phase === 'lines' && this.said < this.line().length, was = cut.ghost;
      cut.ghost = { x: this.scene.x, y: this.scene.y, draw: this.scene.draw, t: (was?.t ?? 0) + 1, shown, talking, been: was?.talking === talking ? was.been + 1 : 0 };
    }
    return over;
  }
}
