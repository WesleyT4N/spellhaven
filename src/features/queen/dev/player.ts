// A player made of code for the duel, to check that it can be won, how long it takes and that nothing of hers is unavoidable
// (tests/queen.ts, `npm run sim`). It reads the World as a player reads the screen and answers with an Intent a step.
import type { Intent } from '../../../game/intent';
import { IDLE } from '../../../game/intent';
import { RUNES } from '../../../game/data/runes';
import { TILE } from '../../../game/area';
import type { GameEvent } from '../../../game/events';
import { stepWorld, type World } from '../../../game/world';
import { herself } from '../rules/duel';
import { isOpen } from '../rules/reading';
import { ROOM } from '../rules/hall';
import { OPPOSITE, SPIKES, WAVE, type Element } from '../rules/tables';

/** How somebody plays: how long they take to see what a lit stone is, whether they answer with the opposite element, and whether they get out of the way. */
export interface Style { react: number; answers: boolean; dodges: boolean }

const runeIndex = (e: Element): number => RUNES.findIndex(r => r.id === e);

export class Duelist {
  /** Steps since the stone lit, and the presses still to make. */
  private seen = 0;
  private queue: Array<Partial<Intent>> = [];
  private loaded = '';
  private answeredRow = -1;
  /** What was pressed last, so that a duel can be played again elsewhere. */
  last: Intent = IDLE;

  constructor(readonly world: World, readonly style: Style) {}

  /** Press a spell in and cast it: runes one a step, then the shape, then cast. The one still loaded is only cast again. */
  private press(runes: readonly Element[]): void {
    const key = runes.join();
    if (this.loaded !== key) this.queue.push(...runes.map(e => ({ rune: runeIndex(e) })), { shape: 'bolt' });
    this.queue.push({ cast: true });
    this.loaded = key;
  }

  /** The way he wants to walk: out from under her spells first, else to a good distance from her. */
  private way(): { x: number; y: number; dodge: boolean } {
    const m = this.world.mage, her = herself(this.world);
    let x = 0, y = 0, dodge = false;
    if (this.style.dodges) for (const p of this.world.duel.spells) {
      if (p.kind === 'marks') { x += m.x < TILE * 11 ? 1 : -1; continue; }
      if (p.kind === 'wave') {
        const near = (m.x - p.x) * p.dir;
        if (near < -WAVE.half * 2) continue;
        if (Math.abs(m.y - p.gap) > WAVE.gap - 8) { y += p.gap > m.y ? 3 : -3; if (near < 26 && Math.abs(m.y - p.gap) > WAVE.gap) { dodge = true; x -= p.dir * 6; } }
        continue;
      }
      const dx = m.x - p.x, dy = m.y - p.y, far = Math.hypot(dx, dy) || 1;
      if (p.kind === 'mark') { if (far < SPIKES.radius + 14) { x += dx / far * 2 + 0.01; y += dy / far * 2; } continue; }
      if (p.kind === 'whirl') { if (far < 90) { x += dx / far * 1.5; y += dy / far * 1.5; } if (far < 24) dodge = true; continue; }
      // a ball: step off its line if it is coming his way
      const v = Math.hypot(p.vx, p.vy), along = (dx * p.vx + dy * p.vy) / v, off = (dx * p.vy - dy * p.vx) / v;
      if (along > 0 && along < 110 && Math.abs(off) < 18) { const s = off >= 0 ? 1 : -1; x += p.vy / v * s * 2; y += -p.vx / v * s * 2; if (along < 22) dodge = true; }
    }
    if (!x && !y && her) {
      const dx = m.x - her.x, dy = m.y - her.y, far = Math.hypot(dx, dy) || 1;
      if (this.world.duel.phase === 'waits') { y = -1; } else if (far > 130) { x = -dx; y = -dy; } else if (far < 80) { x = dx; y = dy; }
    }
    // off the walls
    if (m.x < ROOM.x0 + 26 && x < 0) x = 0.4; if (m.x > ROOM.x1 - 26 && x > 0) x = -0.4;
    if (m.y < ROOM.y0 + 26 && y < 0) y = 0.4; if (m.y > ROOM.y1 - 26 && y > 0) y = -0.4;
    const len = Math.hypot(x, y);
    return len > 1e-6 ? { x: x / len, y: y / len, dodge } : { x: 0, y: 0, dodge };
  }

  step(): GameEvent[] {
    const w = this.world, m = w.mage, d = w.duel, go = this.way();
    const intent: Intent = { ...IDLE, x: go.x, y: go.y };
    this.seen = d.phase === 'fight' && d.act === 'warn' ? this.seen + 1 : 0;
    const element = d.element, idle = m.state !== 'cast' && this.queue.length === 0;
    if (herself(w) && m.lock === null && d.phase === 'fight') intent.lock = true;
    else if (this.queue.length) Object.assign(intent, this.queue.shift());
    else if (go.dodge && m.dodgeCd === 0 && m.state !== 'dodge') intent.dodge = true;
    else if (d.phase === 'fight' && idle) {
      if (isOpen(w)) { if (m.mana >= 18) this.press(['fire', 'fire']); else if (m.mana >= 8) this.press(['fire']); }
      else if (this.style.answers && element && this.seen >= this.style.react && this.answeredRow !== d.made * 10 + d.row) { this.answeredRow = d.made * 10 + d.row; this.press([OPPOSITE[element]]); }
      else if (!this.style.answers && m.mana >= 8) this.press(['fire']);
    }
    this.last = intent;
    return stepWorld(w, intent);
  }
}
