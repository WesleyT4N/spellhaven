// The load of stone on the square (../rules/town.ts): whose home it goes to. Until one comes the town's plans stand in its
// place and open the same page, with nothing to give yet. Along the foot is the town's level: how far it is to the next, what
// that one brings, and what a finished job and a won night are worth. The four homes in a list, each with its
// owner's face, and beside it the chosen one as it would stand in stone: what its owner says it will do, the runes that
// wake it and what they give. The button lays the stones. Works by key and by tap; it only asks ('lay'), and the
// rules decide.
import { assetImage } from '../../../engine/assets';
import { cell, H, view, type Ctx } from '../../../engine/gfx';
import { touchActive } from '../../../engine/input';
import { HOMES, TOP_LEVEL, TOWN_XP, type Element, type HomeRow } from '../rules/tables';
import { itemRow } from '../../../game/data/items';
import { villagerRow } from '../../../game/data/villagers';
import { HOME_ICON, shelf, townLevel, townProgress } from '../rules/levels';
import { layBlock } from '../rules/town';
import { stonesWait } from '../rules/grown';
import type { Act } from '../../../game/intent';
import { line } from '../../../game/script';
import type { World } from '../../../game/world';
import type { UiInput } from '../../../scenes/controls';
import { dim, listMove, tappedOutside } from '../../../scenes/menu';
import { hintFor } from '../../../scenes/settings';
import { fitWrap, gauge, icon, iconCentred, inRect, label, panel, type Rect } from '../../../scenes/ui';
import type { Overlay } from '../../../scenes/overlays/overlay';
import { must } from '../../../must';

const W = 440, HIGH = 322, HEAD = 34, FOOT = 38, PAD = 12, GAP = 8, LIST_W = 150, ROW_H = 56;
const RUNE: Record<Element, string> = { fire: 'rune_ember_20', water: 'rune_tide_20', earth: 'rune_root_20', wind: 'rune_gale_20' };
/** What each home's magic is good for, as icons. */
const GIVES: Record<string, readonly string[]> = { inn: ['icon_pie', 'icon_heart'], smithy: ['icon_staff'], farmhouse: ['icon_seed_herb', 'icon_seed_shroom'], cottage: ['icon_ward_barrier'] };

export class HomesOverlay implements Overlay {
  selected: number;

  /** It opens on the first home that can have the stones, or on the one named. */
  constructor(private world: World, private act: (a: Act) => void, first?: string) {
    this.selected = Math.max(0, HOMES.findIndex(h => (first === undefined ? layBlock(world, h.id) === null : h.id === first)));
  }

