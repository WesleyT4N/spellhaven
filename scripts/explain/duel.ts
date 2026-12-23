// The duel for the camera: a player made of code (src/features/queen/dev/player.ts) fights the queen on a copy of the
// World, step for step with the one on the screen, and what it presses there is pressed here.
import { Duelist, type Style } from '../../src/features/queen/dev/player';
import type { World } from '../../src/game/world';
import type { Keys } from './cuts';
import type { Shot } from './shot';

export const GOOD: Style = { react: 40, answers: true, dodges: true };

export class Fight {
  private player: Duelist | null = null;
  /** Into the hall, past what she says, to one of the duel's four stages, and on until `then` holds. */
  open(s: Shot, stage: number, then: (w: World) => boolean, style: Style = GOOD, script = 'day 5; teach; area hall; mana 999'): void {
    s.hook.reset(1);
    s.hook.run(script);
    s.world.duel.met = true;
    s.hook.step(1);
    if (stage > 1) s.hook.run(`queen ${stage}`);
    this.follow(s, style);
    for (let n = 0; n < 6000 && !then(s.world); n++) s.hook.step(1, this.keys(0));
    s.events = [];
  }
  /** Take the fight up from the World as it stands. */
  follow(s: Shot, style: Style = GOOD): void { this.player = new Duelist(structuredClone(s.world), style); }
  readonly keys: Keys = () => { this.player?.step(); return this.player?.last ?? {}; };
}
