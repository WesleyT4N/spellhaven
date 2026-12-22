// The alchemy bench's screen. Broken, it shows what mending it costs. Mended, it lists what can be brewed, or shows
// the brew that is on. The play scene opens it when the mage uses the bench (a finished potion is simply picked up,
// with no screen). Like the store's, it only asks: the rules in game/alchemy.ts decide. Works by key and by tap.
import { H, view, type Ctx } from '../../engine/gfx';
import { brewLeft, brewProgress, canAfford, canBrew, hasAll } from '../../game/alchemy';
import { countItem } from '../../game/bag';
import { brewTime } from '../../game/upgrades';
import { itemRow } from '../../game/data/items';
import { RECIPES, recipeRow } from '../../game/data/recipes';
import { repairRow } from '../../game/data/repairs';
import type { GameEvent } from '../../game/events';
import type { Act } from '../../game/intent';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { ROUGH_MINUTES, roughMinutes } from '../../game/calendar';
import { bar, fitSize, fitWrap, icon, iconCentred, inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';
import { hintFor } from '../settings';
import { closeHint, dim, keysOnly, listMove, tappedOutside } from '../menu';
import { must } from '../../must';

/** "3 h", "2 h 10 min", "40 min": a stretch of game time in words. `every` rounds it up to that many minutes
 *  (a countdown passes `ROUGH_MINUTES`: game minutes go by too fast to read one by one). */
export function timeText(minutes: number, every = 1): string {
  const m = roughMinutes(minutes, every), h = Math.floor(m / 60);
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
    else if (s === 'empty') this.act({ kind: 'brew', recipe: must(RECIPES[this.selected], 'the chosen recipe').id });
    else this.act({ kind: 'collect' });
  }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel) return 'close';
    const s = this.state();
    if (s === 'empty') {
      this.selected = listMove(ui, this.selected, RECIPES.length);
    }
    if (ui.confirm) { if (s === 'brewing' && !this.world.tower.brew?.ready) return 'close'; this.go(); }
    if (tappedOutside(ui, this.box())) return 'close';
    if (ui.tap) {
      const tap = ui.tap;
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

  private itemIcon(c: Ctx, id: string, cx: number, cy: number, scale: number): void { iconCentred(c, itemRow(id)?.icon ?? '', cx, cy, scale); }

  draw(c: Ctx): void {
    dim(c);
    const b = this.box(), n = this.inner(), s = this.state(), w = this.world;
    panel(c, 'panel_wood', b);
    panel(c, 'panel_parchment_flat', n);
    if (s === 'broken') {
      const row = must(repairRow('bench'), 'the bench repair');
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
      const brew = must(w.tower.brew, 'the brew'), r = recipeRow(brew.recipe);
      panel(c, 'slot_42', { x: n.x + n.w / 2 - 21, y: n.y + 34, w: 42, h: 42 });
      if (r) this.itemIcon(c, r.makes, n.x + n.w / 2, n.y + 55, 2);
      bar(c, 'icon_moon', 'good', n.x + n.w / 2 - 59, n.y + 92, brewProgress(w));
    }
  }

  drawText(c: Ctx): void {
    const b = this.box(), n = this.inner(), s = this.state(), w = this.world;
    label(c, 'Alchemy bench', b.x + 14, b.y + 22, { size: 24, color: 'cream', outline: true });
    label(c, closeHint(undefined, 'leave'), b.x + b.w - 14, b.y + 20, { align: 'right', color: 'cream', outline: true });
    if (s === 'broken') {
      const row = must(repairRow('bench'), 'the bench repair');
      const about = fitWrap(c, row.about, n.w - 24, 16, 2);
      about.lines.forEach((line, i) => label(c, line, n.x + 12, n.y + 22 + i * 14, { size: about.size }));
      label(c, 'To mend it:', n.x + 12, n.y + 58, { color: 'text_muted' });
      label(c, `${row.gold} gold`, n.x + 30, n.y + 74, { color: w.progress.gold >= row.gold ? 'text' : 'hp' });
      label(c, `(you have ${w.progress.gold})`, n.x + 100, n.y + 74, { color: 'text_muted' });
      row.items.forEach((it, i) => {
        const have = countItem(w.bag, it.item);
        const need = `${it.count} ${itemRow(it.item)?.name ?? it.item}`;
        label(c, need, n.x + 30, n.y + 90 + i * 16, { size: fitSize(c, need, 66, 16), color: have >= it.count ? 'text' : 'hp' });
        label(c, `(you have ${have})`, n.x + 100, n.y + 90 + i * 16, { color: 'text_muted' });
      });
      const btn = this.button();
      label(c, 'Mend the bench', btn.x + btn.w / 2, btn.y + 16, { align: 'center', color: canAfford(w, row) ? 'cream' : 'text' });
    } else if (s === 'empty') {
      RECIPES.forEach((r, i) => {
        const box = this.rowBox(i), can = hasAll(w, r.ingredients);
        label(c, itemRow(r.makes)?.name ?? r.makes, box.x + 46, box.y + 17, { size: 20, color: can ? 'text' : 'text_muted' });
        label(c, timeText(brewTime(w, r.brewMinutes)), box.x + box.w - 8, box.y + 17, { align: 'right', color: 'text_muted' });
        r.ingredients.forEach((it, k) => {
          const have = countItem(w.bag, it.item);
          const need = `${itemRow(it.item)?.name ?? it.item} ${have}/${it.count}`;
          label(c, need, box.x + 64 + k * 92, box.y + 36, { size: fitSize(c, need, 70, 16), color: have >= it.count ? 'text' : 'hp' });
        });
      });
    } else {
      const brew = must(w.tower.brew, 'the brew'), r = recipeRow(brew.recipe), left = brewLeft(w) ?? 0;
      label(c, `Brewing: ${itemRow(r?.makes ?? '')?.name ?? brew.recipe}`, n.x + n.w / 2, n.y + 24, { size: 20, align: 'center' });
      label(c, brew.ready ? 'It is ready.' : `Ready in ${timeText(left, ROUGH_MINUTES)}.`, n.x + n.w / 2, n.y + 122, { align: 'center', color: 'text_muted' });
    }
    const hint = s === 'broken' ? keysOnly('Enter: mend it') : s === 'empty' ? keysOnly(`${hintFor('up')} ${hintFor('down')}: choose     Enter: start the brew`) : 'Come back when it is done.';
    label(c, this.message || hint, b.x + 14, b.y + b.h - 10, { color: 'cream', outline: true });
  }
}
