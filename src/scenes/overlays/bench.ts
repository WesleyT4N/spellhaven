// The alchemy bench's screen. Broken, it shows what mending it costs. Mended, it lists what can be brewed, or shows
// the brew that is on. The play scene opens it when the mage uses the bench (a finished potion is simply picked up,
// with no screen). Like the store's, it only asks: the rules in game/alchemy.ts decide. Works by key and by tap.
import { assetImage } from '../../engine/assets';
import { H, view, type Ctx } from '../../engine/gfx';
import { brewLeft, brewProgress, canAfford, canBrew, hasAll } from '../../game/alchemy';
import { countItem } from '../../game/bag';
import { itemRow } from '../../game/data/items';
import { RECIPES, recipeRow } from '../../game/data/recipes';
import { repairRow } from '../../game/data/repairs';
import type { GameEvent } from '../../game/events';
import type { Act } from '../../game/intent';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { bar, icon, inRect, kitSprite, label, panel, type Rect } from '../ui';
import { wrap } from './bag';
import type { Overlay } from './overlay';
import { hintFor } from '../settings';

/** "3 h", "2 h 10 min", "40 min": a stretch of game time in words. */
export function timeText(minutes: number): string {
  const m = Math.max(0, Math.ceil(minutes)), h = Math.floor(m / 60);
  return h && m % 60 ? `${h} h ${m % 60} min` : h ? `${h} h` : `${m} min`;
}

const REFUSED: Record<string, string> = {
  gold: 'Not enough gold.', items: 'Something is missing from your pack.', brewing: 'The bench is already busy.', far: 'Step up to the bench.',
  locked: 'The bench needs mending first.', done: 'It is already mended.',
};
const ROW_H = 46;

export class BenchOverlay implements Overlay {
  selected = 0;
  message = '';

  constructor(private world: World, private act: (a: Act) => void) {}

  private box(): Rect { return { x: Math.round(view.w / 2) - 160, y: H / 2 - 112, w: 320, h: 212 }; }
  private inner(): Rect { const b = this.box(); return { x: b.x + 10, y: b.y + 30, w: b.w - 20, h: b.h - 62 }; }
  private button(): Rect { const b = this.box(); return { x: b.x + b.w / 2 - 70, y: b.y + b.h - 58, w: 140, h: 24 }; }
  private rowBox(i: number): Rect { const n = this.inner(); return { x: n.x + 6, y: n.y + 6 + i * ROW_H, w: n.w - 12, h: ROW_H - 2 }; }
  private state(): 'broken' | 'empty' | 'brewing' { return !canBrew(this.world) ? 'broken' : this.world.tower.brew ? 'brewing' : 'empty'; }

  private go(): void {
    const s = this.state();
    if (s === 'broken') this.act({ kind: 'repair', repair: 'bench' });
    else if (s === 'empty') this.act({ kind: 'brew', recipe: RECIPES[this.selected].id });
    else this.act({ kind: 'collect' });
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const s = this.state();
    if (s === 'empty') {
      if (ui.up && this.selected > 0) this.selected--;
      if (ui.down && this.selected < RECIPES.length - 1) this.selected++;
    }
    if (ui.confirm) { if (s === 'brewing' && !this.world.tower.brew?.ready) return 'close'; this.go(); }
    if (ui.tap) {
      const tap = ui.tap;
      if (!inRect(tap, this.box())) return 'close';
      if (s === 'empty') for (let i = 0; i < RECIPES.length; i++) if (inRect(tap, this.rowBox(i))) { if (this.selected === i) this.go(); else this.selected = i; }
      if (s === 'broken' && inRect(tap, this.button())) this.go();
    }
  }

  onEvents(events: readonly GameEvent[]): void {
    for (const e of events) {
      if (e.type === 'repaired') this.message = 'The bench is whole again. Now it can brew.';
      else if (e.type === 'brew-started') this.message = 'The cauldron begins to simmer.';
      else if (e.type === 'act-refused') this.message = REFUSED[e.reason] ?? 'That cannot be done.';
    }
  }

