// The last page of the story, after the first supper in the square: the town at night from above, the game's name over it, and what the mage
// did for it in icons and numbers. It comes up out of the dark, and its button goes back to the game, which goes on.
import { assetImage } from '../../../engine/assets';
import { H, sprite, view, type Ctx } from '../../../engine/gfx';
import { VILLAGERS } from '../../../game/data/villagers';
import { timesDone } from '../../../game/memory';
import { line } from '../../../game/script';
import { told } from '../../../game/story';
import { hearts } from '../../../game/villagers';
import type { World } from '../../../game/world';
import type { UiInput } from '../../../scenes/controls';
import type { CutHost } from '../../../scenes/overlays/cutscene';
import type { Overlay } from '../../../scenes/overlays/overlay';
import { Rig, type Shot } from '../../../scenes/shots';
import { fitSize, icon, inRect, label, panel, type Rect } from '../../../scenes/ui';

const LOGO = 'ui/title/logo.png';
/** Steps it takes to come up out of the dark, and before the page itself is there and can be closed. */
const DARK = 90, READY = 130, RISE = 24;
const part = (t: number, of: number): number => { const k = Math.max(0, Math.min(1, t / of)); return k * k * (3 - 2 * k); };

export class EndingOverlay implements Overlay {
  private t = 0;
  private rig: Rig;
  private rows: ReadonlyArray<{ icon: string; n: number }>;
  private text: string;

  /** `over` is called as it closes. */
  constructor(private host: CutHost, world: World, shot: Shot, private over: () => void) {
    this.rig = new Rig(shot);
    this.text = told(world, line('supper.end.line'));
    this.rows = [
      { icon: 'icon_sky_clear', n: world.time.day },
      { icon: 'icon_pin', n: timesDone(world, 'helped') },
      { icon: 'icon_thorn', n: world.story.tally.monsters },
      { icon: 'icon_heart', n: VILLAGERS.reduce((n, v) => n + hearts(world, v.id), 0) },
    ];
  }

  private box(): Rect { return { x: Math.round(view.w / 2) - 160, y: H - 116, w: 320, h: 104 }; }
  private button(): Rect { const b = this.box(); return { x: b.x + 85, y: b.y + 66, w: 150, h: 28 }; }

  update(ui: UiInput): 'close' | void {
    this.t++;
    this.rig.step();
    const cut = this.host.cut ??= { shot: this.rig.now, away: 1, extras: [] };
    cut.away = 1;
    if (this.t < READY || !(ui.confirm || ui.cancel || (ui.tap && inRect(ui.tap, this.button())))) return;
    this.host.cut = null;
    this.over();
    return 'close';
  }

  /** It lies under the scene, which holds the view until it closes. */
  private get waits(): boolean { return this.t === 0 && this.host.cut !== null; }

  draw(c: Ctx): void {
    if (this.waits) return;
    const shade = c.createLinearGradient(0, 0, 0, H);
    shade.addColorStop(0, 'rgba(20, 10, 36, 0.6)');
    shade.addColorStop(0.5, 'rgba(20, 10, 36, 0.05)');
    shade.addColorStop(1, 'rgba(20, 10, 36, 0.3)');
    c.fillStyle = shade;
    c.fillRect(0, 0, view.w, H);
    const logo = assetImage(LOGO);
    if (logo) sprite(c, LOGO, Math.round((view.w - logo.width) / 2), 26);
    const dark = 1 - part(this.t, DARK), k = part(this.t - DARK, RISE);
    if (dark > 0) { c.fillStyle = `rgba(12, 10, 24, ${dark})`; c.fillRect(0, 0, view.w, H); }
    if (k <= 0) return;
    c.globalAlpha = k;
    const b = this.box();
    panel(c, 'panel_parchment', b);
    this.rows.forEach((r, i) => icon(c, r.icon, this.at(i), b.y + 38));
    panel(c, 'button_primary', this.button());
    c.globalAlpha = 1;
  }

  /** Where the i-th of the icons stands: the four spread over the page. */
  private at(i: number): number { return this.box().x + 34 + i * 68; }

  drawText(c: Ctx): void {
    const k = part(this.t - DARK, RISE);
    if (k <= 0) return;
    const b = this.box(), btn = this.button();
    c.globalAlpha = k;
    label(c, this.text, b.x + b.w / 2, b.y + 26, { size: fitSize(c, this.text, b.w - 28, 20), align: 'center' });
    this.rows.forEach((r, i) => label(c, String(r.n), this.at(i) + 20, b.y + 51, { size: 18 }));
    label(c, line('supper.end.button'), btn.x + btn.w / 2, btn.y + 19, { align: 'center', color: 'cream' });
    c.globalAlpha = 1;
  }
}
