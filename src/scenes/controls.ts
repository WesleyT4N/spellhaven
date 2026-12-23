// Keys and touch become one Controls value per step: the Intent the rules take, plus what menus need. This is
// the only file that knows which key does what, so no rule and no overlay knows whether a keyboard or a touch
// screen is in use. Where the touch buttons sit is in touch.ts. Which key does what is the player's choice: the
// keys come from settings.ts, which the options menu changes.
import { anyPressed, fingersDown, keyPressed, lifts, moveAxis, pointerDropped, pointerHeld, pressedKeys, taps, touchActive, wasPressed, wheelTurn } from '../engine/input';
import type { Intent } from '../game/intent';
import { SHAPE_IDS, type ShapeId } from '../game/data/spells';
import { devSeam } from './devSeam';
import { tapTarget } from './layout';
import { actionOf, keysFor, SHAPE_ACTIONS, SLOT_KEYS, slotKeyFree, type ActionId } from './settings';
import { armCast, fireCast, flickCast, keepArmed, notePush, touchStep, type TouchButtonId } from './touch';

/** What a menu sees in one step. */
export interface UiInput {
  /** Pressed this step. */
  up: boolean; down: boolean; left: boolean; right: boolean;
  confirm: boolean; cancel: boolean;
  /** Where the screen was tapped or clicked this step, in game pixels, or null. */
  tap: { x: number; y: number } | null;
  /** Where the finger or mouse button that is down is now, in game pixels, or null: the bag screen drags an item with it. */
  point?: { x: number; y: number } | null;
  /** Where it was let go this step, or null. */
  drop?: { x: number; y: number } | null;
  /** A hotbar slot's number key pressed this step (0 is the first slot), for the bag screen to put the chosen item in that slot. */
  slot?: number | null;
  /** Which way the mouse wheel turned this step (1 down, -1 up, 0 not at all): a long list scrolls with it. */
  wheel?: 1 | -1 | 0;
  /** A quick-item key pressed this step (0 or 1), for the bag screen to put the chosen item in that slot. */
  quick?: number | null;
  /** A hotbar key was pressed this step, for the bag screen to put the chosen item on the hotbar or take it off. */
  bar?: boolean;
  /** The craft key was pressed this step, for the bag screen to switch between its Pack and Craft tabs. */
  tab?: boolean;
  /** Every key pressed this step, as key codes: the options menu reads the key the player wants from it. */
  keys?: readonly string[];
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
  /** The quest log key was pressed. */
  requests?: boolean;
  /** The craft key was pressed: it opens the bag screen on its Craft tab. */
  craft?: boolean;
}

// These run every step, so they are loops that make no arrays or closures (readControls was a large share of
// what a frame allocated).
const pressed = (id: ActionId): boolean => anyPressed(keysFor(id));
function firstPressed(ids: readonly ActionId[]): number | null {
  for (let i = 0; i < ids.length; i++) { const id = ids[i]; if (id !== undefined && pressed(id)) return i; }
  return null;
}
function firstSlotKey(): number | null {
  for (let n = 0; n < SLOT_KEYS.length; n++) { const k = SLOT_KEYS[n]; if (k !== undefined && keyPressed(k) && slotKeyFree(n)) return n; }
  return null;
}
const RUNE_ACTIONS = ['rune0', 'rune1', 'rune2', 'rune3'] as const;
const QUICK_ACTIONS = ['quick0', 'quick1'] as const;
/**
 * Was a menu key pressed: one of `fixed`, which always work in a menu unless the player has given that key to an
 * action outside `mine`, or a key of one of the actions in `mine`.
 */
function menuPressed(fixed: readonly string[], mine: readonly ActionId[]): boolean {
  for (let i = 0; i < fixed.length; i++) {
    const k = fixed[i];
    if (k === undefined || !keyPressed(k)) continue;
    const a = actionOf(k);
    if (a === null || mine.includes(a)) return true;
  }
  for (let i = 0; i < mine.length; i++) { const id = mine[i]; if (id !== undefined && pressed(id)) return true; }
  return false;
}
const MENU = {
  up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], confirm: ['Enter', 'Space'],
} as const satisfies Record<string, readonly string[]>;
const MENU_ACTIONS = {
  up: ['up'], down: ['down'], left: ['left'], right: ['right'], confirm: ['cast', 'interact'],
} as const satisfies Record<string, readonly ActionId[]>;

/** What the play scene tells the controls about the game, so a touch means the right thing. */
export interface TouchState {
  /** The big touch button is showing something to use (touch.ts, mainButtonUse): a press interacts and does not cast. */
  use: boolean;
  /** The clear button is on screen. */
  clear: boolean;
  /**
   * The big button opens the flick fan (touch.ts, fanShown): the shapes he has learned, which a flick of it casts.
   * Null while it has no fan, and a finger on it then presses it as it goes down.
   */
  fan: readonly ShapeId[] | null;
  /** The shapes with a button in the spell row, or null while the row is not shown (layout.ts, rowShapes). */
  row: readonly ShapeId[] | null;
}

