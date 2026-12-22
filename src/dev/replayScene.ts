// Watching a recording (recording.ts): the game played again from what was pressed, with the world, its effects
// and its sounds as they were, and a bar to hold it, go back and forth in it, and take the game over from any
// point. Menus and lines of talk do not open: a recording holds the game's steps, and the game stands still while
// one is up. Dev build only (replays.ts opens it).
import { H, view, type Ctx } from '../engine/gfx';
import { STEP_HZ } from '../game/clock';
import { clockText } from '../game/calendar';
import { readControls, type UiInput } from '../scenes/controls';
import { drawButtons, drawButtonText, menuInput } from '../scenes/menu';
import { PlayScene } from '../scenes/play';
import { setScene, type Scene } from '../scenes/scene';
import { inRect, kitColor, label, panel, type Rect } from '../scenes/ui';
import type { Film } from './recording';

/** How far one press goes back or on, in steps. */
const SKIP = 5 * STEP_HZ;
/** The bar along the bottom: its height, the track's place in it, and the buttons' widths and gap. */
const BAR_H = 88, TRACK_H = 8, WIDTHS = [48, 60, 48, 132, 60], GAP = 8;
const [BACK, HOLD, ON, TAKE] = [0, 1, 2, 3];

const time = (steps: number): string => { const s = Math.floor(steps / STEP_HZ); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class ReplayScene implements Scene {
  /** The scene the film is shown in. Never the player's own game: it does not save. */
  readonly play: PlayScene;
  /** Steps of the film shown so far. */
  at: number;
  playing = true;
  private menu = { index: HOLD };
  /** Where a finger is holding the track, as steps into the film, or null. */
  private drag: number | null = null;

  /**
   * `from` is the scene the film was opened from, which closing it goes back to. `own`: the film is of that scene's
   * game, so a game taken over from it is that game gone back in time, and saves if that one does.
   */
  constructor(private film: Film, private from: PlayScene, private own: boolean, at = 0) {
    this.at = Math.max(0, Math.min(at, film.length));
    this.play = new PlayScene(film.worldAt(this.at), { keep: false });
  }

  /** How long the film is, in steps. */
  get length(): number { return this.film.length; }

  private bar(): Rect { return { x: Math.round((view.w - 420) / 2), y: H - BAR_H - 6, w: 420, h: BAR_H }; }
  private track(): Rect { const b = this.bar(); return { x: b.x + 16, y: b.y + 29, w: b.w - 32, h: TRACK_H }; }
  private buttons(): Rect[] {
    const b = this.bar();
    let x = b.x + Math.round((b.w - WIDTHS.reduce((sum, w) => sum + w, 0) - GAP * (WIDTHS.length - 1)) / 2);
    return WIDTHS.map(w => { const r = { x, y: b.y + 50, w, h: 26 }; x += w + GAP; return r; });
  }

  update(): void { this.step(readControls().ui); }

  /** One step: the bar's input, then the film's next step. */
  step(ui: UiInput): void {
    if (ui.cancel) { this.close(); return; }
    if (this.dragged(ui)) return;
    if (ui.left) this.seek(this.at - SKIP);
    if (ui.right) this.seek(this.at + SKIP);
    const chosen = menuInput(this.menu, ui, this.buttons());
    if (chosen === BACK) this.seek(this.at - SKIP);
    else if (chosen === HOLD) { if (this.at >= this.film.length) this.seek(0); this.playing = !this.playing; }
    else if (chosen === ON) this.seek(this.at + SKIP);
    else if (chosen === TAKE) { this.take(); return; }
    else if (chosen !== null) { this.close(); return; }
    if (this.playing) this.next();
  }

  /** A finger on the track holds the film and shows where it will go on from. True while it does. */
  private dragged(ui: UiInput): boolean {
    const t = this.track(), reach = { x: t.x - 8, y: t.y - 14, w: t.w + 16, h: t.h + 22 };
    const point = ui.point ?? null, began = ui.tap && inRect(ui.tap, reach) ? ui.tap : null;
    if (this.drag === null && !began) return false;
    const p = point ?? ui.drop ?? began;
    if (p) this.drag = Math.round(Math.max(0, Math.min(1, (p.x - t.x) / t.w)) * this.film.length);
    if (point) return true;
    if (this.drag !== null) this.seek(this.drag);
    this.drag = null;
    return true;
  }

  private next(): void {
    const intent = this.film.intentAt(this.at);
    if (!intent) { this.playing = false; return; }
    this.film.pass(this.at, this.play.world);
    this.play.advance(intent);
    this.at++;
    // what a step opens over the world (a line of talk, the day's summary, a look at the gate) is not part of the film
    this.play.overlays.clear();
    this.play.cut = null;
  }

  /** Show the film as it stands after this many steps. */
  seek(at: number): void {
    this.at = Math.max(0, Math.min(at, this.film.length));
    this.play.show(this.film.worldAt(this.at));
  }

  /** Go on playing from what is showing. */
  private take(): void { setScene(new PlayScene(this.film.worldAt(this.at), { keep: this.own && this.from.keeps })); }
  private close(): void { setScene(this.from); }

  /** The page is being hidden: the game the film was opened from saves, as it would have. */
  leave(): void { this.from.leave(); }

  draw(c: Ctx): void {
    this.play.draw(c);
    const t = this.track(), shown = (this.drag ?? this.at) / Math.max(1, this.film.length);
    panel(c, 'panel_parchment', this.bar());
    c.fillStyle = kitColor('text_muted', '#6b5a48'); c.fillRect(t.x, t.y, t.w, t.h);
    c.fillStyle = kitColor('text', '#2b1d12'); c.fillRect(t.x, t.y, Math.round(t.w * shown), t.h);
    c.fillRect(t.x + Math.round(t.w * shown) - 2, t.y - 4, 5, t.h + 8);
    drawButtons(c, this.buttons(), this.menu.index);
  }

  drawText(c: Ctx): void {
    const b = this.bar(), t = this.track(), w = this.play.world;
    // the game's own words are drawn over every picture, so they are kept out of the bar
    c.save();
    c.beginPath(); c.rect(0, 0, view.w, H); c.rect(b.x, b.y, b.w, b.h); c.clip('evenodd');
    this.play.drawText(c);
    c.restore();
    label(c, `${time(this.drag ?? this.at)} / ${time(this.film.length)}`, t.x, b.y + 21);
    label(c, `Day ${w.time.day}, ${clockText(w.time.minutes)}`, t.x + t.w, b.y + 21, { align: 'right' });
    drawButtonText(c, this.buttons(), ['-5 s', this.playing ? 'Hold' : 'Play', '+5 s', 'Play from here', 'Close'], this.menu.index);
  }
}
