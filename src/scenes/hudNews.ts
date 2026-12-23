// What on the HUD has just changed, for the part that shows only for a moment: the name of the spell being made. The
// play scene keeps one and steps it with the World. Looks only, and not saved.
import { STEP_HZ } from '../game/clock';
import type { GameEvent } from '../game/events';

/** How long the spell's name shows after a rune or a shape is pressed. Claude's pick. */
const NAME_STEPS = 2 * STEP_HZ;

export class HudNews {
  private name = 0;

  /** Once a step of the World, with what happened in it. */
  step(events: readonly GameEvent[]): void {
    if (this.name > 0) this.name--;
    if (events.some(e => e.type === 'rune-pressed' || e.type === 'shape-pressed')) this.name = NAME_STEPS;
  }

  /** The name of the spell being made is to be read. */
  get naming(): boolean { return this.name > 0; }
}
