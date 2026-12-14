// The Craft tab of the bag screen: the things the mage can make from what is in his pack, and what each costs.
// For now that is the three defenses (data/wards.ts), from day 5. It only asks: making is an `Act` handed to the
// play scene, and the rules in game/defense.ts decide. What is made is an ordinary item: it goes in the pack and
// onto the hotbar. The bag screen (bag.ts) owns this panel, draws the tabs and switches between the two.
import { assetImage } from '../../engine/assets';
import { H, view, type Ctx } from '../../engine/gfx';
import { countItem } from '../../game/bag';
import { itemRow } from '../../game/data/items';
import { WARDS } from '../../game/data/wards';
import { DEFENSE, makeRefusal } from '../../game/defense';
import type { RefuseReason } from '../../game/events';
import type { Act } from '../../game/intent';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { inRect, kitSprite, label, panel, type Rect } from '../ui';
import { wrap } from './wrap';

/** Why a defense cannot be set down, in words, for toasts.ts. */
export const PLACE_REFUSED: Partial<Record<RefuseReason, string>> = {
  locked: 'You cannot set defenses yet.', far: 'Defenses can only be set in the town.', busy: 'Not while your hands are full.',
  full: `No more than ${DEFENSE.maxPlaced} defenses can stand at once.`, items: 'You have none of those. Make one first.',
  spot: 'It cannot stand there. Face some clear ground.', unknown: 'That is not a defense.',
};
/** Why a defense cannot be made, in words. */
export const MAKE_REFUSED: Partial<Record<RefuseReason, string>> = {
  locked: 'You cannot make defenses yet.', items: 'Something is missing from your pack.', unknown: 'That is not a defense.',
};
const ROW_H = 58;

export class CraftPanel {
  selected = 0;
  message = '';

  constructor(private world: World, private act: (a: Act) => void) {}

  box(): Rect { return { x: Math.round(view.w / 2) - 170, y: H / 2 - 125, w: 340, h: 250 }; }
  private inner(): Rect { const b = this.box(); return { x: b.x + 10, y: b.y + 30, w: b.w - 20, h: b.h - 54 }; }
  private rowBox(i: number): Rect { const n = this.inner(); return { x: n.x + 6, y: n.y + 6 + i * ROW_H, w: n.w - 12, h: ROW_H - 2 }; }

  /** Making one leaves the screen open, to make another. */
  private go(): void {
    const row = WARDS[this.selected], no = makeRefusal(this.world, row.id);
    if (no) { this.message = MAKE_REFUSED[no] ?? 'That cannot be done.'; return; }
    this.act({ kind: 'make', ward: row.id });
    this.message = `${row.name} made. It is on your hotbar.`;
  }

  update(ui: UiInput): 'close' | void {
    const rows = WARDS.length;
    if (ui.up && this.selected > 0) { this.selected--; this.message = ''; }
    if (ui.down && this.selected < rows - 1) { this.selected++; this.message = ''; }
    if (ui.confirm) return this.go();
    if (ui.tap) {
      const tap = ui.tap;
      if (!inRect(tap, this.box())) return 'close';
      for (let i = 0; i < rows; i++) if (inRect(tap, this.rowBox(i))) { if (this.selected === i) return this.go(); this.selected = i; this.message = ''; }
    }
  }

  private itemIcon(c: Ctx, name: string, cx: number, cy: number, scale: number): void {
    const img = assetImage(kitSprite(name));
    if (img) c.drawImage(img, Math.round(cx - img.width * scale / 2), Math.round(cy - img.height * scale / 2), img.width * scale, img.height * scale);
  }

  draw(c: Ctx): void {
    panel(c, 'panel_wood', this.box());
    panel(c, 'panel_parchment_flat', this.inner());
    WARDS.forEach((row, i) => {
      const box = this.rowBox(i);
      if (i === this.selected) panel(c, 'select_ring_30', box);
      panel(c, 'slot_34', { x: box.x + 5, y: box.y + 9, w: 34, h: 34 });
      this.itemIcon(c, row.icon, box.x + 22, box.y + 26, 2);
      row.cost.forEach((it, k) => this.itemIcon(c, itemRow(it.item)?.icon ?? '', box.x + 54 + k * 100, box.y + 47, 1));
    });
  }

  drawText(c: Ctx): void {
    const b = this.box(), w = this.world;
    WARDS.forEach((row, i) => {
      const box = this.rowBox(i), can = !makeRefusal(w, row.id);
      label(c, row.name, box.x + 46, box.y + 15, { size: 20, color: can ? 'text' : 'text_muted' });
      label(c, `Have ${countItem(w.bag, row.id)}`, box.x + box.w - 6, box.y + 15, { align: 'right', color: 'text_muted' });
      c.font = '12px "Jersey 10", monospace';
      wrap(row.about, box.w - 54, t => c.measureText(t).width).slice(0, 2).forEach((line, k) => label(c, line, box.x + 46, box.y + 27 + k * 10, { size: 12, color: 'text_muted' }));
      row.cost.forEach((it, k) => {
        const have = countItem(w.bag, it.item);
        label(c, `${itemRow(it.item)?.name ?? it.item} ${have}/${it.count}`, box.x + 64 + k * 100, box.y + 52, { color: have >= it.count ? 'text' : 'hp' });
      });
    });
    label(c, this.message || 'What you make goes in your pack and onto the hotbar.', b.x + 14, b.y + b.h - 10, { color: 'cream', outline: true });
  }
}
