// The page at the end of a week: what the seven days came to. The play scene opens it under the day summary of a
// defense night, so it is read after the night's own page and before the next morning. It only reads the World.
import { H, view, type Ctx } from '../../engine/gfx';
import { REQUESTS } from '../../game/data/requests';
import { SPELLS } from '../../game/data/spells';
import { VILLAGERS } from '../../game/data/villagers';
import { townName } from '../../game/story';
import { hearts } from '../../game/villagers';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { icon, inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

const WEEK_WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

export class WeekSummaryOverlay implements Overlay {
  private title: string;
  private rows: Array<{ icon: string; text: string }>;
  private last: string[];
  private day: number;

  /** `week` is the week that just ended (1 for the first); `won` is how its defense night went. */
  constructor(world: World, week: number, won: boolean) {
    const done = REQUESTS.filter(r => world.requests.byId[r.id]?.status === 'done').length;
    const friends = VILLAGERS.reduce((n, v) => n + hearts(world, v.id), 0);
    const lost = VILLAGERS.filter(v => world.villagers.byId[v.id].dead).length;
    this.day = world.time.day;
    this.title = `Your ${WEEK_WORDS[week - 1] ?? 'latest'} week in ${townName(world)}`;
    this.rows = [
      { icon: 'icon_pin', text: `${done} of ${REQUESTS.length} requests done` },
      { icon: 'icon_heart', text: lost ? `${friends} hearts of friendship, and ${lost} lost` : `${friends} hearts of friendship` },
      { icon: 'icon_seal', text: `${world.spells.known.length} of ${SPELLS.length} spells found` },
      { icon: 'icon_thorn', text: `${world.story.tally.monsters} monsters beaten` },
      { icon: 'icon_coin', text: `${world.story.tally.gold} gold earned` },
    ];
    this.last = won ? ['The inn held on the seventh night.', 'The town is yours to look after.']
      : ['The inn fell on the seventh night.', 'The town mends, and will try again.'];
  }

  private box(): Rect { return { x: Math.round(view.w / 2) - 160, y: H / 2 - 128, w: 320, h: 256 }; }
  private button(): Rect { const b = this.box(); return { x: b.x + 85, y: b.y + 212, w: 150, h: 28 }; }

  update(ui: UiInput): 'close' | void {
    if (ui.confirm || ui.cancel || (ui.tap && inRect(ui.tap, this.button()))) return 'close';
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgb(16, 18, 44)';
    c.fillRect(0, 0, view.w, H);
    const b = this.box();
    panel(c, 'panel_parchment', b);
    this.rows.forEach((r, i) => icon(c, r.icon, b.x + 78, b.y + 60 + i * 22));
    panel(c, 'button_primary', this.button());
  }

  drawText(c: Ctx): void {
    const b = this.box(), btn = this.button(), mid = b.x + b.w / 2;
    label(c, this.title, mid, b.y + 38, { size: 26, align: 'center' });
    this.rows.forEach((r, i) => label(c, r.text, b.x + 98, b.y + 70 + i * 22, {}));
    this.last.forEach((line, i) => label(c, line, mid, b.y + 180 + i * 15, { align: 'center', color: 'text_muted' }));
    label(c, `Start day ${this.day}`, btn.x + btn.w / 2, btn.y + 19, { align: 'center', color: 'cream' });
  }
}
