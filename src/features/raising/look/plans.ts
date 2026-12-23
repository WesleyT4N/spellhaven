// The plans by the tower's door (../rules/raise.ts): the tower as it stands and as it will be with the next floor on it,
// and what that floor takes, by name, each with how much of it the mage has. The one picked says how to get it: at first
// that is the first thing still missing. The button gives it all, and is faint until he has it all. Works by key and by
// tap; it only asks ('stock'), and the rules decide.
import { assetImage } from '../../../engine/assets';
import { H, view, type Ctx } from '../../../engine/gfx';
import { touchActive } from '../../../engine/input';
import { itemRow } from '../../../game/data/items';
import type { Act } from '../../../game/intent';
import { line } from '../../../game/script';
import type { World } from '../../../game/world';
import type { UiInput } from '../../../scenes/controls';
import { dim, listMove, tappedOutside } from '../../../scenes/menu';
import type { Overlay } from '../../../scenes/overlays/overlay';
import { keycapAt } from '../../../scenes/overlays/requestDetail';
import { hintFor } from '../../../scenes/settings';
import { fitSize, fitWrap, iconCentred, inRect, label, panel, type Rect } from '../../../scenes/ui';
import { canStock, needs } from '../rules/needs';
import { nextFloor } from '../rules/reading';

const W = 490, HIGH = 272, HEAD = 34, PAD = 12, GAP = 8, ART_W = 220, ROW_H = 32, ROW_GAP = 3, HOW_H = 46;
/** The tower as it looks with so many floors up. */
const LOOKS = ['', 'props/tower-mended.png', 'props/tower-open.png', 'props/tower.png'];
/** How big the two towers are drawn, and how far the middle of each stands from the middle of the picture. */
const SMALL = 0.5, APART = 58;

export class PlansOverlay implements Overlay {
  /** The need picked, or null for none: what comes next is told then. */
  private selected: number | null;

  constructor(private world: World, private act: (a: Act) => void) { this.selected = this.missing(); }

  /** The first thing he has too little of, or null. */
  private missing(): number | null { const i = needs(this.world).findIndex(n => n.have < n.want); return i < 0 ? null : i; }
  /** Pick a need by its item, for the script editor's preview. */
  pick(item: string): void { const i = needs(this.world).findIndex(n => n.item === item); if (i >= 0) this.selected = i; }

  private box(): Rect { return { x: Math.round((view.w - W) / 2), y: Math.round((H - HIGH) / 2), w: W, h: HIGH }; }
  private art(): Rect { const b = this.box(); return { x: b.x + PAD, y: b.y + HEAD, w: ART_W, h: HIGH - HEAD - PAD }; }
  private row(i: number): Rect { const a = this.art(); return { x: a.x + a.w + GAP, y: a.y + i * (ROW_H + ROW_GAP), w: W - PAD * 2 - ART_W - GAP, h: ROW_H }; }
  private how(): Rect { const r = this.row(0); return { x: r.x, y: r.y + needs(this.world).length * (ROW_H + ROW_GAP) + 1, w: r.w, h: HOW_H }; }
  private closeBox(): Rect { const b = this.box(); return { x: b.x + b.w - PAD - 28, y: b.y + 6, w: 28, h: 22 }; }
  private button(): Rect { const r = this.row(0), b = this.box(); return { x: Math.round(r.x + r.w / 2 - 60), y: b.y + HIGH - PAD - 28, w: 120, h: 28 }; }

  update(ui: UiInput): 'close' | void {
    if (ui.cancel || tappedOutside(ui, this.box()) || !nextFloor(this.world)) return 'close';
    const n = needs(this.world).length;
    if (ui.up || ui.down) this.selected = this.selected === null ? 0 : listMove(ui, this.selected, n);
    if (ui.confirm) return this.ask();
    const tap = ui.tap;
    if (!tap) return;
    if (inRect(tap, this.closeBox())) return 'close';
    if (inRect(tap, this.button())) return this.ask();
    for (let i = 0; i < n; i++) if (inRect(tap, this.row(i))) this.selected = i;
  }
  /** Give it all; with something still missing, point at that. */
  private ask(): 'close' | void {
    if (!canStock(this.world)) { this.selected = this.missing(); return; }
    this.act({ kind: 'stock' });
    return 'close';
  }

