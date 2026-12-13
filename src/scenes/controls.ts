// Keys and touch become one Controls value per step: the Intent the rules take, plus what menus need. This is
// the only file that knows which key does what, so no rule and no overlay knows whether a keyboard or a touch
// screen is in use. Where the touch buttons sit is in touch.ts. The keys are placeholders.
import { holds, isHeld, moveAxis, taps, touchActive, wasPressed } from '../engine/input';
import type { Intent } from '../game/intent';
import { runeSlotAt } from './hud';
import { notePush, touchButtonAt, touchStep, type TouchButtonId } from './touch';

/** What a menu sees in one step. */
export interface UiInput {
  /** Pressed this step. */
  up: boolean; down: boolean; left: boolean; right: boolean;
  confirm: boolean; cancel: boolean;
  /** Where the screen was tapped or clicked this step, in game pixels, or null. */
  tap: { x: number; y: number } | null;
}
export const NO_UI: Readonly<UiInput> = Object.freeze({ up: false, down: false, left: false, right: false, confirm: false, cancel: false, tap: null });

export interface Controls {
  /** For the rules, while no overlay is open. */
  intent: Intent;
  /** For the top overlay, while one is open. */
  ui: UiInput;
  /** The pause key was pressed. */
  pause: boolean;
  /** The bag key was pressed. */
  bag: boolean;
  /** The dev overlay key was pressed. */
  debug: boolean;
  /** The grimoire key was pressed. */
  grimoire?: boolean;
  /** The mute key was pressed. */
  mute?: boolean;
}

const RUNE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const QUICK_KEYS = ['KeyQ', 'KeyF'];
const firstPressed = (keys: string[]): number | null => { const i = keys.findIndex(k => wasPressed(k)); return i < 0 ? null : i; };

/**
 * The saved combination has one key and one button for two things: a short press casts it, and holding for this
 * many steps keeps the combination that is loaded as the new saved one.
 */
export const SAVE_HOLD_STEPS = 24;
const SAVED_KEY = 'KeyR';
/** Steps the saved key has been down. */
let keyDown = 0;

/** This step's short press and long press of the saved key and the saved button. A short press counts when it lets go. */
function readSavedPress(live: boolean): { saved: boolean; save: boolean } {
  let saved = false, save = false;
  if (isHeld(SAVED_KEY)) { if (++keyDown === SAVE_HOLD_STEPS) save = true; }
  else {
    // let go before the hold was up (or pressed and let go within one step): a short press
    if (keyDown ? keyDown < SAVE_HOLD_STEPS : wasPressed(SAVED_KEY)) saved = true;
    keyDown = 0;
  }
  if (live) for (const h of holds()) {
    if (touchButtonAt(h)?.id !== 'saved') continue;
    if (h.up) saved ||= h.steps < SAVE_HOLD_STEPS;
    else { notePush('saved'); save ||= h.steps === SAVE_HOLD_STEPS; }
  }
  return { saved, save };
}

/** Read this step's controls. Call once per step. */
export function readControls(): Controls {
  const axis = moveAxis();
  touchStep();
  // once a touch has been seen the touch buttons are on screen, and a tap on one presses it. Without them, a
  // click on a slot of the rune bar presses that rune.
  const live = touchActive(), all = taps();
  const on = new Set<TouchButtonId>();
  let slot: number | null = null;
  for (const t of all) {
    const b = live ? touchButtonAt(t) : null;
    if (b) { on.add(b.id); notePush(b.id); }
    else if (!live) slot ??= runeSlotAt(t);
  }
  const rune = (['rune0', 'rune1', 'rune2', 'rune3'] as const).findIndex(id => on.has(id));
  const press = readSavedPress(live);
  // (a mouse has no long press on the button: a click on it is a short press)
  const saved = press.saved || all.some(t => !t.touch && on.has('saved') && touchButtonAt(t)?.id === 'saved'), save = press.save;
  return {
    intent: {
      x: axis.x, y: axis.y,
      cast: wasPressed('Space') || on.has('cast'),
      dodge: wasPressed('ShiftLeft', 'ShiftRight') || on.has('dodge'),
      rune: firstPressed(RUNE_KEYS) ?? (rune < 0 ? slot : rune),
      interact: wasPressed('KeyE') || on.has('use'),
      quick: firstPressed(QUICK_KEYS),
      saved, save,
    },
    ui: {
      up: wasPressed('KeyW', 'ArrowUp'), down: wasPressed('KeyS', 'ArrowDown'),
      left: wasPressed('KeyA', 'ArrowLeft'), right: wasPressed('KeyD', 'ArrowRight'),
      confirm: wasPressed('Enter', 'Space', 'KeyE'), cancel: wasPressed('Escape'),
      tap: all[0] ?? null,
    },
    pause: wasPressed('Escape') || on.has('pause'),
    bag: wasPressed('KeyB') || on.has('bag'),
    debug: wasPressed('Backquote'),
    grimoire: wasPressed('KeyG') || on.has('grimoire'),
    mute: wasPressed('KeyM'),
  };
}
