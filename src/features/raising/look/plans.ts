// The plans by the tower's door (../rules/raise.ts): the tower as it will stand once the next floor is up, and what that
// floor takes, each with how much of it the mage has. The button gives it all. Works by key and by tap; it only asks
// ('stock'), and the rules decide.
import { assetImage } from '../../../engine/assets';
import { H, view, type Ctx } from '../../../engine/gfx';
import { touchActive } from '../../../engine/input';
import { itemRow } from '../../../game/data/items';
import type { Act } from '../../../game/intent';
import { line } from '../../../game/script';
import type { World } from '../../../game/world';
import type { UiInput } from '../../../scenes/controls';
import { dim, tappedOutside } from '../../../scenes/menu';
import type { Overlay } from '../../../scenes/overlays/overlay';
import { hintFor } from '../../../scenes/settings';
import { iconCentred, inRect, label, panel, type Rect } from '../../../scenes/ui';
import { canStock, needs } from '../rules/needs';
import { nextFloor } from '../rules/reading';

const W = 330, HIGH = 268, HEAD = 34, PAD = 12, GAP = 8, ART_W = 128, ROW_H = 40;
/** The tower with the next floor on it, by how many stand now. */
const NEXT = ['props/tower-mended.png', 'props/tower-open.png', 'props/tower.png'];

export class PlansOverlay implements Overlay {
  constructor(private world: World, private act: (a: Act) => void) {}

  private box(): Rect { return { x: Math.round((view.w - W) / 2), y: Math.round((H - HIGH) / 2), w: W, h: HIGH }; }
  private art(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + HEAD, w: ART_W, h: HIGH - HEAD - PAD }; }
  private row(i: number): Rect { const a = this.art(); return { x: a.x + a.w + GAP, y: a.y + i * (ROW_H + 4), w: W - PAD * 2 - ART_W - GAP, h: ROW_H }; }
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  private button(): Rect { const r = this.row(0), b = this.box(); return { x: Math.round(r.x + r.w / 2 - 54), y: b.y + HIGH - PAD - 28, w: 108, h: 24 }; }
  private keycap(r: Rect, key: string): Rect { const w = key.length > 1 ? 24 : 14; return { x: r.x - w + 6, y: r.y + r.h - 9, w, h: 12 }; }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.box()) || !nextFloor(this.world)) return 'close';
    if (ui.confirm) return this.ask();
    if (!ui.tap) return;
    if (inRect(ui.tap, this.closeBox())) return 'close';
    if (inRect(ui.tap, this.button())) return this.ask();
  }
  private ask(): 'close' | void {
    if (!canStock(this.world)) return;
    this.act({ kind: 'stock' });
    return 'close';
  }

  draw(c: Ctx): void {
    dim(c);
    const close = this.closeBox(), art = this.art();
    panel(c, 'panel_wood', this.box());
    panel(c, 'button_secondary', close);
    if (!touchActive()) panel(c, 'keycap', this.keycap(close, 'Esc'));
    panel(c, 'panel_parchment_flat', art);
    const pic = assetImage(NEXT[this.world.floors.up] ?? '');
    if (pic) {
      const w = Math.round(pic.width * 0.6), h = Math.round(pic.height * 0.6);
      c.drawImage(pic, Math.round(art.x + (art.w - w) / 2), Math.round(art.y + art.h - h - 6), w, h);
    }
    needs(this.world).forEach((n, i) => {
      const r = this.row(i);
      panel(c, 'panel_parchment_flat', r);
      iconCentred(c, n.item === null ? 'menu_requests' : itemRow(n.item)?.icon ?? 'icon_stone', r.x + 22, r.y + r.h / 2);
      if (n.have >= n.want) iconCentred(c, 'icon_seal', r.x + r.w - 18, r.y + r.h / 2);
    });
    if (!canStock(this.world)) return;
    const b = this.button();
    panel(c, 'button_primary', b);
    if (!touchActive()) panel(c, 'keycap', this.keycap(b, hintFor('interact')));
  }

  drawText(c: Ctx): void {
    const next = nextFloor(this.world);
    if (!next) return;
    const b = this.box(), close = this.closeBox();
    label(c, line(`raise.${next.key}.title`), b.x + PAD + 2, b.y + 24, { size: 24, color: 'cream', outline: true });
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    if (!touchActive()) { const k = this.keycap(close, 'Esc'); label(c, 'Esc', k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
    needs(this.world).forEach((n, i) => { const r = this.row(i); label(c, `${Math.min(n.have, n.want)}/${n.want}`, r.x + 44, r.y + 27, { size: 20 }); });
    if (!canStock(this.world)) return;
    const btn = this.button();
    label(c, line('raise.button'), btn.x + btn.w / 2, btn.y + 16, { align: 'center', color: 'cream' });
    if (!touchActive()) { const key = hintFor('interact'), k = this.keycap(btn, key); label(c, key, k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); }
  }
}
