// The touch buttons: where each one sits, which one a finger is on, and which were pressed a moment ago (so the
// HUD can draw them pushed in). controls.ts turns a press into an Intent and hud.ts draws them; this file is the
// one place that knows the layout, so the two always agree.
//
// Everything sits on the right half of the screen, because a touch that starts on the left half is the walk
// stick (engine/input.ts). tests/touch.ts checks that on every screen shape.
//
// The big button is two buttons in one. It is the action button (cast, place, eat: whatever the item in hand
// does) until there is something in front of the mage to talk to or use, and then it turns green, names what a
// press will do, and does that. mainButtonUse decides which, and both controls.ts and hud.ts ask it.
//
// A rune button is pressed as the finger goes down. Held and flicked one way, the same finger casts the runes
// pressed in a shape: up a bolt, left a spray, up and left a ring, up and right a wall (FLICKS). A plain tap and the big button cast
// them in their own spell's shape.
import { H, view } from '../engine/gfx';
import { holdingStaff } from '../game/bag';
import type { ShapeId } from '../game/data/spells';
import { useHint, type UseHint } from '../game/useHint';
import type { World } from '../game/world';
import { must } from '../must';

export type TouchButtonId = 'cast' | 'dodge' | 'lock' | 'clear' | 'rune0' | 'rune1' | 'rune2' | 'rune3' | 'pause' | 'bag' | 'grimoire' | 'requests';
const RUNE_BUTTONS: readonly TouchButtonId[] = ['rune0', 'rune1', 'rune2', 'rune3'];

export interface TouchButton {
  id: TouchButtonId;
  /** UI kit sprite. Round buttons are 2r+1 wide and 2 pixels taller, for the shadow under them. */
  sprite: string;
  /** The middle of the button, in game pixels. */
  x: number; y: number;
  /** The radius drawn, and the radius a finger counts within (a little more: thumbs are not precise). */
  r: number; hit: number;
}

/** How far beyond its edge a button still counts as touched, in game pixels. */
export const TOUCH_SLOP = 6;
/** The four rune buttons sit on an arc this far from the middle of the cast button; dodge, aim lock and clear on a wider one. */
const RUNE_ARC = 92, OUTER_ARC = 154;
/** Where on its arc each button sits, in degrees (180 is straight left of the cast button, 270 straight up). */
const RUNE_AT = [171, 206, 241, 276], DODGE_AT = 187, LOCK_AT = 211, CLEAR_AT = 234;

/** The ways a rune button can be flicked, as an angle in degrees with up at 90 and left at 180, and the shape each casts. */
export const FLICKS: ReadonlyArray<{ shape: ShapeId; deg: number }> = [{ shape: 'wall', deg: 45 }, { shape: 'bolt', deg: 90 }, { shape: 'ring', deg: 135 }, { shape: 'spray', deg: 180 }];
/** How far from the way a flick is meant to go it may stray and still count, in degrees. */
const FLICK_SPREAD = 22.5;

/** The shape a flick of a rune button casts, from how far it slid in game pixels (y down), or null for a way that casts nothing. */
export function flickShape(dx: number, dy: number): ShapeId | null {
  const deg = (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360;
  return FLICKS.find(f => Math.abs(deg - f.deg) <= FLICK_SPREAD)?.shape ?? null;
}

/** Whether a button is one of the four rune buttons. */
export const isRuneButton = (id: TouchButtonId): boolean => RUNE_BUTTONS.includes(id);

/**
 * Every touch button, for the screen as it is now. The radii match the sprites scripts/touchart.py draws; the
 * bottom right cluster is a quarter bigger than the first layout.
 */
export function touchButtons(): TouchButton[] {
  const cx = view.w - 68, cy = H - 70;
  const on = (arc: number, deg: number): { x: number; y: number } =>
    ({ x: Math.round(cx + Math.cos(deg * Math.PI / 180) * arc), y: Math.round(cy + Math.sin(deg * Math.PI / 180) * arc) });
  const button = (id: TouchButtonId, sprite: string, at: { x: number; y: number }, r: number): TouchButton => ({ id, sprite, ...at, r, hit: r + TOUCH_SLOP });
  return [
    button('cast', 'touch_cast', { x: cx, y: cy }, 38),
    ...RUNE_AT.map((deg, i) => button(must(RUNE_BUTTONS[i], 'a rune button'), 'touch_rune', on(RUNE_ARC, deg), 24)),
    button('dodge', 'touch_dodge', on(OUTER_ARC, DODGE_AT), 28),
    button('lock', 'touch_lock', on(OUTER_ARC, LOCK_AT), 24),
    // drops the runes pressed so far; on screen only while there are some (clearShown)
    button('clear', 'touch_clear', on(OUTER_ARC, CLEAR_AT), 21),
    // the menus, top right
    button('pause', 'touch_pause', { x: view.w - 24, y: 24 }, 15),
    button('bag', 'touch_bag', { x: view.w - 62, y: 24 }, 15),
    button('grimoire', 'touch_book', { x: view.w - 100, y: 24 }, 15),
    button('requests', 'touch_requests', { x: view.w - 138, y: 24 }, 15),
  ];
}

/**
 * The button a point of the screen is on, or null. A point just outside two buttons goes to the one whose edge
 * is nearer, so a point drawn on a button is always that button's.
 */
export function touchButtonAt(p: { x: number; y: number }): TouchButton | null {
  let best: TouchButton | null = null, bestD = Infinity;
  for (const b of touchButtons()) {
    const d = Math.hypot(p.x - b.x, p.y - b.y);
    if (d <= b.hit && d - b.r < bestD) { best = b; bestD = d - b.r; }
  }
  return best;
}

// Which buttons were pressed lately. Looks only: the HUD draws a button pushed in for a few steps after a press.
const PUSH_STEPS = 7;
let clock = 0;
const pushedAt = new Map<TouchButtonId, number>();
/** controls.ts calls this once per step, then notes each button pressed or held. */
export const touchStep = (): void => { clock++; };
export const notePush = (id: TouchButtonId): void => { pushedAt.set(id, clock); };
export const isPushed = (id: TouchButtonId): boolean => clock - (pushedAt.get(id) ?? -Infinity) < PUSH_STEPS;

/**
 * What the big button does when there is something to use, or null while it is the action button. It stays the
 * action button while he has runes ready that he has not cast (a spell is often meant for the villager or the
 * thing in front of him) and while he is locked onto a foe, so a fight is never interrupted by a chat.
 */
export function mainButtonUse(world: World): UseHint | null {
  const s = world.spells;
  if (world.tower.held) return 'setdown'; // a piece of furniture in the air: the button sets it down
  if (world.mage.lock !== null || (holdingStaff(world) && s.combo.length > 0 && !s.spent)) return null;
  return useHint(world);
}
/** What the big button says for each thing it can use. */
export const USE_NAME: Record<UseHint, string> = { talk: 'Talk', gather: 'Pick', board: 'Read', bed: 'Sleep', store: 'Shop', bench: 'Brew', orders: 'Order', lift: 'Take', sow: 'Sow', harvest: 'Pick', arrange: 'Lift', setdown: 'Set', stone: 'Read' };
/** The clear button is on screen only while runes are pressed and the staff is in hand. */
export const clearShown = (world: World): boolean => holdingStaff(world) && world.spells.combo.length > 0;
