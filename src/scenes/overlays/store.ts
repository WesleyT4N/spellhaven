// The general store's screen: a shelf to buy from and the bag to sell from. The play scene opens it when the mage
// uses the stall. It only asks: each trade is an `Act` handed to the play scene, which steps the World with it, and
// the rules in game/store.ts decide. What came of it comes back through onEvents. Works by key and by tap.
import { assetImage } from '../../engine/assets';
import { H, view, type Ctx } from '../../engine/gfx';
import { countItem } from '../../game/bag';
import type { ItemRow } from '../../game/data/items';
import type { GameEvent } from '../../game/events';
import type { Act } from '../../game/intent';
import { sellable, stock } from '../../game/store';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { icon, inRect, kitSprite, label, panel, type Rect } from '../ui';
import { wrap } from './bag';
import type { Overlay } from './overlay';
import { hintFor } from '../settings';

const ROW_H = 24, ROWS = 7, LIST_W = 214, SIDE_W = 160, PAD = 10;

/** What an item does when eaten or drunk, in words: "Restores 12 health and 12 mana." Empty for an ingredient. */
export function useLine(row: ItemRow): string {
  const hp = (row.use ?? []).reduce((n, fx) => n + (fx.heal ?? 0), 0), mana = (row.use ?? []).reduce((n, fx) => n + (fx.mana ?? 0), 0);
  const parts = [hp ? `${hp} health` : '', mana ? `${mana} mana` : ''].filter(Boolean);
  return parts.length ? `Restores ${parts.join(' and ')}.` : '';
}

/** Why the rules said no, in the storekeeper's words. */
const REFUSED: Record<string, string> = {
  gold: 'Not enough gold for that.', items: 'You have none left to sell.', closed: 'The store is shut for the night.', far: 'Step up to the stall.',
};

export class StoreOverlay implements Overlay {
  tab: 'buy' | 'sell' = 'buy';
  selected = 0;
  /** The last thing that happened here, shown along the bottom. */
  message = '';

  constructor(private world: World, private act: (a: Act) => void) {}

