// The night between two days: what the day that ended came to, and the way into the next one. Opened by the
// play scene on 'day-started'. By then the World already holds the new morning and has been saved; this is only
// the page the player reads before stepping out into it.
import { H, view, type Ctx } from '../../engine/gfx';
import type { GameEvent } from '../../game/events';
import { clockText, daysToDefense } from '../../game/time';
import type { World } from '../../game/world';
import type { UiInput } from '../controls';
import { nameOfVillager } from '../requestText';
import { inRect, icon, label, panel, type Rect } from '../ui';
import type { Overlay } from './overlay';

type DayEnded = Extract<GameEvent, { type: 'day-ended' }>;
type NightEnded = Extract<GameEvent, { type: 'night-ended' }>;
/** Steps the night takes to fall before the page can be closed. */
const FADE = 30;

export class DaySummaryOverlay implements Overlay {
  private t = 0;
  private lines: string[];
  private day: number;
  private title = '';

  /** `night` is how the defense night went, when the day that ended was one. `next` is the button's words when another page follows this one. */
  constructor(private ended: DayEnded, world: World, night?: NightEnded | null, private next?: string) {
    const t = world.time, left = daysToDefense(t.day);
    this.day = t.day;
    if (ended.reason === 'defended' || ended.reason === 'overrun') {
      const won = ended.reason === 'defended';
      this.title = won ? 'The inn held!' : 'The inn has fallen';
      const dead = night?.died.map(nameOfVillager) ?? [];
      this.lines = won ? [
        night?.killed ? `You beat back ${night.killed} monster${night.killed === 1 ? '' : 's'}. The inn stands.` : 'The monsters are gone and the inn stands.',
        'Everyone in town gives you a heart.',
        'You wake at 6 AM in the tower, rested.',
      ] : [
        dead.length ? `The monsters broke in. ${dead.join(' and ')} did not live.` : 'The monsters broke in. Everyone inside was hurt.',
        night?.lostGold ? `They carried off ${night.lostGold} of your gold.` : 'The town will need time to mend.',
        'You wake at 6 AM in the tower.',
      ];
      return;
    }
    this.lines = [
      ended.reason === 'slept' ? `You went to bed at ${clockText(ended.minutes, 10)} and slept well.`
        : 'Still up at 1 AM, you passed out where you stood.',
      ended.reason === 'slept' ? 'You wake at 6 AM, rested: full health and mana.'
        : `You wake late, at ${clockText(t.minutes)}, with half your mana.`,
      left === 0 ? 'The defense night is tonight.' : `The defense night is in ${left} day${left === 1 ? '' : 's'}.`,
    ];
  }

  private box(): Rect { return { x: Math.round(view.w / 2) - 150, y: H / 2 - 104, w: 300, h: 208 }; }
  private button(): Rect { const b = this.box(); return { x: b.x + 75, y: b.y + 164, w: 150, h: 28 }; }

  update(ui: UiInput): 'close' | void {
    if (this.t < FADE) { this.t++; return; }
    if (ui.confirm || ui.cancel || (ui.tap && inRect(ui.tap, this.button()))) return 'close';
  }

  draw(c: Ctx): void {
    c.fillStyle = `rgba(16, 18, 44, ${Math.min(1, this.t / FADE)})`;
    c.fillRect(0, 0, view.w, H);
    if (this.t < FADE) return;
    const b = this.box();
    panel(c, 'panel_parchment', b);
    icon(c, 'icon_coin', b.x + 86, b.y + 52);
    panel(c, 'button_primary', this.button());
  }

  drawText(c: Ctx): void {
    if (this.t < FADE) return;
    const b = this.box(), btn = this.button(), mid = b.x + b.w / 2;
    label(c, this.title || `Day ${this.ended.day} is done`, mid, b.y + 36, { size: 32, align: 'center' });
    label(c, `${this.ended.gold} gold`, b.x + 102, b.y + 62, {});
    label(c, `${this.ended.xp} experience`, b.x + 168, b.y + 62, {});
    this.lines.forEach((line, i) => label(c, line, mid, b.y + 92 + i * 20, { align: 'center', color: i === 2 ? 'text_muted' : 'text' }));
    label(c, this.next ?? `Start day ${this.day}`, btn.x + btn.w / 2, btn.y + 19, { align: 'center', color: 'cream' });
  }
}
