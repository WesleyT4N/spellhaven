// A phone's own keyboard and the game's screen. When it opens it takes half of the window or more: the window gets
// shorter (the Android app, some browsers), or only the part of it in sight does (the others). The game is not made
// smaller for that: it stays the size it was, held at the top of the window with the keyboard over its lower rows, and a
// screen that is typed into asks how much of it is still in sight (`shownRows`) and keeps to that.
import { H } from './gfx';

/** The window: its size, and how much of its height is in sight, all in CSS pixels. */
export interface Win { w: number; h: number; seen: number }
/** The size to lay the game out for, and whether a keyboard covers a part of it. */
export interface Room { w: number; h: number; covered: boolean }

/** Less of the window's height than this left, while a name is being typed, is a keyboard. A browser's address bar takes less away. */
const LEFT = 0.85;

/** The room the game has: the window's own, but the one it had `before` while a keyboard is what made it shorter. */
export function roomFor(before: Room | null, win: Win, typing: boolean): Room {
  if (typing && before && win.w === before.w && win.seen < before.h * LEFT) return { w: before.w, h: before.h, covered: true };
  return { w: win.w, h: win.h, covered: false };
}

let shown = H;
/** Say how many of the screen's rows (game pixels) are in sight, from the top. */
export const setShownRows = (rows: number): void => { shown = Math.max(1, Math.min(H, Math.floor(rows))); };
/** How many of the screen's rows (game pixels) are in sight, from the top: all of them, but while a phone's keyboard is open. */
export const shownRows = (): number => shown;
