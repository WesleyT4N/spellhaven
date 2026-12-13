// Keyboard, mouse and touch input. This module only tracks what is held and what was pressed since the last
// step; src/scenes/controls.ts decides what each key means.
//
// Touch: a drag that starts on the left half of the screen is the walk stick. Every other touch is kept as a
// Hold for as long as the finger is down, so controls.ts can tell a tap on a button from a long press. Any tap
// or click is also remembered as a point for one step, for buttons and menus. Several fingers work at once.
import { view } from './gfx';

const held = new Set<string>();
const pressed = new Set<string>();

/** The touch stick: where the thumb went down and where it is now, in canvas CSS pixels. Null when not held. */
export const stick: { id: number; x0: number; y0: number; x: number; y: number } = { id: -1, x0: 0, y0: 0, x: 0, y: 0 };
let touchSeen = false;

/** A tap or click: where it landed, in game pixels. */
export interface Tap { x: number; y: number; touch: boolean }
/** A finger that is down and is not the stick: where it landed (game pixels), the steps it has been down, and whether it lifted this step. */
export interface Hold { id: number; x: number; y: number; steps: number; up: boolean }
let tapList: Tap[] = [];
let holdList: Hold[] = [];
/** True once the player has touched the screen: the HUD then shows the touch controls. */
export const touchActive = (): boolean => touchSeen;

export function initInput(canvas: HTMLCanvasElement): void {
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault();
  });
  window.addEventListener('keyup', e => held.delete(e.code));
  window.addEventListener('blur', releaseAll);

  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const touch = e.pointerType === 'touch';
    const at = { x: x * view.w / r.width, y: y * view.h / r.height };
    tapList.push({ ...at, touch });
    if (!touch) return;
    touchSeen = true;
    if (x < r.width / 2 && stick.id < 0) Object.assign(stick, { id: e.pointerId, x0: x, y0: y, x, y });
    else if (e.pointerId !== stick.id) holdList.push({ id: e.pointerId, ...at, steps: 0, up: false });
    e.preventDefault();
  });
  // a long press is a way to play here (it saves a combination), not a request for the browser's menu
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== stick.id) return;
    const r = canvas.getBoundingClientRect();
    stick.x = e.clientX - r.left; stick.y = e.clientY - r.top;
  });
  const up = (e: PointerEvent): void => {
    if (e.pointerId === stick.id) stick.id = -1;
    for (const h of holdList) if (h.id === e.pointerId) h.up = true;
  };
  canvas.addEventListener('pointerup', up);
  // a touch the browser took away (a system gesture) was not a tap: forget it
  canvas.addEventListener('pointercancel', e => {
    if (e.pointerId === stick.id) stick.id = -1;
    holdList = holdList.filter(h => h.id !== e.pointerId);
  });
}

export const isHeld = (...codes: string[]): boolean => codes.some(k => held.has(k));
export const wasPressed = (...codes: string[]): boolean => codes.some(k => pressed.has(k));
/** Every tap and click since the last step, oldest first. */
export const taps = (): readonly Tap[] => tapList;
/** Where the screen was first tapped or clicked this step, in game pixels, or null. */
export const tapped = (): { x: number; y: number } | null => tapList[0] ?? null;
/** The fingers that are down and are not the stick, and those that lifted this step. */
export const holds = (): readonly Hold[] => holdList;

/** How far the thumb must travel (CSS pixels) before the stick counts as pushed. */
const STICK_DEAD = 10;

/** The walk direction this step: each axis is -1, 0 or 1. */
export function moveAxis(): { x: number; y: number } {
  let x = (isHeld('KeyD', 'ArrowRight') ? 1 : 0) - (isHeld('KeyA', 'ArrowLeft') ? 1 : 0);
  let y = (isHeld('KeyS', 'ArrowDown') ? 1 : 0) - (isHeld('KeyW', 'ArrowUp') ? 1 : 0);
  if (stick.id >= 0) {
    const dx = stick.x - stick.x0, dy = stick.y - stick.y0;
    if (Math.hypot(dx, dy) > STICK_DEAD) {
      // snap the stick to the nearest of the 8 directions
      const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
      x = Math.round(Math.cos(a * Math.PI / 4)); y = Math.round(Math.sin(a * Math.PI / 4));
    }
  }
  return { x, y };
}

/** Call at the end of every step: presses are seen by exactly one step. */
export function endStep(): void {
  pressed.clear();
  tapList = [];
  holdList = holdList.filter(h => !h.up);
  for (const h of holdList) h.steps++;
}

export function releaseAll(): void {
  held.clear();
  pressed.clear();
  stick.id = -1;
  tapList = [];
  holdList = [];
}
