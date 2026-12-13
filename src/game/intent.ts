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
  /** The saved combination was asked for this step: its runes are loaded and cast at once (runes.ts). */
  saved: boolean;
  /** Keep the combination that is loaded as the saved one (runes.ts). */
  save: boolean;
}

/** Nothing held, nothing pressed. Spread it to build an intent: `{ ...IDLE, x: 1 }`. */
export const IDLE: Readonly<Intent> = Object.freeze({ x: 0, y: 0, cast: false, dodge: false, rune: null, interact: false, quick: null, saved: false, save: false });