  private itemIcon(c: Ctx, id: string, cx: number, cy: number, scale: number): void {
    const img = assetImage(kitSprite(itemRow(id)?.icon ?? ''));
    if (img) c.drawImage(img, Math.round(cx - img.width * scale / 2), Math.round(cy - img.height * scale / 2), img.width * scale, img.height * scale);
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgba(0, 0, 0, 0.45)';
    c.fillRect(0, 0, view.w, H);
    const b = this.box(), n = this.inner(), s = this.state(), w = this.world;
    panel(c, 'panel_wood', b);
    panel(c, 'panel_parchment_flat', n);
    if (s === 'broken') {
      const row = repairRow('bench')!;
      icon(c, 'icon_coin', n.x + 14, n.y + 66);
      row.items.forEach((it, i) => this.itemIcon(c, it.item, n.x + 18, n.y + 85 + i * 16, 1));
      panel(c, canAfford(w, row) ? 'button_primary' : 'button_secondary', this.button());
    } else if (s === 'empty') {
      RECIPES.forEach((r, i) => {
        const box = this.rowBox(i);
        if (i === this.selected) panel(c, 'select_ring_30', box);
        panel(c, 'slot_34', { x: box.x + 5, y: box.y + 5, w: 34, h: 34 });
        this.itemIcon(c, r.makes, box.x + 22, box.y + 22, 2);
        r.ingredients.forEach((it, k) => this.itemIcon(c, it.item, box.x + 54 + k * 92, box.y + 31, 1));
      });
    } else {
      const brew = w.tower.brew!, r = recipeRow(brew.recipe);
      panel(c, 'slot_42', { x: n.x + n.w / 2 - 21, y: n.y + 34, w: 42, h: 42 });
      if (r) this.itemIcon(c, r.makes, n.x + n.w / 2, n.y + 55, 2);
      bar(c, 'icon_moon', 'good', n.x + n.w / 2 - 59, n.y + 92, brewProgress(w));
    }
  }

  drawText(c: Ctx): void {
    const b = this.box(), n = this.inner(), s = this.state(), w = this.world;
    label(c, 'Alchemy bench', b.x + 14, b.y + 22, { size: 24, color: 'cream', outline: true });
    label(c, 'Esc: leave', b.x + b.w - 14, b.y + 20, { align: 'right', color: 'cream', outline: true });
    if (s === 'broken') {
      const row = repairRow('bench')!;
      c.font = '16px "Jersey 10", monospace';
      wrap(row.about, n.w - 24, t => c.measureText(t).width).forEach((line, i) => label(c, line, n.x + 12, n.y + 22 + i * 14));
      label(c, 'To mend it:', n.x + 12, n.y + 58, { color: 'text_muted' });
      label(c, `${row.gold} gold`, n.x + 30, n.y + 74, { color: w.progress.gold >= row.gold ? 'text' : 'hp' });
      label(c, `(you have ${w.progress.gold})`, n.x + 100, n.y + 74, { color: 'text_muted' });
      row.items.forEach((it, i) => {
        const have = countItem(w.bag, it.item);
        label(c, `${it.count} ${itemRow(it.item)?.name ?? it.item}`, n.x + 30, n.y + 90 + i * 16, { color: have >= it.count ? 'text' : 'hp' });
        label(c, `(you have ${have})`, n.x + 100, n.y + 90 + i * 16, { color: 'text_muted' });
      });
      const btn = this.button();
      label(c, 'Mend the bench', btn.x + btn.w / 2, btn.y + 16, { align: 'center', color: 'cream' });
    } else if (s === 'empty') {
      RECIPES.forEach((r, i) => {
        const box = this.rowBox(i), can = hasAll(w, r.ingredients);
        label(c, itemRow(r.makes)?.name ?? r.makes, box.x + 46, box.y + 17, { size: 20, color: can ? 'text' : 'text_muted' });
        label(c, timeText(r.brewMinutes), box.x + box.w - 8, box.y + 17, { align: 'right', color: 'text_muted' });
        r.ingredients.forEach((it, k) => {
          const have = countItem(w.bag, it.item);
          label(c, `${itemRow(it.item)?.name ?? it.item} ${have}/${it.count}`, box.x + 64 + k * 92, box.y + 36, { color: have >= it.count ? 'text' : 'hp' });
        });
      });
    } else {
      const brew = w.tower.brew!, r = recipeRow(brew.recipe), left = brewLeft(w) ?? 0;
      label(c, `Brewing: ${itemRow(r?.makes ?? '')?.name ?? brew.recipe}`, n.x + n.w / 2, n.y + 24, { size: 20, align: 'center' });
      label(c, brew.ready ? 'It is ready.' : `Ready in ${timeText(left)}.`, n.x + n.w / 2, n.y + 122, { align: 'center', color: 'text_muted' });
    }
    const hint = s === 'broken' ? 'Enter: mend it' : s === 'empty' ? `${hintFor('up')} ${hintFor('down')}: choose     Enter: start the brew` : 'Come back when it is done.';
    label(c, this.message || hint, b.x + 14, b.y + b.h - 10, { color: 'cream', outline: true });
  }
}
