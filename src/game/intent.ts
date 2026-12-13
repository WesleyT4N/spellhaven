// What the player asks for in one step. src/scenes/controls.ts builds it from keys or touch; tests and the dev
// script build it by hand. The rules never know which.

export interface Intent {
  /** Walk direction: each axis is -1, 0 or 1 (screen axes: +x east, +y south). */
  x: number; y: number;
  /** Cast was pressed this step. */
  cast: boolean;
  /** Dodge (the quick dodge step) was pressed this step. */
  dodge: boolean;
  /** A rune slot pressed this step (0 to 3), or null. It adds that rune to the combination (runes.ts). */
  rune: number | null;
  /** Interact (talk, use, pick up) was pressed this step. */
  interact: boolean;
  /** A quick-item slot pressed this step (0 or 1), or null. Nothing reads it yet. */
  quick: number | null;
  /** The saved-combination key was pressed this step. Nothing reads it yet. */
  saved: boolean;
  /** Go to bed and sleep until morning. It only works next to a bed (see time.ts); the play scene sets it once the
   *  player has said yes at the bed. */
  sleep?: boolean;
  /** A request id the mage takes this step (chosen on the request board). Left out on most steps. */
  take?: string;
}

/** Nothing held, nothing pressed. Spread it to build an intent: `{ ...IDLE, x: 1 }`. */
export const IDLE: Readonly<Intent> = Object.freeze({ x: 0, y: 0, cast: false, dodge: false, rune: null, interact: false, quick: null, saved: false });
