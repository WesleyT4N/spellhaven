// The general store's screen: a shelf to buy from and the bag to sell from. The play scene opens it when the mage
// uses the stall. It only asks: each trade is an `Act` handed to the play scene, which steps the World with it, and
// the rules in game/store.ts decide. What came of it comes back through onEvents. Works by key and by tap. What the store
// will have at the town's next level is at the end of the list, faint, with that level in place of its price.
import { H, view, type Ctx } from '../../engine/gfx';
import { touchActive } from '../../engine/input';
import { countItem } from '../../game/bag';
import type { ItemRow } from '../../game/data/items';
import type { GameEvent } from '../../game/events';
import type { Act } from '../../game/intent';
import { sellable, stock, type Good } from '../../game/store';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { ScrollList } from '../scrollList';
import { fitSize, fitWrap, icon, iconCentred, inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';
import { hintFor } from '../settings';
import { dim, tappedOutside } from '../menu';

const ROW_H = 24, ROWS = 8, LIST_W = 214, SIDE_W = 160, PAD = 10;

/** What eating or drinking an item gives back, as the screen's icons with numbers. None for an ingredient. */
export function gives(row: ItemRow): Array<{ icon: string; n: number }> {
  const sum = (of: 'heal' | 'mana'): number => (row.use ?? []).reduce((n, fx) => n + (fx[of] ?? 0), 0);
  return [{ icon: 'icon_heart', n: sum('heal') }, { icon: 'icon_mana_drop', n: sum('mana') }].filter(g => g.n > 0);
}

/** Why the rules said no, in the storekeeper's words. */
const REFUSED: Record<string, string> = {
  gold: 'Not enough gold for that.', items: 'You have none left to sell.', closed: 'The store is shut for the night.', far: 'Step up to the stall.',
};

export class StoreOverlay implements Overlay {
  tab: 'buy' | 'sell' = 'buy';
  readonly list = new ScrollList(() => this.listBox(), ROW_H, ROWS);
  /** The last thing that happened here, shown along the bottom. */
  message = '';

  constructor(private world: World, private act: (a: Act) => void) {}

  private rows(): Good[] { return this.tab === 'buy' ? stock(this.world) : sellable(this.world).map(row => ({ row, price: row.sell })); }
  private box(): Rect {
    const w = PAD * 3 + LIST_W + SIDE_W, h = 56 + ROWS * ROW_H + PAD * 2 + 16;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2) - 6, w, h };
  }
  private tabBox(i: number): Rect { const b = this.box(); return { x: b.x + PAD + i * 74, y: b.y + 30, w: 70, h: 22 }; }
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  private listBox(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + 56, w: LIST_W, h: ROWS * ROW_H + PAD }; }
  private sideBox(): Rect { const l = this.listBox(); return { x: l.x + l.w + PAD, y: l.y, w: SIDE_W, h: l.h }; }
  private button(): Rect { const s = this.sideBox(); return { x: s.x + 12, y: s.y + s.h - 34, w: s.w - 24, h: 24 }; }
  private keycap(r: Rect, key: string): Rect { const w = key.length > 1 ? 24 : 14; return { x: r.x - w + 6, y: r.y + r.h - 9, w, h: 12 }; }

  private setTab(tab: 'buy' | 'sell'): void { if (tab !== this.tab) { this.tab = tab; this.list.reset(); this.message = ''; } }
  private trade(): void {
    const good = this.rows()[this.list.selected];
    if (good && !good.from) this.act({ kind: this.tab, item: good.row.id });
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.box())) return 'close';
    if (ui.left) this.setTab('buy');
    if (ui.right) this.setTab('sell');
    this.list.update(ui, this.rows().length);
    if (ui.confirm) this.trade();
    const tap = ui.tap;
    if (!tap) return;
    if (inRect(tap, this.closeBox())) return 'close';
    if (inRect(tap, this.tabBox(0))) this.setTab('buy');
    else if (inRect(tap, this.tabBox(1))) this.setTab('sell');
    else if (inRect(tap, this.button())) this.trade();
  }

  /** What the World said about the trade just asked for. */
  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'bought') this.message = `Bought for ${e.gold} gold.`;
      else if (e.type === 'sold') this.message = `Sold for ${e.gold} gold.`;
      else if (e.type === 'act-refused') this.message = REFUSED[e.reason] ?? 'That cannot be done.';
    }
  }

  draw(c: Ctx): void {
    dim(c);
    const b = this.box(), side = this.sideBox(), rows = this.rows(), n = rows.length, close = this.closeBox();
    panel(c, 'panel_wood', b);
    panel(c, this.tab === 'buy' ? 'button_primary' : 'button_secondary', this.tabBox(0));
    panel(c, this.tab === 'sell' ? 'button_primary' : 'button_secondary', this.tabBox(1));
    panel(c, 'button_secondary', close);
    if (!touchActive()) panel(c, 'keycap', this.keycap(close, 'Esc'));
    panel(c, 'panel_parchment_flat', this.listBox());
    panel(c, 'panel_parchment_flat', side);
    icon(c, 'icon_coin', side.x + 4, b.y + 37);
    rows.forEach((good, i) => {
      if (!this.list.shown(i)) return;
      const r = this.list.row(i, n);
      if (i === this.list.selected) panel(c, 'select_ring_30', { x: r.x - 1, y: r.y, w: r.w + 2, h: r.h });
      c.globalAlpha = good.from ? 0.4 : 1;
      iconCentred(c, good.row.icon, r.x + 14, r.y + ROW_H / 2, 1);
      c.globalAlpha = 1;
      iconCentred(c, good.from?.icon ?? 'icon_coin', r.x + r.w - 40, r.y + ROW_H / 2);
    });
    this.list.drawBar(c, n);
    const chosen = rows[this.list.selected];
    if (!chosen) return;
    panel(c, 'slot_42', { x: side.x + 10, y: side.y + 10, w: 42, h: 42 });
    c.globalAlpha = chosen.from ? 0.5 : 1;
    iconCentred(c, chosen.row.icon, side.x + 31, side.y + 31, 2);
    c.globalAlpha = 1;
    icon(c, 'menu_bag', side.x + 60, side.y + 32);
    gives(chosen.row).forEach((g, k) => iconCentred(c, g.icon, side.x + 18 + k * 64, this.givesY(), 2));
    const btn = this.button();
    if (!chosen.from) {
      panel(c, 'button_primary', btn);
      if (!touchActive()) panel(c, 'keycap', this.keycap(btn, hintFor('interact')));
    }
    iconCentred(c, chosen.from?.icon ?? 'icon_coin', btn.x + btn.w / 2 + (chosen.from ? -10 : 8), btn.y + 12, chosen.from ? 2 : 1);
  }
  private givesY(): number { const btn = this.button(); return btn.y - 18; }

  drawText(c: Ctx): void {
    const b = this.box(), side = this.sideBox(), rows = this.rows(), n = rows.length, w = this.world, close = this.closeBox();
    label(c, 'General store', b.x + PAD + 4, b.y + 22, { size: 24, color: 'cream', outline: true });
    label(c, String(w.progress.gold), side.x + 17, b.y + 46, { color: 'cream', outline: true });
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    if (!touchActive()) this.keyText(c, close, 'Esc');
    (['Buy', 'Sell'] as const).forEach((name, i) => { const t = this.tabBox(i); label(c, name, t.x + t.w / 2, t.y + 15, { align: 'center', color: (i === 0) === (this.tab === 'buy') ? 'cream' : 'text' }); });
    rows.forEach((good, i) => {
      if (!this.list.shown(i)) return;
      const r = this.list.row(i, n), have = countItem(w.bag, good.row.id), color = good.from ? 'text_muted' : 'text';
      label(c, good.row.name, r.x + 28, r.y + 16, { color });
      if (have) label(c, `x${have}`, r.x + r.w - 54, r.y + 16, { align: 'right', color: 'text_muted' });
      label(c, String(good.from?.level ?? good.price), r.x + r.w - 6, r.y + 16, { align: 'right', color });
    });
    if (!n) label(c, 'Nothing in your pack to sell.', this.listBox().x + 12, this.listBox().y + 24, { color: 'text_muted' });
    const chosen = rows[this.list.selected];
    if (chosen) {
      label(c, chosen.row.name, side.x + 60, side.y + 26, { size: fitSize(c, chosen.row.name, side.w - 66, 20) });
      label(c, String(countItem(w.bag, chosen.row.id)), side.x + 84, side.y + 46, { color: 'text_muted' });
      const what = gives(chosen.row), text = fitWrap(c, chosen.row.about, side.w - 20, 16, what.length ? 5 : 7, 14);
      text.lines.forEach((t, i) => label(c, t, side.x + 10, side.y + 70 + i * text.gap, { size: text.size }));
      what.forEach((g, k) => label(c, `+${g.n}`, side.x + 32 + k * 64, this.givesY() + 5));
      const btn = this.button();
      if (chosen.from) label(c, String(chosen.from.level), btn.x + btn.w / 2 + 14, btn.y + 19, { size: 24, align: 'center' });
      else {
        label(c, this.tab === 'buy' ? 'Buy' : 'Sell', btn.x + btn.w / 2 - 2, btn.y + 16, { align: 'right', color: 'cream' });
        label(c, String(chosen.price), btn.x + btn.w / 2 + 16, btn.y + 16, { color: 'cream' });
        if (!touchActive()) this.keyText(c, btn, hintFor('interact'));
      }
    }
    label(c, this.message, b.x + PAD + 4, b.y + b.h - 8, { color: 'cream', outline: true });
  }
  private keyText(c: Ctx, r: Rect, key: string): void { const k = this.keycap(r, key); label(c, key, k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
}
