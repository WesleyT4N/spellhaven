// The smith's order book: the tower's upgrades, what each costs, and the one being built. The play scene opens it
// when the mage uses the book at the smithy. Like the store's and the bench's, it only asks: the rules in
// game/upgrades.ts decide. Works by key and by tap.
import { H, view, type Ctx } from '../../engine/gfx';
import { countItem } from '../../game/bag';
import { itemRow } from '../../game/data/items';
import { UPGRADES } from '../../game/data/upgrades';
import type { GameEvent } from '../../game/events';
import type { Act } from '../../game/intent';
import { floorShut, hasUpgrade, orderBlock } from '../../game/upgrades';
import { line } from '../../game/script';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { fitSize, fitWrap, icon, iconCentred, inRect, label, panel, type Rect, uiFont } from '../ui';
import type { Overlay } from './overlay';
import { closeHint, dim, listMove, tappedOutside } from '../menu';
import { must } from '../../must';

const REFUSED: Record<string, string> = {
  gold: 'Not enough gold.', items: 'Not enough materials.', busy: 'Isolde is still working on your last order.', far: 'Step up to the book.',
  locked: 'Mend the alchemy bench first.', done: 'Your tower already has this.', closed: 'Isolde takes orders by day.',
};
const ROW_H = 22;

export class OrdersOverlay implements Overlay {
  selected = 0;
  message = '';

  constructor(private world: World, private act: (a: Act) => void) {}

  private box(): Rect { return { x: Math.round(view.w / 2) - 170, y: H / 2 - 124, w: 340, h: 244 }; }
  private list(): Rect { const b = this.box(); return { x: b.x + 10, y: b.y + 30, w: 128, h: b.h - 62 }; }
  private detail(): Rect { const b = this.box(); return { x: b.x + 142, y: b.y + 30, w: b.w - 152, h: b.h - 62 }; }
  private button(): Rect { const d = this.detail(); return { x: d.x + d.w / 2 - 60, y: d.y + d.h - 32, w: 120, h: 24 }; }
  private rowBox(i: number): Rect { const n = this.list(); return { x: n.x + 5, y: n.y + 8 + i * ROW_H, w: n.w - 10, h: ROW_H - 2 }; }

  private go(): void { this.act({ kind: 'order', upgrade: must(UPGRADES[this.selected], 'the chosen upgrade').id }); }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const before = this.selected;
    this.selected = listMove(ui, this.selected, UPGRADES.length);
    if (ui.confirm) this.go();
    if (tappedOutside(ui, this.box())) return 'close';
    if (ui.tap) {
      const tap = ui.tap;
      for (let i = 0; i < UPGRADES.length; i++) if (inRect(tap, this.rowBox(i))) this.selected = i;
      if (inRect(tap, this.button())) this.go();
    }
    if (this.selected !== before) this.message = '';
  }

  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'upgrade-ordered') this.message = 'Ordered. It will be ready by morning.';
      else if (e.type === 'act-refused' && e.act === 'order') this.message = this.first(e.reason) ?? REFUSED[e.reason] ?? 'That cannot be done.';
    }
  }

  /** For an upgrade whose floor of the tower does not stand yet (areas/floors.ts): that it has to be raised first. */
  private first(reason: string): string | null {
    const row = UPGRADES[this.selected];
    return reason === 'locked' && row && floorShut(this.world, row) ? line(this.world.floors.ruined ? 'raise.first' : 'raise.rest') : null;
  }

  /** What stands beside an upgrade's name in the list. */
  private status(id: string): string {
    return hasUpgrade(this.world, id) ? 'built' : this.world.tower.upgrades.order?.id === id ? 'by morning' : '';
  }

  draw(c: Ctx): void {
    dim(c);
    const b = this.box(), d = this.detail(), w = this.world, row = must(UPGRADES[this.selected], 'the chosen upgrade');
    panel(c, 'panel_wood', b);
    panel(c, 'panel_parchment_flat', this.list());
    panel(c, 'panel_parchment_flat', d);
    UPGRADES.forEach((_, i) => { if (i === this.selected) panel(c, 'select_ring_30', this.rowBox(i)); });
    if (this.status(row.id)) return;
    icon(c, 'icon_coin', d.x + 12, d.y + 84);
    row.items.forEach((it, i) => iconCentred(c, itemRow(it.item)?.icon ?? '', d.x + 16, d.y + 107 + i * 16, 1));
    panel(c, orderBlock(w, row) ? 'button_secondary' : 'button_primary', this.button());
  }

  drawText(c: Ctx): void {
    const b = this.box(), d = this.detail(), w = this.world, row = must(UPGRADES[this.selected], 'the chosen upgrade');
    // the bigger touch text leaves the title and the hint no room for each other: both give way
    const title = "Isolde's order book", hint = closeHint(undefined, 'leave'), size = fitSize(c, title, 190, 24);
    label(c, title, b.x + 14, b.y + 22, { size, color: 'cream', outline: true });
    c.font = uiFont(size);
    const room = b.w - 28 - 10 - c.measureText(title).width;
    label(c, hint, b.x + b.w - 14, b.y + 20, { size: fitSize(c, hint, room, 16), align: 'right', color: 'cream', outline: true });
    UPGRADES.forEach((u, i) => {
      const box = this.rowBox(i), st = this.status(u.id);
      label(c, u.name, box.x + 6, box.y + 14, { size: fitSize(c, u.name, box.w - (st ? 26 : 12), 16), color: st === 'built' ? 'text_muted' : 'text' });
      if (st) label(c, st === 'built' ? '✓' : '…', box.x + box.w - 6, box.y + 14, { align: 'right', color: 'text_muted' });
    });
    label(c, row.name, d.x + 10, d.y + 22, { size: 20 });
    const about = fitWrap(c, row.about, d.w - 20, 16, 3);
    about.lines.forEach((line, i) => label(c, line, d.x + 10, d.y + 42 + i * 14, { size: about.size }));
    const st = this.status(row.id);
    if (st) label(c, st === 'built' ? 'Built' : 'Ready by morning', d.x + 10, d.y + 96, { color: 'text_muted' });
    else {
      label(c, `${row.gold} gold`, d.x + 28, d.y + 92, { color: w.progress.gold >= row.gold ? 'text' : 'hp' });
      const own = (n: number): { size: number } => ({ size: fitSize(c, `(you have ${n})`, d.w - 96 - 8, 16) });
      label(c, `(you have ${w.progress.gold})`, d.x + 96, d.y + 92, { ...own(w.progress.gold), color: 'text_muted' });
      row.items.forEach((it, i) => {
        const have = countItem(w.bag, it.item);
        const need = `${it.count} ${itemRow(it.item)?.name ?? it.item}`;
        label(c, need, d.x + 28, d.y + 112 + i * 16, { size: fitSize(c, need, 64, 16), color: have >= it.count ? 'text' : 'hp' });
        label(c, `(you have ${have})`, d.x + 96, d.y + 112 + i * 16, { ...own(have), color: 'text_muted' });
      });
      const btn = this.button();
      label(c, 'Order', btn.x + btn.w / 2, btn.y + 16, { align: 'center', color: orderBlock(w, row) ? 'text' : 'cream' });
    }
    if (this.message) label(c, this.message, b.x + 14, b.y + b.h - 10, { color: 'cream', outline: true });
  }
}
