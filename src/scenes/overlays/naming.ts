// The naming screens. One names the mage as a new game begins, from the title: the script's name for him is written
// in, the player types any other, and it can be closed to go back to the title. The other is Maren asking what the
// town should be called: it cannot be closed without a name, and the play scene opens it whenever the story is
// waiting for one (the 'name' beat); its arrows (keys, or two buttons) step through a few ideas too. On either the
// name is typed on a keyboard, or on a phone's own keyboard: a text field lies over the box the name is drawn in
// (engine/input.ts), and tapping it opens the keyboard. While that covers the lower part of the screen, the box keeps to
// what is left in sight above it (engine/keyboardRoom.ts).
import { view, type Ctx } from '../../engine/gfx';
import { textField, textFieldDone } from '../../engine/input';
import { shownRows } from '../../engine/keyboardRoom';
import { NAME_MAX, TOWN_NAMES } from '../../game/data/story';
import { line } from '../../game/script';
import { cleanName } from '../../game/story';
import type { UiInput } from '../controls';
import { dim, tappedOutside } from '../menu';
import { inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

/** What a key types: letters, and the three marks a name may carry. */
function typed(code: string): string | null {
  if (/^Key[A-Z]$/.test(code)) return code.charAt(3).toLowerCase();
  return code === 'Space' ? ' ' : code === 'Minus' ? '-' : code === 'Quote' ? '\'' : null;
}

/** A name as it is being typed: the letters and marks a name may carry, a capital at the start of each word, no more than NAME_MAX. */
export function typedName(raw: string): string {
  const s = raw.replace(/[^A-Za-z' -]/g, '').replace(/^[^A-Za-z]+/, '').replace(/(^|[ -])([a-z])/g, (_, at: string, ch: string) => at + ch.toUpperCase());
  return s.slice(0, NAME_MAX);
}

/** What is being named: the mage, as a new game begins, or the town, when Maren asks. */
export type Naming = 'mage' | 'town';

export class NameOverlay implements Overlay {
  /** The ideas the arrows go through: none for the mage, whose name is only typed. */
  private readonly ideas: readonly string[];
  private name: string;
  /** Which idea is showing, or -1 once the player has typed something of their own. */
  private idea = 0;
  /** The first key typed replaces the idea on show instead of adding to it. */
  private fresh = true;
  private t = 0;

  /** `onName` is called once with the name chosen. */
  constructor(private readonly what: Naming, private onName: (name: string) => void) {
    this.ideas = what === 'mage' ? [] : TOWN_NAMES;
    this.name = what === 'mage' ? line('names.mage') : this.ideas[0] ?? '';
  }

  /** The mage's screen is only a heading over the name: Maren's has her question and a line under it too. */
  private tall(): number { return this.what === 'mage' ? 150 : 184; }
  /** A phone's keyboard leaves no room for the whole of it: then the name and the button share one row, and the line under them goes. */
  private low(): boolean { return shownRows() < this.tall() + 8; }
  private box(): Rect {
    const low = this.low(), w = !low ? 300 : this.what === 'mage' ? 410 : 460, h = !low ? this.tall() : this.what === 'mage' ? 92 : 110;
    return { x: Math.round(view.w / 2) - w / 2, y: Math.max(2, Math.round(shownRows() / 2 - h / 2)), w, h };
  }
  private field(): Rect {
    const b = this.box(), mage = this.what === 'mage';
    if (this.low()) return { x: b.x + (mage ? 18 : 52), y: b.y + b.h - 50, w: mage ? 226 : 192, h: 34 };
    return mage ? { x: b.x + 40, y: b.y + 52, w: 220, h: 34 } : { x: b.x + 54, y: b.y + 66, w: 192, h: 34 };
  }
  private arrows(): [Rect, Rect] { const f = this.field(); return [{ x: f.x - 38, y: f.y + 2, w: 30, h: 30 }, { x: f.x + f.w + 8, y: f.y + 2, w: 30, h: 30 }]; }
  private button(): Rect {
    const b = this.box(), f = this.field();
    return this.low() ? { x: b.x + b.w - 18 - 136, y: f.y + 1, w: 136, h: 32 } : { x: b.x + 75, y: b.y + b.h - 46, w: 150, h: 28 };
  }

  /** The options menu's flag: every key is text here, so none of them is a shortcut. */
  capturing(): boolean { return true; }

  private turn(by: number): void {
    const n = this.ideas.length;
    if (!n) return;
    this.idea = ((this.idea < 0 ? (by > 0 ? -1 : 0) : this.idea) + by + n) % n;
    this.name = this.ideas[this.idea] ?? '';
    this.fresh = true;
  }

  update(ui: UiInput): 'close' | void {
    this.t++;
    // the mage's screen goes back to the title; the town's must be answered
    if (this.what === 'mage' && (ui.cancel || tappedOutside(ui, this.box()))) return 'close';
    // what was typed into the text field over the name (a phone's keyboard, or a real one while the field has it)
    const typedIn = textField(this.field(), this.name, NAME_MAX);
    if (typedIn !== null) { this.name = typedName(typedIn); this.fresh = false; this.idea = -1; }
    const keys = ui.keys ?? [], [prev, next] = this.arrows(), arrows = this.ideas.length > 0;
    for (const code of keys) {
      const ch = typed(code);
      if (code === 'ArrowLeft') { if (arrows) this.turn(-1); }
      else if (code === 'ArrowRight') { if (arrows) this.turn(1); }
      else if (code === 'Backspace') { this.name = this.fresh ? '' : this.name.slice(0, -1); this.fresh = false; this.idea = -1; }
      else if (ch !== null) {
        const base = this.fresh ? '' : this.name;
        // a capital at the start of the name and of each word, as a name is written
        const letter = /[a-z]/.test(ch) && (base === '' || /[ -]$/.test(base)) ? ch.toUpperCase() : ch;
        if (base.length < NAME_MAX && !(base === '' && !/[A-Za-z]/.test(letter))) this.name = base + letter;
        else this.name = base;
        this.fresh = false; this.idea = -1;
      }
    }
    if (arrows && ui.tap && inRect(ui.tap, prev)) this.turn(-1);
    else if (arrows && ui.tap && inRect(ui.tap, next)) this.turn(1);
    const done = textFieldDone() || keys.includes('Enter') || keys.includes('NumpadEnter') || (ui.tap !== null && inRect(ui.tap, this.button()));
    const name = cleanName(this.name);
    if (done && name) { this.onName(name); return 'close'; }
  }

  draw(c: Ctx): void {
    dim(c);
    panel(c, 'panel_parchment', this.box());
    panel(c, 'panel_note', this.field());
    if (this.ideas.length) for (const r of this.arrows()) panel(c, 'button_secondary', r);
    panel(c, cleanName(this.name) ? 'button_primary' : 'button_secondary', this.button());
  }

  drawText(c: Ctx): void {
    const b = this.box(), f = this.field(), btn = this.button(), mid = b.x + b.w / 2, [prev, next] = this.arrows(), low = this.low();
    if (this.what === 'mage') label(c, line('screen.mage.title'), mid, b.y + (low ? 31 : 36), { size: low ? 28 : 32, align: 'center' });
    else {
      label(c, line('screen.name.title'), mid, b.y + (low ? 29 : 36), { size: low ? 28 : 32, align: 'center' });
      label(c, line('screen.name.prompt'), mid, b.y + (low ? 48 : 54), { align: 'center', color: 'text_muted' });
      if (!low) label(c, line('screen.name.help'), mid, b.y + 122, { align: 'center', color: 'text_muted', size: 14 });
    }
    // the name, with a caret that blinks after it
    const caret = Math.floor(this.t / 30) % 2 === 0 && this.name.length < NAME_MAX ? '_' : '';
    label(c, this.name + caret, f.x + f.w / 2, f.y + 23, { size: 20, align: 'center' });
    if (this.ideas.length) {
      label(c, '<', prev.x + prev.w / 2, prev.y + 20, { align: 'center' });
      label(c, '>', next.x + next.w / 2, next.y + 20, { align: 'center' });
    }
    label(c, line('screen.name.confirm'), btn.x + btn.w / 2, btn.y + (low ? 21 : 19), { align: 'center', color: cleanName(this.name) ? 'cream' : 'text' });
  }
}
