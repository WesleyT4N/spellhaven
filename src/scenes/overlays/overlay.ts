// Overlays are the menus that open over the play scene: the pause menu today, then the request board, grimoire,
// bag, talk box and the rest. They stack. The top one takes the input and the world waits underneath: while any
// overlay is open the play scene does not step the World.
//
// To add one: implement Overlay in its own file in this folder and push it onto the play scene's stack
// (scene.overlays.push(...)), usually in answer to an event or a key.
import type { Ctx } from '../../engine/gfx';
import type { GameEvent } from '../../game/events';
import type { UiInput } from '../controls';

export interface Overlay {
  /** One step of input. Return 'close' to be taken off the stack. */
  update(ui: UiInput): 'close' | void;
  /** Sprites, in game pixels (screen space). */
  draw(c: Ctx): void;
  /** Text, drawn sharp on the real canvas in the same coordinates. Only the top overlay's text is drawn. */
  drawText?(c: Ctx): void;
  /** What the World reported on a step this overlay asked for (a trade, a repair), so it can say what came of it. */
  onEvents?(events: readonly GameEvent[]): void;
  /** True while the overlay is waiting for a key of the player's choosing (the options menu): no key means anything else then. */
  capturing?(): boolean;
  /** It has the whole screen: the scene underneath is not drawn while this is on top, and it chooses its own music (a vision). */
  readonly covers?: boolean;
}

export class OverlayStack {
  private items: Overlay[] = [];

  get open(): boolean { return this.items.length > 0; }
  get count(): number { return this.items.length; }
  get top(): Overlay | undefined { return this.items[this.items.length - 1]; }

  push(o: Overlay): void { this.items.push(o); }
  /** Put one under everything open, to be read after it. */
  pushUnder(o: Overlay): void { this.items.unshift(o); }
  pop(): Overlay | undefined { return this.items.pop(); }
  clear(): void { this.items.length = 0; }

  /** Give this step's input to the top overlay, and close it if it asks. */
  update(ui: UiInput): void {
    if (this.top?.update(ui) === 'close') this.items.pop();
  }

  /** Every open overlay, bottom to top. */
  draw(c: Ctx): void { for (const o of this.items) o.draw(c); }
  drawText(c: Ctx): void { this.top?.drawText?.(c); }
}
