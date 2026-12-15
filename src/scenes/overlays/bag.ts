// The bag screen: every stack in the bag on a grid, and what the chosen one is. Food and potions can be eaten or
// drunk from here (confirm), put in a quick slot (the quick item keys) or put on the hotbar (a hotbar step key); all are asked of
// the rules as an `Act`.
// Selling is done at the store. From day 5 the screen has a second tab, Craft (craft.ts), where defenses are made;
// C or a tap on a tab's name switches. Works by key and by tap.
import { H, view, type Ctx } from '../../engine/gfx';
import { ITEMS, type ItemRow } from '../../game/data/items';
import type { Act } from '../../game/intent';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { closeHint, dim, keysOnly, tappedOutside } from '../menu';
import { iconCentred, inRect, label, panel, type Rect } from '../ui';
import { DEFENSES_UNLOCK } from '../../game/defense';
import { unlocked } from '../../game/progress';
import { CraftPanel } from './craft';
import { hintFor } from '../settings';
import type { Overlay } from './overlay';

export const BAG_COLS = 6, BAG_ROWS = 4;
const SLOT = 34, GAP = 4, PAD = 10;
const GRID_W = BAG_COLS * SLOT + (BAG_COLS - 1) * GAP, GRID_H = BAG_ROWS * SLOT + (BAG_ROWS - 1) * GAP;
const SIDE_W = 150;

/** The stacks in the bag, in item-table order: the same bag always fills the same slots. */
export function bagStacks(world: World): Array<{ row: ItemRow; count: number }> {
  return ITEMS.filter(row => (world.bag.items[row.id] ?? 0) > 0).map(row => ({ row, count: world.bag.items[row.id] }));
}

export { wrap } from './wrap';
import { wrap } from './wrap';

export class BagOverlay implements Overlay {
  /** The chosen slot, 0 to BAG_COLS * BAG_ROWS - 1. */
  selected = 0;

  /** Which tab is showing. Craft is there once there is something to make (day 5) and the screen can ask. */
  tab: 'pack' | 'craft' = 'pack';
  private craft: CraftPanel | null;

  /** `act` hands the play scene something to ask the rules for; without it the screen only shows the bag. */
  constructor(private world: World, private act?: (a: Act) => void, tab: 'pack' | 'craft' = 'pack') {
    this.craft = act ? new CraftPanel(world, act) : null;
    if (tab === 'craft' && this.canCraft()) this.tab = 'craft';
  }
  canCraft(): boolean { return !!this.craft && unlocked(this.world, DEFENSES_UNLOCK); }
  /** The outer box of the tab showing, and the two tab names in its title bar. */
  private frame(): Rect { return this.tab === 'craft' && this.craft ? this.craft.box() : this.box(); }
  private tabBox(i: number): Rect { const f = this.frame(); return { x: f.x + PAD + i * 62, y: f.y + 4, w: 58, h: 24 }; }

