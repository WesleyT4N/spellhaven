// The defenses screen: the three things the mage can make to defend the town, what each costs, and the way to take
// back one that stands. The play scene opens it on the defenses key once they are unlocked. It only asks: making is
// an `Act` handed to the play scene, and the rules in game/defense.ts decide. What is made goes in the pack and onto
// the hotbar; it is set down in the town by holding it and pressing the action key. Works by key and by tap.
import { assetImage } from '../../engine/assets';
import { H, view, type Ctx } from '../../engine/gfx';
import { countItem } from '../../game/bag';
import { itemRow } from '../../game/data/items';
import { WARDS } from '../../game/data/wards';
import { DEFENSE, liftable, makeRefusal } from '../../game/defense';
import type { RefuseReason } from '../../game/events';
import type { Act } from '../../game/intent';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { icon, inRect, kitSprite, label, panel, type Rect } from '../ui';
import { wrap } from './bag';
import type { Overlay } from './overlay';

/** Why a defense cannot be placed, in words. toasts.ts says the same when the rules refuse one. */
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

export class DefensesOverlay implements Overlay {
  selected = 0;
  message = '';

  constructor(private world: World, private act: (a: Act) => void) {}

  /** The three defenses, then "take one back" while one is in reach. */
  private rows(): number { return WARDS.length + (liftable(this.world) ? 1 : 0); }
  private box(): Rect { return { x: Math.round(view.w / 2) - 170, y: H / 2 - 150, w: 340, h: 300 }; }
  private inner(): Rect { const b = this.box(); return { x: b.x + 10, y: b.y + 30, w: b.w - 20, h: b.h - 54 }; }
  private rowBox(i: number): Rect { const n = this.inner(); return { x: n.x + 6, y: n.y + 6 + i * ROW_H, w: n.w - 12, h: ROW_H - 2 }; }

  private go(): 'close' | void {
    if (this.selected >= WARDS.length) { this.act({ kind: 'lift' }); return 'close'; }
    // making one leaves the screen open, to make another: it goes in the pack and onto the hotbar
    const row = WARDS[this.selected], no = makeRefusal(this.world, row.id);
    if (no) { this.message = MAKE_REFUSED[no] ?? 'That cannot be done.'; return; }
    this.act({ kind: 'make', ward: row.id });
    this.message = `${row.name} made. It is on your hotbar.`;
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const rows = this.rows();
    if (this.selected >= rows) this.selected = rows - 1;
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
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(0, 0, view.w, H);
    panel(c, 'panel_wood', this.box());
    panel(c, 'panel_parchment_flat', this.inner());
    WARDS.forEach((row, i) => {
      const box = this.rowBox(i);
      if (i === this.selected) panel(c, 'select_ring_30', box);
      panel(c, 'slot_34', { x: box.x + 5, y: box.y + 9, w: 34, h: 34 });
      this.itemIcon(c, row.icon, box.x + 22, box.y + 26, 2);
      row.cost.forEach((it, k) => this.itemIcon(c, itemRow(it.item)?.icon ?? '', box.x + 54 + k * 100, box.y + 47, 1));
    });
    if (this.rows() > WARDS.length) {
      const box = this.rowBox(WARDS.length);
      if (this.selected === WARDS.length) panel(c, 'select_ring_30', box);
      icon(c, 'icon_pin', box.x + 18, box.y + 18);
    }
  }

  drawText(c: Ctx): void {
    const b = this.box(), w = this.world;
    label(c, 'Defenses', b.x + 14, b.y + 22, { size: 24, color: 'cream', outline: true });
    label(c, `${w.defense.placed.length} of ${DEFENSE.maxPlaced} standing`, b.x + b.w - 14, b.y + 20, { align: 'right', color: 'cream', outline: true });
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
    if (this.rows() > WARDS.length) {
      const box = this.rowBox(WARDS.length), near = liftable(w);
      label(c, 'Take back the one beside you', box.x + 46, box.y + 22, { size: 20 });
      if (near) label(c, 'One that has not fired goes back in your pack.', box.x + 46, box.y + 36, { size: 12, color: 'text_muted' });
    }
    label(c, this.message || 'Make one, hold it on the hotbar, then set it down.', b.x + 14, b.y + b.h - 10, { color: 'cream', outline: true });
  }
}
