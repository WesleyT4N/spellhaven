// The bag screen: every stack in the bag on a grid, what the chosen one is, and under them the hotbar and the two
// quick slots as they are on the HUD. An item is dragged onto a slot with the mouse or a finger to put it there;
// one on the hotbar is dragged to another slot to move it, or off the bar to take it off. By key, a slot's own key
// (1 to 6, the quick item keys) puts the chosen item in it, and a hotbar step key puts it on the bar or takes it
// off. Food and potions can be eaten or drunk from here (confirm). All of it is asked of the rules as an `Act`.
// Selling is done at the store. From day 5 the screen has a second tab, Craft (craft.ts), where defenses are made;
// C or a tap on a tab's name switches. Works by key and by tap.
import { H, nineSlice, view, type Ctx } from '../../engine/gfx';
import { BAR_SLOTS, countItem } from '../../game/bag';
import { ITEMS, itemRow, type ItemRow } from '../../game/data/items';
import { canHold, keepsSlot } from '../../game/hotbar';
import type { Act } from '../../game/intent';
import { sellPrice } from '../../game/skills';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { closeHint, dim, keysOnly, tappedOutside } from '../menu';
import { iconCentred, inRect, kit, kitSprite, label, panel, type Rect, uiFont } from '../ui';
import { DEFENSES_UNLOCK } from '../../game/defense';
import { unlocked } from '../../game/progress';
import { CraftPanel } from './craft';
import { hintFor, SLOT_KEYS, slotKeyFree } from '../settings';
import type { Overlay } from './overlay';

export const BAG_COLS = 6, BAG_ROWS = 4;
const SLOT = 34, GAP = 4, PAD = 10;
const GRID_W = BAG_COLS * SLOT + (BAG_COLS - 1) * GAP, GRID_H = BAG_ROWS * SLOT + (BAG_ROWS - 1) * GAP;
const SIDE_W = 150;
/** The strip under the grid that holds the hotbar, and the one beside it that holds the quick slots. */
const STRIP_H = SLOT + 12;
/** How far a pressed item must be moved (game pixels) before it is being dragged and not just chosen. */
const DRAG_START = 4;

type Point = { x: number; y: number };
/** A slot an item can be dropped on. */
type Target = { on: 'bar' | 'quick'; slot: number };
/** An item under a finger or the mouse button: where it was pressed, where it was taken from, and whether it has moved far enough to be dragged. */
interface Press { item: string; from: 'pack' | 'bar' | 'quick'; x: number; y: number; dragging: boolean }

/** The stacks in the bag, in item-table order: the same bag always fills the same slots. */
export function bagStacks(world: World): Array<{ row: ItemRow; count: number }> {
  return ITEMS.filter(row => (world.bag.items[row.id] ?? 0) > 0).map(row => ({ row, count: world.bag.items[row.id] ?? 0 }));
}

/** The ring round a slot something can be dropped on. Drawn still: the selection's ring is the one that moves. */
function nineRing(c: Ctx, s: Rect): void {
  const slice = kit()?.sprites.select_ring_30?.slice;
  if (slice) nineSlice(c, kitSprite('select_ring_30'), slice, s.x - 2, s.y - 2, s.w + 4, s.h + 4);
}