  draw(c: Ctx): void {
    dim(c);
    const close = this.closeBox(), art = this.art(), up = this.world.floors.up;
    panel(c, 'panel_wood', this.box());
    panel(c, 'button_secondary', close);
    if (!touchActive()) panel(c, 'keycap', keycapAt(close, 'Esc'));
    panel(c, 'panel_parchment_flat', art);
    // the tower now, faint, and the tower with the floor on it
    [LOOKS[up], LOOKS[up + 1]].forEach((path, i) => {
      const pic = assetImage(path ?? '');
      if (!pic) return;
      const w = Math.round(pic.width * SMALL), h = Math.round(pic.height * SMALL);
      c.globalAlpha = i ? 1 : 0.5;
      c.drawImage(pic, Math.round(art.x + art.w / 2 + (i ? APART : -APART) - w / 2), art.y + art.h - h - 10, w, h);
      c.globalAlpha = 1;
    });
    needs(this.world).forEach((n, i) => {
      const r = this.row(i);
      panel(c, 'panel_parchment_flat', r);
      if (i === this.selected) panel(c, 'select_ring_30', { x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 });
      iconCentred(c, n.item === null ? 'menu_requests' : itemRow(n.item)?.icon ?? 'icon_stone', r.x + 20, r.y + r.h / 2, n.item === null ? 1 : 2);
    });
    const b = this.button(), ready = canStock(this.world);
    if (!ready) c.globalAlpha = 0.5;
    panel(c, ready ? 'button_primary' : 'button_secondary', b);
    c.globalAlpha = 1;
    if (ready && !touchActive()) panel(c, 'keycap', keycapAt(b, hintFor('interact')));
  }

  drawText(c: Ctx): void {
    const next = nextFloor(this.world);
    if (!next) return;
    const b = this.box(), close = this.closeBox(), art = this.art(), all = needs(this.world), ready = canStock(this.world);
    label(c, line(`raise.${next.key}.title`), b.x + PAD + 2, b.y + 24, { size: 24, color: 'cream', outline: true });
    label(c, 'X', close.x + close.w / 2, close.y + 16, { size: 20, align: 'center', color: 'cream', outline: true });
    const cap = (at: Rect, key: string): void => { if (touchActive()) return; const k = keycapAt(at, key); label(c, key, k.x + k.w / 2 + 0.5, k.y + 9, { size: 12, align: 'center' }); };
    cap(close, 'Esc');
    label(c, '>', art.x + art.w / 2, art.y + art.h / 2 + 30, { size: 32, align: 'center', color: 'text_muted' });
    all.forEach((n, i) => {
      const r = this.row(i), done = n.have >= n.want, name = n.item === null ? line('raise.jobs') : itemRow(n.item)?.name ?? n.item;
      label(c, name, r.x + 38, r.y + 21, { size: fitSize(c, name, r.w - 118, 18) });
      if (done) label(c, '✓', r.x + r.w - 14, r.y + 21, { size: 18, align: 'center', color: 'good' });
      label(c, `${Math.min(n.have, n.want)}/${n.want}`, r.x + r.w - 26, r.y + 21, { size: 18, align: 'right', color: done ? 'text_muted' : 'text' });
    });
    const how = this.how(), picked = this.selected === null ? undefined : all[this.selected];
    const text = fitWrap(c, line(picked ? `raise.how.${picked.item ?? 'jobs'}` : 'raise.how.ready'), how.w - 8, 16, 3, 14);
    text.lines.forEach((t, i) => label(c, t, how.x + 4, how.y + 13 + i * text.gap, { size: text.size }));
    const btn = this.button();
    label(c, line('raise.button'), btn.x + btn.w / 2, btn.y + 18, { align: 'center', color: ready ? 'cream' : 'text_muted' });
    if (ready) cap(btn, hintFor('interact'));
  }
}
