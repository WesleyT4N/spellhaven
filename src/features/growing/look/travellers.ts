// The choice between the two travellers on the square (../rules/town.ts): each with their face, what they would build
// and the spells it answers to, side by side. Asking one to stay sends the other on their way for good, so a tap or
// the key first picks a card, and the button on the picked card settles it. Works by key and by tap; it only asks
// ('welcome'), and the rules decide.
import { assetImage } from '../../../engine/assets';
import { sprite, H, view, type Ctx } from '../../../engine/gfx';
import { touchActive } from '../../../engine/input';
import { NEWCOMERS, type Element, type NewcomerRow } from '../rules/tables';
import type { Act } from '../../../game/intent';
import { line } from '../../../game/script';
import type { UiInput } from '../../../scenes/controls';
import { dim, tappedOutside } from '../../../scenes/menu';
import { hintFor } from '../../../scenes/settings';
import { fitWrap, icon, inRect, label, panel, type Rect } from '../../../scenes/ui';
import type { Overlay } from '../../../scenes/overlays/overlay';

const W = 440, HIGH = 292, HEAD = 34, PAD = 12, GAP = 10;
const RUNE: Record<Element, string> = { fire: 'rune_ember_20', water: 'rune_tide_20', earth: 'rune_root_20', wind: 'rune_gale_20' };
/** What each building's magic is good for, as icons: the gate's are the ways its runes lead, in the runes' order (tables.ts, WAYS). */
const GIVES: Record<string, readonly string[]> = { bathhouse: ['icon_heart', 'icon_mana_drop'], waygate: ['gate_w', 'gate_s', 'gate_n', 'gate_e'] };

export class TravellersOverlay implements Overlay {
  selected: number;

  /** `first` is the one he spoke to. */
  constructor(first: string, private act: (a: Act) => void) { this.selected = Math.max(0, NEWCOMERS.findIndex(n => n.id === first)); }

  private box(): Rect { return { x: Math.round((view.w - W) / 2), y: Math.round((H - HIGH) / 2), w: W, h: HIGH }; }
  private card(i: number): Rect { const b = this.box(), w = (W - PAD * 2 - GAP) / 2; return { x: b.x + PAD + i * (w + GAP), y: b.y + HEAD, w, h: HIGH - HEAD - PAD }; }
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  private button(i: number): Rect { const r = this.card(i); return { x: r.x + r.w / 2 - 48, y: r.y + r.h - 34, w: 96, h: 24 }; }
  private keycap(r: Rect, key: string): Rect { const w = key.length > 1 ? 24 : 14; return { x: r.x - w + 6, y: r.y + r.h - 9, w, h: 12 }; }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.box())) return 'close';
    if (ui.left) this.selected = 0;
    if (ui.right) this.selected = NEWCOMERS.length - 1;
    if (ui.confirm) return this.ask();
    const tap = ui.tap;
    if (!tap) return;
    if (inRect(tap, this.closeBox())) return 'close';
    if (inRect(tap, this.button(this.selected))) return this.ask();
    const i = NEWCOMERS.findIndex((_, n) => inRect(tap, this.card(n)));
    if (i >= 0) this.selected = i;
  }
  private ask(): 'close' | void {
    const who = NEWCOMERS[this.selected];
    if (!who) return;
    this.act({ kind: 'welcome', who: who.id });
    return 'close';
  }

  draw(c: Ctx): void {
    dim(c);
    panel(c, 'panel_wood', this.box());
    const close = this.closeBox();
    panel(c, 'button_secondary', close);
    if (!touchActive()) panel(c, 'keycap', this.keycap(close, 'Esc'));
    NEWCOMERS.forEach((n, i) => this.drawCard(c, n, i));
  }
  private drawCard(c: Ctx, n: NewcomerRow, i: number): void {
    const r = this.card(i), chosen = i === this.selected;
    if (chosen) panel(c, 'select_ring_30', { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 });
    panel(c, 'panel_parchment_flat', r);
    panel(c, 'portrait_frame_32', { x: r.x + 10, y: r.y + 10, w: 52, h: 52 });
    sprite(c, `props/${n.id}.png`, r.x + 12, r.y + 11);
    // the building at half its size
    const art = assetImage(`props/${n.building}.png`);
    if (art) {
      const w = Math.round(art.width / 2), h = Math.round(art.height / 2);
      c.drawImage(art, Math.round(r.x + r.w - 12 - w), Math.round(r.y + 100 - h), w, h);
    }
    // the runes that wake it, and what it gives
    const wakes = n.boon.wakes, gives = GIVES[n.building] ?? [], y = r.y + 172;
    const runes = wakes.length * 22, all = runes + 22 + gives.length * 18, x = Math.round(r.x + (r.w - all) / 2);
    wakes.forEach((el, k) => icon(c, RUNE[el], x + k * 22, y - 2));
    gives.forEach((name, k) => icon(c, name, x + runes + 22 + k * 18, y + 1));
    if (!chosen) return;
    const b = this.button(i);
    panel(c, 'button_primary', b);
    if (!touchActive()) panel(c, 'keycap', this.keycap(b, hintFor('interact')));
  }

  drawText(c: Ctx): void {
    const b = this.box(), close = this.closeBox();
    label(c, line('growth.choose.title'), b.x + PAD + 2, b.y + 24, { size: 24, color: 'cream', outline: true });
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    if (!touchActive()) { const k = this.keycap(close, 'Esc'); label(c, 'Esc', k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
    NEWCOMERS.forEach((n, i) => {
      const r = this.card(i);
      label(c, n.name, r.x + 12, r.y + 82, { size: 20 });
      const text = fitWrap(c, line(`growth.${n.id}.offer`), r.w - 24, 16, 4, 14);
      text.lines.forEach((t, k) => label(c, t, r.x + 12, r.y + 116 + k * text.gap, { size: text.size }));
      const wakes = n.boon.wakes.length * 22, all = wakes + 22 + (GIVES[n.building]?.length ?? 0) * 18;
      label(c, '=', Math.round(r.x + (r.w - all) / 2) + wakes + 8, r.y + 187, { size: 20 });
      if (i !== this.selected) return;
      const btn = this.button(i);
      label(c, line('growth.choose.stay'), btn.x + btn.w / 2, btn.y + 16, { align: 'center', color: 'cream' });
      if (!touchActive()) { const key = hintFor('interact'), k = this.keycap(btn, key); label(c, key, k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
    });
  }
}