export { wrap } from './wrap';
import { wrap } from './wrap';
import { must } from '../../must';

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

  /** The item being pressed or dragged, and where the pointer is now. */
  private press: Press | null = null;
  private at: Point = { x: 0, y: 0 };

  private box(): Rect {
    const w = PAD * 4 + GRID_W + SIDE_W + 8, h = 30 + GRID_H + PAD * 3 + 6 + STRIP_H + 6;
    return { x: Math.round((view.w - w) / 2), y: Math.round((H - h) / 2) - 8, w, h };
  }
  private gridBox(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + 30, w: GRID_W + PAD * 2, h: GRID_H + PAD * 2 }; }
  private sideBox(): Rect { const g = this.gridBox(); return { x: g.x + g.w + 6, y: g.y, w: SIDE_W, h: g.h }; }
  /** The box of the bag's slot `i`, on the screen. */
  slot(i: number): Rect {
    const g = this.gridBox();
    return { x: g.x + PAD + (i % BAG_COLS) * (SLOT + GAP), y: g.y + PAD + Math.floor(i / BAG_COLS) * (SLOT + GAP), w: SLOT, h: SLOT };
  }

  /** The hotbar's strip, under the grid with a slot under each column, and the quick slots' strip beside it. */
  private barBox(): Rect { const g = this.gridBox(); return { x: g.x, y: g.y + g.h + 6, w: g.w, h: STRIP_H }; }
  private quickBox(): Rect { const s = this.sideBox(), b = this.barBox(); return { x: s.x, y: b.y, w: s.w, h: b.h }; }
  barSlot(i: number): Rect { const b = this.barBox(); return { x: b.x + PAD + i * (SLOT + GAP), y: b.y + 6, w: SLOT, h: SLOT }; }
  quickSlot(i: number): Rect { const q = this.quickBox(); return { x: q.x + 10 + i * (SLOT + GAP), y: q.y + 6, w: SLOT, h: SLOT }; }
  /** The slot of the hotbar or the quick slots a point is on, or null. */
  private targetAt(p: Point): Target | null {
    for (let i = 0; i < BAR_SLOTS; i++) if (inRect(p, this.barSlot(i))) return { on: 'bar', slot: i };
    for (let i = 0; i < 2; i++) if (inRect(p, this.quickSlot(i))) return { on: 'quick', slot: i };
    return null;
  }
  /** Can this item go in that slot? Anything that can be held goes on the hotbar; only food and potions go in a quick slot. */
  private fits(row: ItemRow | undefined, t: Target): boolean { return !!row && (t.on === 'bar' ? canHold(row) : !!row.use); }
  /** The item being dragged, once it has moved; null while nothing is. */
  dragged(): ItemRow | null { return this.press?.dragging ? itemRow(this.press.item) ?? null : null; }

  /** The button under a usable item: eat or drink it. */
  private useButton(): Rect { const s = this.sideBox(); return { x: s.x + 8, y: s.y + s.h - 52, w: 46, h: 22 }; }
  private chosen(): ItemRow | null { return bagStacks(this.world)[this.selected]?.row ?? null; }
  private usable(): ItemRow | null {
    const row = this.chosen();
    return this.act && row?.use ? row : null;
  }
  /** Choose the pack's slot that holds this item, if it holds any. */
  private choose(item: string): void {
    const i = bagStacks(this.world).findIndex(s => s.row.id === item);
    if (i >= 0 && i < BAG_COLS * BAG_ROWS) this.selected = i;
  }
  /** Ask the rules to put an item in a slot, if it fits there. */
  private put(row: ItemRow | null | undefined, t: Target): void {
    if (!this.act || !row || !this.fits(row, t)) return;
    this.act(t.on === 'bar' ? { kind: 'bar', item: row.id, slot: t.slot } : { kind: 'quick', slot: t.slot, item: row.id });
  }

  /** One step of the pointer: a press on an item picks it up, moving it drags it, letting go drops it. Returns true if it asked the rules for something. */
  private pointer(ui: UiInput): boolean {
    const world = this.world, stacks = bagStacks(world);
    if (ui.tap) {
      const tap = ui.tap, t = this.targetAt(tap);
      this.press = null; this.at = tap;
      for (let i = 0; i < BAG_COLS * BAG_ROWS; i++) if (inRect(tap, this.slot(i))) {
        this.selected = i;
        const stack = stacks[i];
        if (stack && this.act) this.press = { item: stack.row.id, from: 'pack', ...tap, dragging: false };
      }
      if (t) {
        const there = t.on === 'bar' ? world.bag.bar[t.slot] : world.tower.quick[t.slot];
        // a filled slot is pressed to drag what is in it, and shows what that is; an empty one takes the chosen item
        if (there && this.act) { this.press = { item: there, from: t.on, ...tap, dragging: false }; this.choose(there); }
        else if (!there) { this.put(this.chosen(), t); return true; }
      }
    }
    const press = this.press;
    if (!press) return false;
    const now = ui.drop ?? ui.point ?? null;
    if (now) {
      this.at = now;
      if (Math.hypot(now.x - press.x, now.y - press.y) >= DRAG_START) press.dragging = true;
    }
    if (!ui.drop && ui.point) return false;
    // let go (or lost): a dragged item lands on the slot under it, and one dragged off the hotbar comes off it
    this.press = null;
    if (!ui.drop || !press.dragging) return false;
    const row = itemRow(press.item), t = this.targetAt(ui.drop);
    if (t) { this.put(row, t); return true; }
    if (press.from === 'bar' && row && !keepsSlot(row) && !inRect(ui.drop, this.barBox())) { this.act?.({ kind: 'bar', item: row.id }); return true; }
    return false;
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    if (this.canCraft()) {
      const tap = ui.tap, tapped = tap ? [0, 1].findIndex(i => inRect(tap, this.tabBox(i))) : -1;
      if (ui.tab || tapped >= 0) { this.tab = tapped >= 0 ? (tapped ? 'craft' : 'pack') : this.tab === 'pack' ? 'craft' : 'pack'; return; }
      if (this.tab === 'craft') return must(this.craft, 'the craft tab').update(ui);
    } else this.tab = 'pack';
    const usable = this.usable(), chosen = this.chosen();
    if (this.act && !this.press) {
      // eating or drinking shuts the bag, so he can be seen doing it
      if (usable && (ui.confirm || (ui.tap && inRect(ui.tap, this.useButton())))) { this.act({ kind: 'use', item: usable.id }); return 'close'; }
      // by key: a slot's own key puts the chosen item in it, and a hotbar step key puts food or seeds on the bar or takes them off
      if (chosen && ui.slot != null && canHold(chosen)) { this.put(chosen, { on: 'bar', slot: ui.slot }); return; }
      if (usable && ui.quick != null) { this.put(usable, { on: 'quick', slot: ui.quick }); return; }
      if (chosen && ui.bar && canHold(chosen) && !keepsSlot(chosen)) { this.act({ kind: 'bar', item: chosen.id }); return; }
    }
    const col = this.selected % BAG_COLS, row = Math.floor(this.selected / BAG_COLS);
    if (ui.left && col > 0) this.selected--;
    if (ui.right && col < BAG_COLS - 1) this.selected++;
    if (ui.up && row > 0) this.selected -= BAG_COLS;
    if (ui.down && row < BAG_ROWS - 1) this.selected += BAG_COLS;
    if (tappedOutside(ui, this.box())) return 'close';
    this.pointer(ui);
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
    panel(c, 'panel_parchment_flat', this.barBox());
    panel(c, 'panel_parchment_flat', this.quickBox());
    const stacks = bagStacks(this.world), press = this.press, drag = this.dragged();
    // the slot a dragged item was lifted from shows it faintly until it lands
    const lifted = (from: Press['from'], item: string): boolean => !!drag && !!press && press.from === from && press.item === item;
    const slotIcon = (row: ItemRow | undefined, s: Rect, faint: boolean): void => {
      if (!row) return;
      c.globalAlpha = faint ? 0.35 : 1;
      this.itemIcon(c, row, s.x + SLOT / 2, s.y + SLOT / 2 - 1);
      c.globalAlpha = 1;
    };
    for (let i = 0; i < BAG_COLS * BAG_ROWS; i++) {
      const s = this.slot(i);
      panel(c, 'slot_34', s);
      const stack = stacks[i];
      slotIcon(stack?.row, s, !!stack && lifted('pack', stack.row.id));
      if (i === this.selected) panel(c, 'select_ring_30', { x: s.x - 2, y: s.y - 2, w: SLOT + 4, h: SLOT + 4 });
    }
    // the hotbar and the quick slots, as they are on the HUD. While an item is dragged, the slots it can go in are ringed
    const over = drag ? this.targetAt(this.at) : null;
    const ring = (s: Rect, t: Target): void => {
      if (!drag || !this.fits(drag, t)) return;
      c.globalAlpha = over && over.on === t.on && over.slot === t.slot ? 1 : 0.7;
      nineRing(c, s);
      c.globalAlpha = 1;
    };
    this.world.bag.bar.forEach((id, i) => {
      const s = this.barSlot(i);
      panel(c, 'slot_34', s);
      slotIcon(itemRow(id ?? ''), s, !!id && lifted('bar', id));
      ring(s, { on: 'bar', slot: i });
    });
    this.world.tower.quick.forEach((id, i) => {
      const s = this.quickSlot(i);
      panel(c, 'slot_34', s);
      // a quick slot keeps its item when he runs out, and shows it faintly
      slotIcon(itemRow(id ?? ''), s, !!id && (lifted('quick', id) || countItem(this.world.bag, id) < 1));
      ring(s, { on: 'quick', slot: i });
    });
    const chosen = stacks[this.selected], side = this.sideBox();
    if (chosen) {
      panel(c, 'slot_42', { x: side.x + 10, y: side.y + 10, w: 42, h: 42 });
      this.itemIcon(c, chosen.row, side.x + 31, side.y + 30);
    }
    if (this.usable()) panel(c, 'button_primary', this.useButton());
  }

  drawText(c: Ctx): void {
    const side = this.sideBox(), stacks = bagStacks(this.world);
    const f = this.frame(), craft = this.tab === 'craft' ? this.craft : null, crafting = !!craft;
    label(c, 'Pack', this.tabBox(0).x + 4, f.y + 22, { size: 24, color: crafting ? 'text_muted' : 'cream', outline: true });
    if (this.canCraft()) label(c, 'Craft', this.tabBox(1).x + 4, f.y + 22, { size: 24, color: crafting ? 'cream' : 'text_muted', outline: true });
    label(c, this.canCraft() ? keysOnly(`${hintFor('craft')}: switch   `) + closeHint() : closeHint('bag'), f.x + f.w - PAD - 4, f.y + 20, { align: 'right', color: 'cream', outline: true });
    if (craft) { craft.drawText(c); return; }
    stacks.slice(0, BAG_COLS * BAG_ROWS).forEach((s, i) => {
      const r = this.slot(i);
      if (!s.row.keep) label(c, String(s.count), r.x + SLOT - 3, r.y + SLOT - 3, { align: 'right', outline: true });
    });
    // the slots' keys and how many of each, as on the HUD
    const count = (id: string | null, r: Rect): void => {
      const row = itemRow(id ?? '');
      if (row && !row.keep) label(c, String(countItem(this.world.bag, row.id)), r.x + SLOT - 3, r.y + SLOT - 3, { align: 'right', outline: true });
    };
    this.world.bag.bar.forEach((id, i) => {
      const r = this.barSlot(i);
      count(id, r);
      if (slotKeyFree(i)) label(c, keysOnly(must(SLOT_KEYS[i], 'a slot key').replace('Digit', '')), r.x + 3, r.y + 10, { size: 12, outline: true });
    });
    this.world.tower.quick.forEach((id, i) => {
      const r = this.quickSlot(i);
      count(id, r);
      label(c, keysOnly(hintFor(i ? 'quick1' : 'quick0')), r.x + 3, r.y + 10, { size: 12, outline: true });
    });
    const q = this.quickBox();
    label(c, 'Quick', q.x + 90, q.y + 20, { color: 'text_muted' });
    label(c, 'items', q.x + 90, q.y + 34, { color: 'text_muted' });
    const chosen = stacks[this.selected];
    if (!chosen) {
      // an empty slot says nothing; an empty pack says so
      if (!stacks.length) label(c, 'Nothing yet.', side.x + 10, side.y + 24, { color: 'text_muted' });
      this.drawDragged(c);
      return;
    }
    label(c, chosen.row.name, side.x + 60, side.y + 36, { size: 24 });
    c.font = uiFont(16);
    const lines = wrap(chosen.row.about, side.w - 20, s => c.measureText(s).width);
    lines.forEach((line, i) => label(c, line, side.x + 10, side.y + 72 + i * 14));
    const use = this.useButton(), usable = this.usable();
    if (usable) label(c, chosen.row.consume === 'drink' ? 'Drink' : 'Eat', use.x + use.w / 2, use.y + 15, { align: 'center', color: 'cream' });
    // what can be held says how it gets onto the bar
    if (this.act && canHold(chosen.row)) label(c, 'Drag to a slot', usable ? use.x + use.w + 6 : side.x + 10, use.y + 15, { color: 'text_muted' });
    if (!chosen.row.keep) label(c, `Sells for ${sellPrice(this.world, chosen.row.sell)} gold`, side.x + 10, side.y + side.h - 12, { color: 'text_muted' });
    this.drawDragged(c);
  }

  /** The item being dragged, under the pointer and over everything else. */
  private drawDragged(c: Ctx): void {
    const drag = this.dragged();
    if (drag) this.itemIcon(c, drag, Math.round(this.at.x), Math.round(this.at.y));
  }
}
