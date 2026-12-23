// The page at the end of a week: what the seven days came to. The play scene opens it under the day summary of a
// defense night, so it is read after the night's own page and before the next morning. It only reads the World.
import { H, view, type Ctx } from '../../engine/gfx';
import { REQUESTS } from '../../game/data/requests';
import { everySpell } from '../../game/data/spells';
import { VILLAGERS } from '../../game/data/villagers';
import { fill, line, lines, withTown } from '../../game/script';
import { townName } from '../../game/story';
import { hearts } from '../../game/villagers';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { fitSize, icon, inRect, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';
import { must } from '../../must';

const WEEK_WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** Wide enough for the longest town name in the heading on a computer; a phone's bigger letters shrink to fit. */
const WIDE = 420;
/** Where the rows' icons and words begin. */
const ICON_X = 110, TEXT_X = 130;

export class WeekSummaryOverlay implements Overlay {
  private title: string;
  private rows: Array<{ icon: string; text: string }>;
  private last: string[];
  private next: string;

  /** `week` is the week that just ended (1 for the first); `won` is how its defense night went. */
  constructor(world: World, week: number, won: boolean) {
    const done = REQUESTS.filter(r => world.requests.byId[r.id]?.status === 'done').length;
    const friends = VILLAGERS.reduce((n, v) => n + hearts(world, v.id), 0);
    const lost = VILLAGERS.filter(v => must(world.villagers.byId[v.id], `the record of ${v.id}`).dead).length;
    const say = (part: string, values: Record<string, string | number>): string => fill(line(`screen.week.${part}`), { town: townName(world), ...values });
    this.title = say('title', { week: WEEK_WORDS[week - 1] ?? 'latest' });
    this.rows = [
      { icon: 'icon_pin', text: say('requests', { n: done, of: REQUESTS.length }) },
      { icon: 'icon_heart', text: say(lost ? 'heartsLost' : 'hearts', { n: friends, lost }) },
      { icon: 'icon_seal', text: say('spells', { n: world.spells.known.length, of: everySpell().length }) },
      { icon: 'icon_thorn', text: say('monsters', { n: world.story.tally.monsters }) },
      { icon: 'icon_coin', text: say('gold', { n: world.story.tally.gold }) },
    ];
    this.next = say('next', { n: world.time.day });
    // the closing lines are the script's (`week.won`, `week.lost`)
    this.last = lines(won ? 'week.won' : 'week.lost').map(l => withTown(l, townName(world)));
  }

  private box(): Rect { return { x: Math.round(view.w / 2) - WIDE / 2, y: H / 2 - 128, w: WIDE, h: 256 }; }
  private button(): Rect { const b = this.box(); return { x: b.x + b.w / 2 - 75, y: b.y + 212, w: 150, h: 28 }; }

  update(ui: UiInput): 'close' | void {
    if (ui.confirm || ui.cancel || (ui.tap && inRect(ui.tap, this.button()))) return 'close';
  }

  draw(c: Ctx): void {
    c.fillStyle = 'rgb(16, 18, 44)';
    c.fillRect(0, 0, view.w, H);
    const b = this.box();
    panel(c, 'panel_parchment', b);
    this.rows.forEach((r, i) => icon(c, r.icon, b.x + ICON_X, b.y + 60 + i * 22));
    panel(c, 'button_primary', this.button());
  }

  drawText(c: Ctx): void {
    const b = this.box(), btn = this.button(), mid = b.x + b.w / 2;
    label(c, this.title, mid, b.y + 38, { size: fitSize(c, this.title, b.w - 32, 26), align: 'center' });
    this.rows.forEach((r, i) => label(c, r.text, b.x + TEXT_X, b.y + 70 + i * 22, { size: fitSize(c, r.text, b.w - TEXT_X - 14, 16) }));
    this.last.forEach((line, i) => label(c, line, mid, b.y + 180 + i * 15, { size: fitSize(c, line, b.w - 32, 16), align: 'center', color: 'text_muted' }));
    label(c, this.next, btn.x + btn.w / 2, btn.y + 19, { align: 'center', color: 'cream' });
  }
}
