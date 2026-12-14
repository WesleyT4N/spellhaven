// The naming screen: Maren asks what the town should be called. The name can be typed on a keyboard, or picked
// from a few ideas with the arrows (keys, or the two buttons, which is how a touch screen does it). It cannot be
// closed without a name: the play scene opens it whenever the story is waiting for one (the 'name' beat).
import { H, view, type Ctx } from '../../engine/gfx';
import { NAME_MAX, TOWN_NAMES } from '../../game/data/story';
import { line } from '../../game/script';
import { cleanName } from '../../game/story';
import type { UiInput } from '../controls';
import { inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

/** What a key types: letters, and the three marks a name may carry. */
function typed(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code[3].toLowerCase();
  return code === 'Space' ? ' ' : code === 'Minus' ? '-' : code === 'Quote' ? '\'' : null;
}

export class NameTownOverlay implements Overlay {
  private name = TOWN_NAMES[0];
  /** Which idea is showing, or -1 once the player has typed something of their own. */
  private idea = 0;
  /** The first key typed replaces the idea on show instead of adding to it. */
  private fresh = true;
  private t = 0;

  /** `onName` is called once with the name chosen. */
  constructor(private onName: (name: string) => void) {}

  private box(): Rect { return { x: Math.round(view.w / 2) - 150, y: H / 2 - 92, w: 300, h: 184 }; }
  private field(): Rect { const b = this.box(); return { x: b.x + 54, y: b.y + 66, w: 192, h: 34 }; }
  private arrows(): [Rect, Rect] { const f = this.field(); return [{ x: f.x - 38, y: f.y + 2, w: 30, h: 30 }, { x: f.x + f.w + 8, y: f.y + 2, w: 30, h: 30 }]; }
  private button(): Rect { const b = this.box(); return { x: b.x + 75, y: b.y + 138, w: 150, h: 28 }; }

  /** The options menu's flag: every key is text here, so none of them is a shortcut. */
  capturing(): boolean { return true; }

  private turn(by: number): void {
    this.idea = ((this.idea < 0 ? (by > 0 ? -1 : 0) : this.idea) + by + TOWN_NAMES.length) % TOWN_NAMES.length;
    this.name = TOWN_NAMES[this.idea];
    this.fresh = true;
  }

  update(ui: UiInput): 'close' | void {
    this.t++;
    const keys = ui.keys ?? [], [prev, next] = this.arrows();
    for (const code of keys) {
      const ch = typed(code);
      if (code === 'ArrowLeft') this.turn(-1);
      else if (code === 'ArrowRight') this.turn(1);
      else if (code === 'Backspace') { this.name = this.fresh ? '' : this.name.slice(0, -1); this.fresh = false; this.idea = -1; }
      else if (ch !== null) {
        const base = this.fresh ? '' : this.name;
        // a capital at the start of the name and of each word, as a place name is written
        const letter = /[a-z]/.test(ch) && (base === '' || /[ -]$/.test(base)) ? ch.toUpperCase() : ch;
        if (base.length < NAME_MAX && !(base === '' && !/[A-Za-z]/.test(letter))) this.name = base + letter;
        else this.name = base;
        this.fresh = false; this.idea = -1;
      }
    }
    if (ui.tap && inRect(ui.tap, prev)) this.turn(-1);
    else if (ui.tap && inRect(ui.tap, next)) this.turn(1);
    const done = keys.includes('Enter') || keys.includes('NumpadEnter') || (ui.tap !== null && inRect(ui.tap, this.button()));
    const name = cleanName(this.name);
    if (done && name) { this.onName(name); return 'close'; }
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(0, 0, view.w, H);
    panel(c, 'panel_parchment', this.box());
    panel(c, 'panel_note', this.field());
    for (const r of this.arrows()) panel(c, 'button_secondary', r);
    panel(c, cleanName(this.name) ? 'button_primary' : 'button_secondary', this.button());
  }

  drawText(c: Ctx): void {
    const b = this.box(), f = this.field(), btn = this.button(), mid = b.x + b.w / 2, [prev, next] = this.arrows();
    label(c, line('screen.name.title'), mid, b.y + 36, { size: 32, align: 'center' });
    label(c, line('screen.name.prompt'), mid, b.y + 54, { align: 'center', color: 'text_muted' });
    // the name, with a caret that blinks after it
    const caret = Math.floor(this.t / 30) % 2 === 0 && this.name.length < NAME_MAX ? '_' : '';
    label(c, this.name + caret, f.x + f.w / 2, f.y + 23, { size: 20, align: 'center' });
    label(c, '<', prev.x + prev.w / 2, prev.y + 20, { align: 'center' });
    label(c, '>', next.x + next.w / 2, next.y + 20, { align: 'center' });
    label(c, line('screen.name.help'), mid, b.y + 122, { align: 'center', color: 'text_muted', size: 14 });
    label(c, line('screen.name.confirm'), btn.x + btn.w / 2, btn.y + 19, { align: 'center', color: cleanName(this.name) ? 'cream' : 'text' });
  }
}