  private box(): Rect {
    const w = PAD * 4 + GRID_W + SIDE_W + 8, h = 30 + GRID_H + PAD * 3 + 6;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2) - 8, w, h };
  }
  private gridBox(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + 30, w: GRID_W + PAD * 2, h: GRID_H + PAD * 2 }; }
  private sideBox(): Rect { const g = this.gridBox(); return { x: g.x + g.w + 6, y: g.y, w: SIDE_W, h: g.h }; }
  private slot(i: number): Rect {
    const g = this.gridBox();
    return { x: g.x + PAD + (i % BAG_COLS) * (SLOT + GAP), y: g.y + PAD + Math.floor(i / BAG_COLS) * (SLOT + GAP), w: SLOT, h: SLOT };
  }

  /** The four buttons under a usable item: use it, put it in the first or second quick slot, or put it on the hotbar (or take it off). */
  private buttons(): Rect[] {
    const s = this.sideBox(), y = s.y + s.h - 52;
    return [{ x: s.x + 8, y, w: 42, h: 22 }, { x: s.x + 54, y, w: 24, h: 22 }, { x: s.x + 82, y, w: 24, h: 22 }, { x: s.x + 110, y, w: 34, h: 22 }];
  }
  private usable(): ItemRow | null {
    const row = bagStacks(this.world)[this.selected]?.row;
    return this.act && row?.use ? row : null;
  }

  /** A seed can only be put on the hotbar (or taken off): holding it chooses what the garden is sown with. It gets the last button alone. */
  private seed(): ItemRow | null {
    const row = bagStacks(this.world)[this.selected]?.row;
    return this.act && row?.hold === 'sow' ? row : null;
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    if (this.canCraft()) {
      const tapped = ui.tap ? [0, 1].findIndex(i => inRect(ui.tap!, this.tabBox(i))) : -1;
      if (ui.tab || tapped >= 0) { this.tab = tapped >= 0 ? (tapped ? 'craft' : 'pack') : this.tab === 'pack' ? 'craft' : 'pack'; return; }
      if (this.tab === 'craft') return this.craft!.update(ui);
    } else this.tab = 'pack';
    const usable = this.usable();
    if (usable && this.act) {
      const btn = this.buttons(), tapped = ui.tap ? btn.findIndex(b => inRect(ui.tap!, b)) : -1;
      // eating or drinking shuts the bag, so he can be seen doing it
      if (ui.confirm || tapped === 0) { this.act({ kind: 'use', item: usable.id }); return 'close'; }
      if (ui.bar || tapped === 3) { this.act({ kind: 'bar', item: usable.id }); return; }
      const slot = ui.quick ?? (tapped === 1 || tapped === 2 ? tapped - 1 : null);
      if (slot !== null) { this.act({ kind: 'quick', slot, item: usable.id }); return; }
    }
    const seed = this.seed();
    if (seed && this.act && (ui.confirm || ui.bar || (ui.tap && inRect(ui.tap, this.buttons()[3])))) { this.act({ kind: 'bar', item: seed.id }); return; }
    const col = this.selected % BAG_COLS, row = Math.floor(this.selected / BAG_COLS);
    if (ui.left && col > 0) this.selected--;
    if (ui.right && col < BAG_COLS - 1) this.selected++;
    if (ui.up && row > 0) this.selected -= BAG_COLS;
    if (ui.down && row < BAG_ROWS - 1) this.selected += BAG_COLS;
    if (tappedOutside(ui, this.box())) return 'close';
    if (ui.tap) {
      const tap = ui.tap;
      for (let i = 0; i < BAG_COLS * BAG_ROWS; i++) if (inRect(tap, this.slot(i))) this.selected = i;
    }
  }

  /** An item icon at twice its size, centred on (cx, cy). */
  private itemIcon(c: Ctx, row: ItemRow, cx: number, cy: number): void {
    iconCentred(c, row.icon, cx, cy, 2);
  }

  draw(c: Ctx): void {
    dim(c);
    if (this.tab === 'craft' && this.craft) { this.craft.draw(c); return; }
    panel(c, 'panel_wood', this.box());
    panel(c, 'panel_parchment_flat', this.gridBox());
    panel(c, 'panel_parchment_flat', this.sideBox());
    const stacks = bagStacks(this.world);
    for (let i = 0; i < BAG_COLS * BAG_ROWS; i++) {
      const s = this.slot(i);
      panel(c, 'slot_34', s);
      if (stacks[i]) this.itemIcon(c, stacks[i].row, s.x + SLOT / 2, s.y + SLOT / 2 - 1);
      if (i === this.selected) panel(c, 'select_ring_30', { x: s.x - 2, y: s.y - 2, w: SLOT + 4, h: SLOT + 4 });
    }
    const chosen = stacks[this.selected], side = this.sideBox();
    if (chosen) {
      panel(c, 'slot_42', { x: side.x + 10, y: side.y + 10, w: 42, h: 42 });
      this.itemIcon(c, chosen.row, side.x + 31, side.y + 30);
    }
    if (this.usable()) {
      const quick = this.world.tower.quick;
      const on = (i: number): boolean => i === 0 || (i === 3 ? this.world.bag.bar.includes(chosen!.row.id) : quick[i - 1] === chosen!.row.id);
      this.buttons().forEach((b, i) => panel(c, on(i) ? 'button_primary' : 'button_secondary', b));
    } else if (this.seed()) {
      panel(c, this.world.bag.bar.includes(chosen!.row.id) ? 'button_primary' : 'button_secondary', this.buttons()[3]);
    }
  }

  drawText(c: Ctx): void {
    const side = this.sideBox(), stacks = bagStacks(this.world);
    const f = this.frame(), crafting = this.tab === 'craft' && !!this.craft;
    label(c, 'Pack', this.tabBox(0).x + 4, f.y + 22, { size: 24, color: crafting ? 'text_muted' : 'cream', outline: true });
    if (this.canCraft()) label(c, 'Craft', this.tabBox(1).x + 4, f.y + 22, { size: 24, color: crafting ? 'cream' : 'text_muted', outline: true });
    label(c, this.canCraft() ? keysOnly(`${hintFor('craft')}: switch   `) + closeHint() : closeHint('bag'), f.x + f.w - PAD - 4, f.y + 20, { align: 'right', color: 'cream', outline: true });
    if (crafting) { this.craft!.drawText(c); return; }
    stacks.slice(0, BAG_COLS * BAG_ROWS).forEach((s, i) => {
      const r = this.slot(i);
      if (!s.row.keep) label(c, String(s.count), r.x + SLOT - 3, r.y + SLOT - 3, { align: 'right', outline: true });
    });
    const chosen = stacks[this.selected];
    if (!chosen) {
      // an empty slot says nothing; an empty pack says so
      if (!stacks.length) label(c, 'Nothing yet.', side.x + 10, side.y + 24, { color: 'text_muted' });
      return;
    }
    label(c, chosen.row.name, side.x + 60, side.y + 36, { size: 24 });
    c.font = '16px "Jersey 10", monospace';
    const lines = wrap(chosen.row.about, side.w - 20, s => c.measureText(s).width);
    lines.forEach((line, i) => label(c, line, side.x + 10, side.y + 72 + i * 14));
    if (this.usable()) {
      const names = [chosen.row.consume === 'drink' ? 'Drink' : 'Eat', hintFor('quick0'), hintFor('quick1'), 'Bar'];
      this.buttons().forEach((b, i) => label(c, names[i], b.x + b.w / 2, b.y + 15, { align: 'center', color: 'cream' }));
    } else if (this.seed()) {
      const b = this.buttons()[3];
      label(c, 'Bar', b.x + b.w / 2, b.y + 15, { align: 'center', color: 'cream' });
    }
    if (!chosen.row.keep) label(c, `Sells for ${chosen.row.sell} gold`, side.x + 10, side.y + side.h - 12, { color: 'text_muted' });
  }
}
