// Keys and touch become one Controls value per step: the Intent the rules take, plus what menus need. This is
// the only file that knows which key does what, so no rule and no overlay knows whether a keyboard or a touch
// screen is in use. Where the touch buttons sit is in touch.ts. The keys are placeholders.
import { moveAxis, taps, touchActive, wasPressed } from '../engine/input';
import type { Intent } from '../game/intent';
import { hotbarSlotAt, quickSlotAt, runeSlotAt } from './hud';
import { notePush, touchButtonAt, touchStep, type TouchButtonId } from './touch';

/** What a menu sees in one step. */
export interface UiInput {
  /** Pressed this step. */
  up: boolean; down: boolean; left: boolean; right: boolean;
  confirm: boolean; cancel: boolean;
  /** Where the screen was tapped or clicked this step, in game pixels, or null. */
  tap: { x: number; y: number } | null;
  /** A quick-item key pressed this step (0 or 1), for the bag screen to put the chosen item in that slot. */
  quick?: number | null;
  /** A hotbar key was pressed this step, for the bag screen to put the chosen item on the hotbar or take it off. */
  bar?: boolean;
  /** The craft key was pressed this step, for the bag screen to switch between its Pack and Craft tabs. */
  tab?: boolean;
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
  /** The request log key was pressed. */
  requests?: boolean;
  /** The craft key was pressed: it opens the bag screen on its Craft tab. */
  craft?: boolean;
}

const RUNE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const QUICK_KEYS = ['KeyQ', 'KeyF'];
const firstPressed = (keys: string[]): number | null => { const i = keys.findIndex(k => wasPressed(k)); return i < 0 ? null : i; };

/** Read this step's controls. Call once per step. */
export function readControls(): Controls {
  const axis = moveAxis();
  touchStep();
  // once a touch has been seen the touch buttons are on screen, and a tap on one presses it. Without them, a
  // click on a slot of the rune bar presses that rune.
  const live = touchActive(), all = taps();
  const on = new Set<TouchButtonId>();
  let slot: number | null = null, hold: number | null = null;
  for (const t of all) {
    const b = live ? touchButtonAt(t) : null;
    if (b) { on.add(b.id); notePush(b.id); }
    else if (!live) { slot ??= runeSlotAt(t); hold ??= hotbarSlotAt(t); }
  }
  const rune = (['rune0', 'rune1', 'rune2', 'rune3'] as const).findIndex(id => on.has(id));
  // H: a tap or click on a quick slot of the HUD uses it (touch buttons never sit there)
  const quickTap = all.map(quickSlotAt).find(q => q !== null) ?? null;
  return {
    intent: {
      x: axis.x, y: axis.y,
      cast: wasPressed('Space') || on.has('cast'),
      dodge: wasPressed('ShiftLeft', 'ShiftRight') || on.has('dodge'),
      rune: firstPressed(RUNE_KEYS) ?? (rune < 0 ? slot : rune),
      interact: wasPressed('KeyE') || on.has('use'),
      quick: firstPressed(QUICK_KEYS) ?? quickTap, // H: a tap or click on a quick slot uses it
      saved: wasPressed('KeyR'),
      // the hotbar: X and Z step along it (the touch button steps forward), a click on a slot takes it in hand
      ...(hold !== null ? { hold } : wasPressed('KeyX') || on.has('hold') ? { cycle: 1 as const } : wasPressed('KeyZ') ? { cycle: -1 as const } : {}),
    },
    ui: {
      up: wasPressed('KeyW', 'ArrowUp'), down: wasPressed('KeyS', 'ArrowDown'),
      left: wasPressed('KeyA', 'ArrowLeft'), right: wasPressed('KeyD', 'ArrowRight'),
      confirm: wasPressed('Enter', 'Space', 'KeyE'), cancel: wasPressed('Escape'),
      tap: all[0] ?? null,
      quick: firstPressed(QUICK_KEYS),
      bar: wasPressed('KeyX', 'KeyZ'),
      tab: wasPressed('KeyC'),
    },
    pause: wasPressed('Escape') || on.has('pause'),
    bag: wasPressed('KeyB') || on.has('bag'),
    debug: wasPressed('Backquote'),
    grimoire: wasPressed('KeyG') || on.has('grimoire'),
    mute: wasPressed('KeyM'),
    requests: wasPressed('KeyJ') || on.has('requests'),
    craft: wasPressed('KeyC'),
  };
}
