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
// A rune button is pressed as the finger goes down. The big button casts the runes pressed. While it has runes to
// cast (fanShown), a finger on it opens a fan of the shapes in the open corner above and left of it, and casts as
// it lifts, not as it goes down (armCast notes it, controls.ts casts): slid up it casts the runes as a bolt, up and
// a little left a wall, left and a little up a ring, left a spray (FLICKS, flickCast); lifted where it went down,
// in their own spell's shape; slid down or right, nothing.
import { H, view } from '../engine/gfx';
import { holdingStaff } from '../game/bag';
import type { ShapeId } from '../game/data/spells';
import { useHint, type UseHint } from '../game/useHint';
import { FEATURE_USES } from '../features/content';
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

/**
 * The ways the big button can be flicked, as an angle in degrees with up at 90 and left at 180, and the shape
 * each casts. They share the quarter above and left of the button, because it sits in the screen's corner and a
 * fan any other way would run off the screen. The two shapes he starts with have the plain ways, up and left.
 */
export const FLICKS: ReadonlyArray<{ shape: ShapeId; deg: number }> = [{ shape: 'bolt', deg: 90 }, { shape: 'wall', deg: 120 }, { shape: 'ring', deg: 150 }, { shape: 'spray', deg: 180 }];
/** How far past the first and last way a flick still counts as that way, in degrees: a thumb drifts. */
const FLICK_SPARE = 30;
/** How far a finger must slide from where it went down, in game pixels, before it picks a shape. */
export const FLICK_DIST = 14;

/** The shape a flick of the big button casts, from how far it slid in game pixels (y down): the nearest way, or null for a way that casts nothing. */
export function flickShape(dx: number, dy: number): ShapeId | null {
  const deg = (Math.atan2(-dy, dx) * 180 / Math.PI + 360) % 360;
  const first = FLICKS[0]?.deg ?? 0, last = FLICKS[FLICKS.length - 1]?.deg ?? 0;
  if (deg < first - FLICK_SPARE || deg > last + FLICK_SPARE) return null;
  let best: ShapeId | null = null, off = Infinity;
  for (const f of FLICKS) if (Math.abs(deg - f.deg) < off) { best = f.shape; off = Math.abs(deg - f.deg); }
  return best;
}
/**
 * What a finger let go of the big button casts, from how far it slid: 'own' (the runes in their own spell's shape)
 * if it hardly moved, the shape of the way it slid, or null for a way with no shape, which casts nothing.
 */
export const flickCast = (dx: number, dy: number): ShapeId | 'own' | null => (Math.hypot(dx, dy) < FLICK_DIST ? 'own' : flickShape(dx, dy));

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
export const USE_NAME: Record<UseHint, string> = { talk: 'Talk', gather: 'Pick', board: 'Read', bed: 'Sleep', store: 'Shop', bench: 'Brew', orders: 'Order', lift: 'Take', sow: 'Sow', harvest: 'Pick', arrange: 'Lift', setdown: 'Set', stone: 'Read', ...FEATURE_USES };
/**
 * Whether a finger on the big button opens the flick fan: the staff is in hand, runes are pressed (cast already
 * or not: a flick casts them again in another shape) and the button is the cast button, not the use button.
 */
export const fanShown = (world: World): boolean => holdingStaff(world) && world.spells.combo.length > 0 && mainButtonUse(world) === null;

// Fingers that went down on the big button while it showed the fan, by pointer id: each casts as it lifts.
const armed = new Set<number>();
/** A finger went down on the big button with the fan showing. */
export const armCast = (id: number): void => { armed.add(id); };
/** Whether a finger is one armCast noted, and forget it: it has lifted, so it casts now. */
export const fireCast = (id: number): boolean => armed.delete(id);
/** Whether a finger still down is one armCast noted, so the HUD draws its fan. */
export const castHeld = (id: number): boolean => armed.has(id);
/** Forget every noted finger that is no longer down (one let go while the game was not reading the controls). */
export const keepArmed = (down: ReadonlyArray<{ id: number }>): void => {
  for (const id of armed) if (!down.some(f => f.id === id)) armed.delete(id);
};

/** The clear button is on screen only while runes are pressed and the staff is in hand. */
export const clearShown = (world: World): boolean => holdingStaff(world) && world.spells.combo.length > 0;
