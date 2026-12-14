// The touch buttons: where each one sits, which one a finger is on, and which were pressed a moment ago (so the
// HUD can draw them pushed in). controls.ts turns a press into an Intent and hud.ts draws them; this file is the
// one place that knows the layout, so the two always agree.
//
// Everything sits on the right half of the screen, because a touch that starts on the left half is the walk
// stick (engine/input.ts). tests/touch.ts checks that on every screen shape.
import { H, view } from '../engine/gfx';

export type TouchButtonId = 'cast' | 'dodge' | 'use' | 'rune0' | 'rune1' | 'rune2' | 'rune3' | 'pause' | 'bag' | 'grimoire' | 'requests' | 'defenses' | 'hold';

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
/** The four rune buttons sit on an arc this far from the middle of the cast button; dodge and use on a wider one. */
const RUNE_ARC = 74, OUTER_ARC = 123;
/** Where on its arc each button sits, in degrees (180 is straight left of the cast button, 270 straight up). */
const RUNE_AT = [171, 206, 241, 276], DODGE_AT = 187, USE_AT = 257;
/** The hotbar's button sits between dodge and use: it shows the item in hand, and a tap takes the next one. */
const HOLD_AT = 222;

/** Whether the defenses button is shown: the play scene turns it on once the mage can set defenses. */
let defensesShown = false;
export const showTouchDefenses = (on: boolean): void => { defensesShown = on; };

/** Every touch button, for the screen as it is now. */
export function touchButtons(): TouchButton[] {
  const cx = view.w - 54, cy = H - 56;
  const on = (arc: number, deg: number): { x: number; y: number } =>
    ({ x: Math.round(cx + Math.cos(deg * Math.PI / 180) * arc), y: Math.round(cy + Math.sin(deg * Math.PI / 180) * arc) });
  const button = (id: TouchButtonId, sprite: string, at: { x: number; y: number }, r: number): TouchButton => ({ id, sprite, ...at, r, hit: r + TOUCH_SLOP });
  return [
    button('cast', 'touch_cast', { x: cx, y: cy }, 30),
    ...RUNE_AT.map((deg, i) => button(`rune${i}` as TouchButtonId, 'touch_rune', on(RUNE_ARC, deg), 19)),
    button('dodge', 'touch_dodge', on(OUTER_ARC, DODGE_AT), 22),
    button('use', 'touch_use', on(OUTER_ARC, USE_AT), 19),
    button('hold', 'touch_use', on(OUTER_ARC, HOLD_AT), 19),
    // the menus, top right
    button('pause', 'touch_pause', { x: view.w - 24, y: 24 }, 15),
    button('bag', 'touch_bag', { x: view.w - 62, y: 24 }, 15),
    button('grimoire', 'touch_book', { x: view.w - 100, y: 24 }, 15),
    button('requests', 'touch_requests', { x: view.w - 138, y: 24 }, 15),
    ...(defensesShown ? [button('defenses', 'touch_defenses', { x: view.w - 176, y: 24 }, 15)] : []),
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
