// What the player asks for in one step. src/scenes/controls.ts builds it from keys or touch; tests and the dev
// script build it by hand. The rules never know which.
import type { ShapeId } from './data/spells';


export interface Intent {
  /** Walk direction: each axis is -1, 0 or 1 (screen axes: +x east, +y south). */
  x: number; y: number;
  /** The action key was pressed this step. With the staff in hand it casts; with a defense in hand it sets it
   *  down; with food or a potion in hand he eats or drinks it (hotbar.ts). */
  cast: boolean;
  /** Dodge (the quick dodge step) was pressed this step. */
  dodge: boolean;
  /** A rune slot pressed this step (0 to 3), or null. It adds that rune to the combination (runes.ts). */
  rune: number | null;
  /** A shape key pressed this step (7 8 9 on the keyboard): the shape of the spell being built (runes.ts). Left out on most steps. */
  shape?: ShapeId;
  /** Aim lock was pressed this step: lock onto a foe, or let go of the one he is locked onto (mage.ts). */
  lock: boolean;
  /** Clear was pressed this step: the runes pressed so far are dropped (runes.ts). Left out on most steps. */
  clear?: boolean;
  /** Interact (talk, use, pick up) was pressed this step. */
  interact: boolean;
  /** A quick-item slot pressed this step (0 or 1), or null: the mage eats or drinks what is in that slot (consume.ts). */
  quick: number | null;
  /** The saved-combination key was pressed this step. Nothing reads it yet. */
  saved: boolean;
  /** Go to bed and sleep until morning. It only works next to a bed (see time.ts); the play scene sets it once the
   *  player has said yes at the bed. */
  sleep?: boolean;
  /** Lie down until dusk on a defense day, when the bed will not let him sleep the night away (see time.ts). */
  rest?: boolean;
  /**
   * Something chosen in a menu: a trade at the store, a repair or a brew at the bench, an item used from the bag.
   * The play scene sets it for one step once the player has chosen; tower.ts checks it and carries it out.
   */
  act?: Act;
  /** Take this hotbar slot in hand (0 to BAR_SLOTS - 1). Left out on most steps. */
  hold?: number;
  /** Take the next (1) or the last (-1) filled hotbar slot in hand. */
  cycle?: 1 | -1;
  /** A request id the mage takes this step (chosen on the request board). Left out on most steps. */
  take?: string;
  /** A taken request to follow in the quest tracker (chosen in the quest log); '' or the one already followed goes back to the story's goal. */
  track?: string;
}

/** What a menu can ask the rules to do. Each one is checked by the rules: being asked is not enough. */
export type Act =
  | { kind: 'buy'; item: string }
  | { kind: 'sell'; item: string }
  | { kind: 'repair'; repair: string }
  | { kind: 'brew'; recipe: string }
  | { kind: 'collect' }
  // order a tower upgrade from the smith (upgrades.ts)
  | { kind: 'order'; upgrade: string }
  // spend a skill point on a skill (skills.ts)
  | { kind: 'learn'; skill: string }
  | { kind: 'use'; item: string }
  | { kind: 'quick'; slot: number; item: string }
  // put an item on the hotbar, or take it off if it is there; with a slot, put it in that slot (hotbar.ts, placeOnBar)
  | { kind: 'bar'; item: string; slot?: number }
  // defense night (stream I): make a defense from its materials, set one down in front of the mage, or take back the nearest one
  | { kind: 'make'; ward: string }
  | { kind: 'place'; ward: string }
  | { kind: 'lift' }
  // the tower's furniture (furniture.ts): stand a piece at a spot, facing a way, or put every piece back. `face` is
  // any word, since a hand-written script can send anything: the rule refuses one that is no facing
  | { kind: 'move'; prop: string; x: number; y: number; face?: string }
  | { kind: 'tidy' }
  // the story (stream K): the name chosen for the town on the naming screen
  | { kind: 'name'; name: string }
  // the growing town (growth.ts): give the load of stone on the square to a home, or say which traveller builds first
  | { kind: 'lay'; home: string }
  | { kind: 'welcome'; who: string };

/** Nothing held, nothing pressed. Spread it to build an intent: `{ ...IDLE, x: 1 }`. */
export const IDLE: Readonly<Intent> = Object.freeze({ x: 0, y: 0, cast: false, dodge: false, lock: false, rune: null, interact: false, quick: null, saved: false });