  private box(): Rect { return { x: Math.round((view.w - W) / 2), y: Math.round((H - HIGH) / 2), w: W, h: HIGH }; }
  private row(i: number): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + HEAD + i * (ROW_H + 4), w: LIST_W, h: ROW_H }; }
  private detail(): Rect { const b = this.box(); return { x: b.x + PAD + LIST_W + GAP, y: b.y + HEAD, w: W - PAD * 2 - LIST_W - GAP, h: HIGH - HEAD - FOOT - PAD }; }
  /** The town's level, along the foot. */
  private foot(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + HIGH - PAD - FOOT + 8, w: W - PAD * 2, h: FOOT - 8 }; }
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  private button(): Rect { const d = this.detail(); return { x: d.x + d.w / 2 - 54, y: d.y + d.h - 34, w: 108, h: 24 }; }
  private keycap(r: Rect, key: string): Rect { const w = key.length > 1 ? 24 : 14; return { x: r.x - w + 6, y: r.y + r.h - 9, w, h: 12 }; }
  private chosen(): HomeRow { return must(HOMES[this.selected], 'the chosen home'); }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.box())) return 'close';
    this.selected = listMove(ui, this.selected, HOMES.length);
    if (ui.confirm) return this.ask();
    const tap = ui.tap;
    if (!tap) return;
    if (inRect(tap, this.closeBox())) return 'close';
    if (inRect(tap, this.button())) return this.ask();
    const i = HOMES.findIndex((_, n) => inRect(tap, this.row(n)));
    if (i >= 0) this.selected = i;
  }
  private ask(): 'close' | void {
    const home = this.chosen().id;
    if (layBlock(this.world, home) !== null) return;
    this.act({ kind: 'lay', home });
    return 'close';
  }

  draw(c: Ctx): void {
    dim(c);
    panel(c, 'panel_wood', this.box());
    const close = this.closeBox(), d = this.detail(), home = this.chosen();
    panel(c, 'button_secondary', close);
    if (!touchActive()) panel(c, 'keycap', this.keycap(close, 'Esc'));
    HOMES.forEach((h, i) => {
      const r = this.row(i), look = this.world.town.homes[h.id]?.look, who = villagerRow(h.owner);
      if (i === this.selected) panel(c, 'select_ring_30', { x: r.x - 3, y: r.y - 3, w: r.w + 6, h: r.h + 6 });
      panel(c, 'panel_parchment_flat', r);
      const face = { x: r.x + 6, y: r.y + 6, w: 44, h: 44 };
      panel(c, 'portrait_frame_32', face);
      if (who) {
        c.save(); c.beginPath(); c.rect(face.x + 3, face.y + 3, face.w - 6, face.h - 6); c.clip();
        cell(c, `${who.sprite}/idle.png`, 0, 0, 48, 48, face.x - 2, face.y + 1);
        c.restore();
      }
      if (look === 'stone') icon(c, 'icon_seal', r.x + r.w - 22, r.y + 20);
      else if (look === 'laid') icon(c, 'icon_stone', r.x + r.w - 24, r.y + 20);
    });
    panel(c, 'panel_parchment_flat', d);
    this.drawFoot(c);
    // the house in stone, at half its size
    const art = assetImage(`props/stone-${home.id}.png`);
    if (art) {
      const w = Math.round(art.width / 2), h = Math.round(art.height / 2);
      c.drawImage(art, Math.round(d.x + d.w / 2 - w / 2), Math.round(d.y + 121 - h), w, h);
    }
    const { runes, all } = this.gives(home), x = Math.round(d.x + (d.w - all) / 2), y = d.y + 170;
    home.boon.wakes.forEach((el, k) => icon(c, RUNE[el], x + k * 22, y - 2));
    (GIVES[home.id] ?? []).forEach((name, k) => icon(c, name, x + runes + 22 + k * 20, y + 1));
    if (layBlock(this.world, home.id) !== null) return;
    const b = this.button();
    panel(c, 'button_primary', b);
    if (!touchActive()) panel(c, 'keycap', this.keycap(b, hintFor('interact')));
  }
  /** What the town's next level brings, as icons: a building, what is new in the store, and better streets. */
  private brings(): string[] {
    return [HOME_ICON, ...shelf(this.world.town).flatMap(g => (g.from ? [itemRow(g.item)?.icon ?? 'icon_coin'] : [])), 'icon_lamp'];
  }
  /** A house, the town's level and its bar, what the next level brings, and what is worth how much town XP: a job, and a night won. */
  private drawFoot(c: Ctx): void {
    const f = this.foot(), { done, of } = townProgress(this.world.town.xp);
    panel(c, 'panel_parchment_flat', f);
    icon(c, HOME_ICON, f.x + 10, f.y + 9);
    gauge(c, f.x + 46, f.y + 10, 96, done / of);
    if (townLevel(this.world.town.xp) >= TOP_LEVEL) return;
    this.brings().forEach((name, k) => iconCentred(c, name, f.x + 219 + k * 18, f.y + 15));
    icon(c, 'icon_note', f.x + 306, f.y + 9);
    icon(c, 'icon_boss', f.x + 356, f.y + 9);
  }
  private footText(c: Ctx): void {
    const f = this.foot(), level = townLevel(this.world.town.xp), { done, of } = townProgress(this.world.town.xp);
    label(c, String(level), f.x + 36, f.y + 20, { size: 20, align: 'center' });
    if (level >= TOP_LEVEL) return;
    label(c, `${done}/${of}`, f.x + 150, f.y + 20);
    label(c, '=', f.x + 198, f.y + 21, { size: 20 });
    label(c, `+${TOWN_XP.job}`, f.x + 320, f.y + 20);
    label(c, `+${TOWN_XP.night}`, f.x + 372, f.y + 20);
  }
  /** How wide the runes are, and the whole line of runes, = and what they give. */
  private gives(home: HomeRow): { runes: number; all: number } {
    const runes = home.boon.wakes.length * 22;
    return { runes, all: runes + 22 + (GIVES[home.id]?.length ?? 0) * 20 };
  }

  drawText(c: Ctx): void {
    const b = this.box(), close = this.closeBox(), d = this.detail(), home = this.chosen(), no = layBlock(this.world, home.id);
    label(c, line(stonesWait(this.world.town) ? 'growth.lay.title' : 'growth.plans.title'), b.x + PAD + 2, b.y + 24, { size: 24, color: 'cream', outline: true });
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    if (!touchActive()) { const k = this.keycap(close, 'Esc'); label(c, 'Esc', k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
    HOMES.forEach((h, i) => { const r = this.row(i); label(c, villagerRow(h.owner)?.name ?? '', r.x + 58, r.y + 33, { size: 20 }); });
    this.footText(c);
    // (the inn has to wait while its cat is up on the roof)
    const text = fitWrap(c, line(no === 'busy' ? 'growth.lay.cat' : `growth.${home.id}.offer`), d.w - 24, 16, 2, 14);
    text.lines.forEach((t, k) => label(c, t, d.x + 12, d.y + 136 + k * text.gap, { size: text.size }));
    const { runes, all } = this.gives(home);
    label(c, '=', Math.round(d.x + (d.w - all) / 2) + runes + 8, d.y + 185, { size: 20 });
    if (no !== null) return;
    const btn = this.button();
    label(c, line('growth.lay.button'), btn.x + btn.w / 2, btn.y + 16, { align: 'center', color: 'cream' });
    if (!touchActive()) { const key = hintFor('interact'), k = this.keycap(btn, key); label(c, key, k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
  }
}
