// The defenses screen: the three things the mage can set down in the town, what each costs, and the way to take
// one back. The play scene opens it on the defenses key once they are unlocked. It only asks: placing is an `Act`
// handed to the play scene, and the rules in game/defense.ts decide. A defense goes down just in front of the
// mage, so the screen closes as soon as one is asked for and the player sees it land. Works by key and by tap.
import { assetImage } from '../../engine/assets';
import { H, view, type Ctx } from '../../engine/gfx';
import { countItem } from '../../game/bag';
import { itemRow } from '../../game/data/items';
import { WARDS } from '../../game/data/wards';
import { DEFENSE, liftable, placeRefusal } from '../../game/defense';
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
  full: `No more than ${DEFENSE.maxPlaced} defenses can stand at once.`, items: 'Something is missing from your pack.',
  spot: 'It cannot stand there. Face some clear ground.', unknown: 'That is not a defense.',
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
    const row = WARDS[this.selected], no = placeRefusal(this.world, row.id);
    if (no) { this.message = PLACE_REFUSED[no] ?? 'That cannot be done.'; return; }
    this.act({ kind: 'place', ward: row.id });
    return 'close';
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
      const box = this.rowBox(i), can = !placeRefusal(w, row.id);
      label(c, row.name, box.x + 46, box.y + 15, { size: 20, color: can ? 'text' : 'text_muted' });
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
      if (near) label(c, 'One that has not fired gives its materials back.', box.x + 46, box.y + 36, { size: 12, color: 'text_muted' });
    }
    label(c, this.message || 'It is set down just in front of you.', b.x + 14, b.y + b.h - 10, { color: 'cream', outline: true });
  }
}
