// Keys and touch become one Controls value per step: the Intent the rules take, plus what menus need. This is
// the only file that knows which key does what, so no rule and no overlay knows whether a keyboard or a touch
// screen is in use. The keys are placeholders until the controls are designed.
import { H, view } from '../engine/gfx';
import { castTapped, moveAxis, tapped, wasPressed } from '../engine/input';
import type { Intent } from '../game/intent';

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
  /** The mute key was pressed. */
  mute?: boolean;
}

const RUNE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const QUICK_KEYS = ['KeyQ', 'KeyF'];
const firstPressed = (keys: string[]): number | null => { const i = keys.findIndex(k => wasPressed(k)); return i < 0 ? null : i; };

/** The touch dodge button (the touch_dodge sprite, 45 by 47): its top-left corner on screen, left of the cast button. */
export const touchDodgeButton = (): { x: number; y: number } => ({ x: view.w - 142, y: H - 62 });
/** A tap this close to the dodge button's middle counts as pressing it. */
const DODGE_TAP_RADIUS = 28;

/** Read this step's controls. Call once per step. */
export function readControls(): Controls {
  const axis = moveAxis();
  // a touch on the right half casts, unless it lands on the dodge button
  const touch = castTapped(), at = tapped(), button = touchDodgeButton();
  const onDodge = touch && at !== null && Math.hypot(at.x - (button.x + 22), at.y - (button.y + 22)) <= DODGE_TAP_RADIUS;
  return {
    intent: {
      x: axis.x, y: axis.y,
      cast: wasPressed('Space') || (touch && !onDodge),
      dodge: wasPressed('ShiftLeft', 'ShiftRight') || onDodge,
      rune: firstPressed(RUNE_KEYS),
      interact: wasPressed('KeyE'),
      quick: firstPressed(QUICK_KEYS),
      saved: wasPressed('KeyR'),
    },
    ui: {
      up: wasPressed('KeyW', 'ArrowUp'), down: wasPressed('KeyS', 'ArrowDown'),
      left: wasPressed('KeyA', 'ArrowLeft'), right: wasPressed('KeyD', 'ArrowRight'),
      confirm: wasPressed('Enter', 'Space', 'KeyE'), cancel: wasPressed('Escape'),
      tap: tapped(),
    },
    pause: wasPressed('Escape'),
    bag: wasPressed('KeyB'),
    debug: wasPressed('Backquote'),
    mute: wasPressed('KeyM'),
  };
}
