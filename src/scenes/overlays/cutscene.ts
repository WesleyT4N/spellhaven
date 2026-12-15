// A look away from the mage: black bars close in, the view slides to another spot of the area, a few lines show
// under it one at a time, and the view slides back. The world waits meanwhile, as under any overlay. The play scene
// opens one for the signs of a defense night (the scout at the east gate, and the gate again at dusk).
//
// Whoever is seen there is not in the World: they are stand-ins this overlay hands the play scene to draw with
// the rest (PlayScene.cut), gone again when it closes. Nothing here changes the game.
import { H, view, type Ctx } from '../../engine/gfx';
import type { Actor } from '../../game/actors';
import type { UiInput } from '../controls';
import { hintFor } from '../settings';
import { label } from '../ui';
import { wrapText } from './talk';
import type { Overlay } from './overlay';

/** What the play scene draws for a cutscene: where the view is centred, in map pixels, and who stands there. */
export interface Cut { x: number; y: number; extras: Actor[] }
/** The scene's side of it: the slot the cutscene fills while it runs. */
export interface CutHost { cut: Cut | null }

/** Someone seen in a cutscene. With `flees`, they run off that way (pixels a step) once the last line is read. */
export interface CutActor { actor: Actor; flees?: { x: number; y: number } }

/** Steps: the bars closing, the slide out, the least a line stays, a line by itself, running off, the slide back. */
const BARS = 20, OUT = 80, LINE_MIN = 20, LINE_AUTO = 240, FLEE = 50, BACK = 50;
const BAR_H = 34, TEXT_SIZE = 18, LINE_H = 20;
const ease = (k: number): number => k * k * (3 - 2 * k);

export class CutsceneOverlay implements Overlay {
  private phase: 'bars' | 'out' | 'lines' | 'flee' | 'back' | 'open' = 'bars';
  private t = 0;
  private page = 0;

  /** `from` is where the view starts and ends (the mage), `to` where it looks. */
  constructor(private host: CutHost, private from: { x: number; y: number }, private to: { x: number; y: number }, private lines: string[], private cast: CutActor[]) {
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
        if ((press && this.t >= LINE_MIN) || this.t >= LINE_AUTO) {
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
    c.font = `${TEXT_SIZE}px "Jersey 10", monospace`;
    const rows = wrapText(s => c.measureText(s).width, text, Math.min(view.w - 60, 440));
    c.globalAlpha = Math.min(1, this.t / 20);
    let y = H - BAR_H - 22 + Math.round((BAR_H + 22 - rows.length * LINE_H) / 2) + 14;
    for (const row of rows) { label(c, row, view.w / 2, y, { size: TEXT_SIZE, align: 'center', color: 'cream' }); y += LINE_H; }
    c.globalAlpha = 0.6;
    label(c, hintFor('interact'), view.w - 12, H - 8, { align: 'right', color: 'cream' });
    c.globalAlpha = 1;
  }
}
