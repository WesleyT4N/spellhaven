// The night between two days: what the day that ended came to, and the way into the next one. Opened by the
// play scene on 'day-started'. By then the World already holds the new morning and has been saved; this is only
// the page the player reads before stepping out into it.
import { H, view, type Ctx } from '../../engine/gfx';
import type { GameEvent } from '../../game/events';
import { featureGrowth, featureMorning } from '../../features/looks';
import { daysToDefense } from '../../game/calendar';
import { lines } from '../../game/script';
import type { World } from '../../game/world';
import type { DayGrowth } from '../../features/kinds';
import type { UiInput } from '../controls';
import { nameOfVillager } from '../requestText';
import { gauge, inRect, icon, label, panel, type Rect } from '../ui';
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
  /** What grew over the day (the town's level), if anything does. It takes a row of its own. */
  private grew: DayGrowth | null;

  /** `night` is how the defense night went, when the day that ended was one. `next` is the button's words when another page follows this one. */
  constructor(private ended: DayEnded, world: World, night?: NightEnded | null, private next?: string) {
    const t = world.time, left = daysToDefense(t.day);
    this.day = t.day;
    this.grew = featureGrowth(world);
    if (ended.reason === 'defended' || ended.reason === 'overrun') {
      const won = ended.reason === 'defended';
      this.title = won ? 'The inn held!' : 'The inn has fallen';
      const dead = night?.died.map(nameOfVillager) ?? [];
      this.lines = won ? [
        night?.killed ? `You beat back ${night.killed} monster${night.killed === 1 ? '' : 's'}. The inn stands.` : 'The monsters are gone and the inn stands.',
        'Everyone in town gives you a heart.',
      ] : [
        dead.length ? `The monsters broke in. ${dead.join(' and ')} did not live.` : 'The monsters broke in. Everyone inside was hurt.',
        ...(night?.lostGold ? [`They carried off ${night.lostGold} of your gold.`] : []),
      ];
      return;
    }
    // the morning after the queen (features/siege/)
    // (a look in on the town has just gone dark before it)
    if (ended.reason === 'dawn') { [this.title = '', ...this.lines] = lines('siege.morning'); this.t = FADE; return; }
    this.lines = [
      ...(ended.reason === 'slept' ? [] : ['You passed out at 1 AM. Half your mana is gone.']),
      // (with the attacks over there is something better to look forward to)
      ...(world.defense.over ? [featureMorning(world) ?? ''] : [left === 0 ? 'The defense night is tonight.' : `The defense night is in ${left} day${left === 1 ? '' : 's'}.`]),
    ];
  }

  private box(): Rect { const h = 180 + this.extra(); return { x: Math.round(view.w / 2) - 150, y: H / 2 - h / 2, w: 300, h }; }
  private extra(): number { return this.grew ? 28 : 0; }
  private button(): Rect { const b = this.box(); return { x: b.x + 75, y: b.y + 136 + this.extra(), w: 150, h: 28 }; }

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
    const g = this.grew;
    if (g) { icon(c, g.icon, b.x + 62, b.y + 75); gauge(c, b.x + 98, b.y + 76, 110, g.amount); }
    panel(c, 'button_primary', this.button());
  }

  drawText(c: Ctx): void {
    if (this.t < FADE) return;
    const b = this.box(), btn = this.button(), mid = b.x + b.w / 2;
    label(c, this.title || `Day ${this.ended.day} is done`, mid, b.y + 36, { size: 32, align: 'center' });
    label(c, `${this.ended.gold} gold`, b.x + 102, b.y + 62, {});
    label(c, `${this.ended.xp} experience`, b.x + 168, b.y + 62, {});
    const g = this.grew;
    if (g) {
      label(c, String(g.level), b.x + 88, b.y + 86, { size: 20, align: 'center' });
      if (g.gained) label(c, `+${g.gained}`, b.x + 216, b.y + 86);
    }
    this.lines.forEach((line, i) => label(c, line, mid, b.y + 92 + this.extra() + i * 20, { align: 'center' }));
    label(c, this.next ?? `Start day ${this.day}`, btn.x + btn.w / 2, btn.y + 19, { align: 'center', color: 'cream' });
  }
}
