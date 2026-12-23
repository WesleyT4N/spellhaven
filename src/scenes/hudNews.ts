// What on the HUD has just changed, for the parts that show only for a moment: the name of the spell being made, and
// the sky beside the clock. The play scene keeps one and steps it with the World. Looks only, and not saved.
import { STEP_HZ } from '../game/clock';
import type { GameEvent } from '../game/events';
import { forecast, weatherNow } from '../game/sky';
import type { World } from '../game/world';

/** How long the spell's name shows after a rune or a shape is pressed, and the skies after either changes. Claude's picks. */
const NAME_STEPS = 2 * STEP_HZ, SKY_STEPS = 5 * STEP_HZ;
/** The skies show each morning until this minute of the day. Claude's pick. */
const SKY_UNTIL = 7 * 60;

export class HudNews {
  private name = 0;
  private sky = 0;
  private skies = '';

  /** Once a step of the World, with what happened in it. */
  step(world: World, events: readonly GameEvent[]): void {
    if (this.name > 0) this.name--;
    if (this.sky > 0) this.sky--;
    if (events.some(e => e.type === 'rune-pressed' || e.type === 'shape-pressed')) this.name = NAME_STEPS;
    const skies = `${weatherNow(world)} ${forecast(world)}`;
    // the first look at them is not a change
    if (this.skies && skies !== this.skies) this.sky = SKY_STEPS;
    this.skies = skies;
  }

  /** The name of the spell being made is to be read. */
  get naming(): boolean { return this.name > 0; }
  /** Today's and tomorrow's skies are to be seen. */
  skyShown(world: World): boolean { return world.time.minutes < SKY_UNTIL || this.sky > 0; }
}