  private rows(): ItemRow[] { return this.tab === 'buy' ? stock() : sellable(this.world); }
  private box(): Rect {
    const w = PAD * 3 + LIST_W + SIDE_W, h = 58 + ROWS * ROW_H + PAD * 2 + 22;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2) - 6, w, h };
  }
  private tabBox(i: number): Rect { const b = this.box(); return { x: b.x + PAD + i * 74, y: b.y + 30, w: 70, h: 22 }; }
  private listBox(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + 56, w: LIST_W, h: ROWS * ROW_H + PAD }; }
  private sideBox(): Rect { const l = this.listBox(); return { x: l.x + l.w + PAD, y: l.y, w: SIDE_W, h: l.h }; }
  private rowBox(i: number): Rect { const l = this.listBox(); return { x: l.x + 5, y: l.y + 5 + i * ROW_H, w: l.w - 10, h: ROW_H }; }
  private button(): Rect { const s = this.sideBox(); return { x: s.x + 12, y: s.y + s.h - 34, w: s.w - 24, h: 24 }; }

  private setTab(tab: 'buy' | 'sell'): void { if (tab !== this.tab) { this.tab = tab; this.selected = 0; this.message = ''; } }
  private trade(): void {
    const row = this.rows()[this.selected];
    if (row) this.act({ kind: this.tab, item: row.id });
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    if (ui.left) this.setTab('buy');
    if (ui.right) this.setTab('sell');
    const n = this.rows().length;
    if (ui.up && this.selected > 0) this.selected--;
    if (ui.down && this.selected < n - 1) this.selected++;
    if (ui.confirm) this.trade();
    if (ui.tap) {
      const tap = ui.tap;
      if (!inRect(tap, this.box())) return 'close';
      if (inRect(tap, this.tabBox(0))) this.setTab('buy');
      else if (inRect(tap, this.tabBox(1))) this.setTab('sell');
      else if (inRect(tap, this.button())) this.trade();
      else for (let i = 0; i < Math.min(n, ROWS); i++) if (inRect(tap, this.rowBox(i))) this.selected = i;
    }
    this.selected = Math.max(0, Math.min(this.selected, this.rows().length - 1));
  }

  /** What the World said about the trade just asked for. */
  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'bought') this.message = `Bought for ${e.gold} gold.`;
      else if (e.type === 'sold') this.message = `Sold for ${e.gold} gold.`;
      else if (e.type === 'act-refused') this.message = REFUSED[e.reason] ?? 'That cannot be done.';
    }
    this.selected = Math.max(0, Math.min(this.selected, this.rows().length - 1));
  }

  private itemIcon(c: Ctx, row: ItemRow, cx: number, cy: number, scale: number): void {
    const img = assetImage(kitSprite(row.icon));
    if (img) c.drawImage(img, Math.round(cx - img.width * scale / 2), Math.round(cy - img.height * scale / 2), img.width * scale, img.height * scale);
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(0, 0, view.w, H);
    const b = this.box(), side = this.sideBox(), rows = this.rows();
    panel(c, 'panel_wood', b);
    panel(c, this.tab === 'buy' ? 'button_primary' : 'button_secondary', this.tabBox(0));
    panel(c, this.tab === 'sell' ? 'button_primary' : 'button_secondary', this.tabBox(1));
    panel(c, 'panel_parchment_flat', this.listBox());
    panel(c, 'panel_parchment_flat', side);
    icon(c, 'icon_coin', b.x + b.w - PAD - 60, b.y + 12);
    rows.slice(0, ROWS).forEach((row, i) => {
      const r = this.rowBox(i);
      if (i === this.selected) panel(c, 'select_ring_30', { x: r.x - 1, y: r.y, w: r.w + 2, h: r.h });
      this.itemIcon(c, row, r.x + 14, r.y + ROW_H / 2, 1);
      icon(c, 'icon_coin', r.x + r.w - 44, r.y + 9);
    });
    const chosen = rows[this.selected];
    if (chosen) {
      panel(c, 'slot_42', { x: side.x + 10, y: side.y + 10, w: 42, h: 42 });
      this.itemIcon(c, chosen, side.x + 31, side.y + 31, 2);
      panel(c, 'button_primary', this.button());
    }
  }

  drawText(c: Ctx): void {
    const b = this.box(), side = this.sideBox(), rows = this.rows(), w = this.world;
    label(c, 'General store', b.x + PAD + 4, b.y + 22, { size: 24, color: 'cream', outline: true });
    label(c, String(w.progress.gold), b.x + b.w - PAD - 48, b.y + 20, { color: 'cream', outline: true });
    label(c, 'Esc: leave', b.x + b.w - PAD - 4, b.y + 44, { align: 'right', color: 'cream', outline: true });
    (['Buy', 'Sell'] as const).forEach((name, i) => { const t = this.tabBox(i); label(c, name, t.x + t.w / 2, t.y + 15, { align: 'center', color: 'cream' }); });
    rows.slice(0, ROWS).forEach((row, i) => {
      const r = this.rowBox(i), have = countItem(w.bag, row.id);
      label(c, row.name, r.x + 28, r.y + 16);
      if (have) label(c, `x${have}`, r.x + r.w - 54, r.y + 16, { align: 'right', color: 'text_muted' });
      label(c, String(this.tab === 'buy' ? row.buy : row.sell), r.x + r.w - 6, r.y + 16, { align: 'right' });
    });
    if (!rows.length) label(c, 'Nothing in your pack to sell.', this.listBox().x + 12, this.listBox().y + 24, { color: 'text_muted' });
    const chosen = rows[this.selected];
    if (chosen) {
      label(c, chosen.name, side.x + 60, side.y + 28, { size: 20 });
      label(c, `In the pack: ${countItem(w.bag, chosen.id)}`, side.x + 60, side.y + 44, { color: 'text_muted' });
      c.font = '16px "Jersey 10", monospace';
      const lines = wrap(`${chosen.about} ${this.tab === 'buy' ? '' : useLine(chosen)}`.trim(), side.w - 20, s => c.measureText(s).width);
      lines.slice(0, 5).forEach((line, i) => label(c, line, side.x + 10, side.y + 72 + i * 14));
      const btn = this.button(), price = this.tab === 'buy' ? chosen.buy : chosen.sell;
      label(c, `${this.tab === 'buy' ? 'Buy' : 'Sell'} one for ${price}`, btn.x + btn.w / 2, btn.y + 16, { align: 'center', color: 'cream' });
    }
    label(c, this.message || `${hintFor('left')} ${hintFor('right')}: buy or sell     ${hintFor('up')} ${hintFor('down')}: choose     Enter: trade one`, b.x + PAD + 4, b.y + b.h - 10, { color: 'cream', outline: true });
  }
}