/** Read this step's controls. Call once per step. */
export function readControls(state: TouchState = { use: false, clear: false, fan: null, row: null }): Controls {
  const axis = moveAxis({ up: keysFor('up'), down: keysFor('down'), left: keysFor('left'), right: keysFor('right') });
  touchStep();
  // once a touch has been seen the touch buttons are on screen, and a tap on one presses it. Without them, a
  // click on a button of the spell row presses that rune or shape. A tap or click on a hotbar slot takes it in hand either way.
  const all = taps(), screen = { touch: touchActive(), clear: state.clear, row: state.row };
  const on = new Set<TouchButtonId>();
  let slot: number | null = null, shapeTap: number | null = null, hold: number | null = null, quickTap: number | null = null;
  // what each tap landed on is layout.ts's to say; the first tap on a bar wins it
  for (const t of all) {
    const hit = tapTarget(t, screen);
    // a finger on the big button while it has its fan casts when it lifts (below), not now
    if (hit?.on === 'button' && hit.id === 'cast' && state.fan && t.touch) { armCast(t.id); notePush(hit.id); }
    else if (hit?.on === 'button') { on.add(hit.id); notePush(hit.id); }
    else if (hit?.on === 'rune') slot ??= hit.slot;
    else if (hit?.on === 'shape') shapeTap ??= hit.slot;
    else if (hit?.on === 'hotbar') hold ??= hit.slot;
    else if (hit?.on === 'quick') quickTap ??= hit.slot;
  }
  // the number row takes a hotbar slot in hand: 1 is the first. A number the player has given to an action does that instead
  hold ??= firstSlotKey();
  const turn = wheelTurn();
  const rune = RUNE_ACTIONS.findIndex(id => on.has(id));
  // that finger let go casts the runes: slid one way, in that way's shape if he has learned it (a shape he has not
  // is pressed, and refused, so he is told); slid a way with no shape, not at all; hardly slid, as they are
  let flicked: ShapeId | null = null, released = false;
  for (const l of lifts()) {
    if (!fireCast(l.id)) continue;
    const out = flickCast(l.dx, l.dy);
    if (out === 'own') released = true;
    else if (out !== null) flicked ??= out;
  }
  keepArmed(fingersDown());
  const learned = flicked !== null && (state.fan ?? []).includes(flicked);
  const shape = SHAPE_IDS[firstPressed(SHAPE_ACTIONS) ?? shapeTap ?? -1] ?? flicked ?? undefined;
  return {
    intent: {
      x: axis.x, y: axis.y,
      cast: pressed('cast') || (on.has('cast') && !state.use) || learned || released,
      dodge: pressed('dodge') || on.has('dodge') || devSeam.autoDash === true,
      lock: pressed('lock') || on.has('lock'),
      rune: firstPressed(RUNE_ACTIONS) ?? (rune < 0 ? slot : rune),
      ...(shape !== undefined ? { shape } : {}),
      interact: pressed('interact') || (on.has('cast') && state.use),
      ...(pressed('clear') || on.has('clear') ? { clear: true } : {}),
      quick: firstPressed(QUICK_ACTIONS) ?? quickTap, // H: a tap or click on a quick slot uses it
      saved: false, // no key: nothing reads it
      // the hotbar: its two keys and the mouse wheel step along it, a tap or click on a slot or its number takes it in hand
      ...(hold !== null ? { hold } : pressed('barNext') || turn > 0 ? { cycle: 1 as const } : pressed('barLast') || turn < 0 ? { cycle: -1 as const } : {}),
    },
    ui: {
      // a menu is worked with the walk keys (and the arrows), and the cast and use keys confirm (and Enter and Space)
      up: menuPressed(MENU.up, MENU_ACTIONS.up), down: menuPressed(MENU.down, MENU_ACTIONS.down),
      left: menuPressed(MENU.left, MENU_ACTIONS.left), right: menuPressed(MENU.right, MENU_ACTIONS.right),
      confirm: menuPressed(MENU.confirm, MENU_ACTIONS.confirm), cancel: wasPressed('Escape'),
      tap: all[0] ?? null,
      point: pointerHeld(), drop: pointerDropped(), wheel: turn,
      slot: firstSlotKey(),
      quick: firstPressed(QUICK_ACTIONS),
      keys: pressedKeys(),
      bar: pressed('barNext') || pressed('barLast'),
      tab: pressed('craft'),
    },
    pause: wasPressed('Escape') || on.has('pause'),
    bag: pressed('bag') || on.has('bag'),
    debug: wasPressed('Backquote'),
    grimoire: pressed('grimoire') || on.has('grimoire'),
    mute: pressed('mute'),
    requests: pressed('requests') || on.has('requests'),
    craft: pressed('craft'),
  };
}
