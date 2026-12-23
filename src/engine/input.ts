// Keyboard, mouse and touch input. This module only tracks what is held and what was pressed since the last
// step; src/scenes/controls.ts decides what each key means.
//
// Touch: a drag that starts on the left half of the screen is the walk stick. Every tap or click is remembered
// as a point for one step, for buttons and menus. Several fingers work at once. The first finger or mouse button
// to go down is also followed until it lifts, so a menu can let something be dragged. Every other finger is
// followed too: where it went down, how far it has slid, and when it lifts, how far it slid in all (a flick).
// Taps and lifts carry the pointer's id, so a finger can be told apart from the moment it goes down to the
// moment it lifts.
//
// A text field: a screen that asks for a name puts a real text box over the place it draws the name
// (`textField`), so a phone opens its own keyboard when it is tapped. The box itself is invisible; the screen
// reads what is typed in it and draws the text in the game's own font. Keys typed into it are the box's, not
// presses for the game, except Enter, Escape and the left and right arrows.
import { view } from './gfx';

const held = new Set<string>();
const pressed = new Set<string>();

/** The touch stick: where the thumb went down and where it is now, in canvas CSS pixels. Null when not held. */
export const stick: { id: number; x0: number; y0: number; x: number; y: number } = { id: -1, x0: 0, y0: 0, x: 0, y: 0 };
let touchSeen = false;

/** A tap or click: where it landed, in game pixels, and the pointer's id. */
export interface Tap { x: number; y: number; touch: boolean; id: number }
let tapList: Tap[] = [];
/** The pointer being followed while it is down (the first finger, or the mouse button), in game pixels. */
const drag = { id: -1, x: 0, y: 0 };
/** Where followed pointers were let go since the last step. */
let dropList: Array<{ x: number; y: number }> = [];
/** A finger let go: its pointer id, where it went down (x0, y0) and how far it had slid from there (dx, dy), in game pixels. */
export interface Lift { id: number; x0: number; y0: number; dx: number; dy: number }
/** Fingers down that are not the walk stick: where each went down and where it is, in game pixels. */
const fingers = new Map<number, { x0: number; y0: number; x: number; y: number }>();
/** Fingers let go since the last step. */
let liftList: Lift[] = [];
/** Notches the mouse wheel turned since the last step: more than 0 is down (toward the player). */
let wheel = 0;
/** True once the player has touched the screen: the HUD then shows the touch controls. */
export const touchActive = (): boolean => touchSeen;
/** Say whether a touch has been seen, without one: for tests of the touch layout. */
export const setTouchSeen = (on: boolean): void => { touchSeen = on; };

/** The page's canvas, once initInput has run: the text field is laid over it. */
let host: HTMLCanvasElement | null = null;
/** The text field, once a screen has asked for one; whether a screen asked for it this step; what was typed into it since it was last read; whether its Enter was pressed. */
const field: { el: HTMLInputElement | null; placed: boolean; edited: boolean; done: boolean } = { el: null, placed: false, edited: false, done: false };

export function initInput(canvas: HTMLCanvasElement): void {
  host = canvas;
  window.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // typing in the text field is the field's: only Enter and Escape are the game's too
    if (e.target instanceof HTMLInputElement && !['Enter', 'NumpadEnter', 'Escape', 'ArrowLeft', 'ArrowRight'].includes(e.code)) return;
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
    if (e.code.startsWith('Arrow') || e.code === 'Space' || e.code === 'Tab' || e.code === 'Quote' || e.code === 'Slash') e.preventDefault();
  });
  window.addEventListener('keyup', e => held.delete(e.code));
  window.addEventListener('blur', releaseAll);

  canvas.addEventListener('pointerdown', e => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    const touch = e.pointerType === 'touch';
    const at = { x: x * view.w / r.width, y: y * view.h / r.height };
    tapList.push({ ...at, touch, id: e.pointerId });
    if (drag.id < 0) {
      Object.assign(drag, { id: e.pointerId, ...at });
      // keep hearing from it if it leaves the canvas, so what is dragged is always let go
      // (a finger is already held to the canvas it went down on; asking again is work on every tap)
      if (!touch) try { canvas.setPointerCapture(e.pointerId); } catch { /* a pointer that is already gone */ }
    }
    if (!touch) return;
    touchSeen = true;
    if (x < r.width / 2 && stick.id < 0) Object.assign(stick, { id: e.pointerId, x0: x, y0: y, x, y });
    else fingers.set(e.pointerId, { x0: at.x, y0: at.y, ...at });
    e.preventDefault();
  });
  // the wheel over the game steps through things (the hotbar) and does not scroll the page
  canvas.addEventListener('wheel', e => { if (e.deltaY !== 0) wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
  // a finger resting on a button is not a request for the browser's menu
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('pointermove', e => {
    const r = canvas.getBoundingClientRect();
    if (e.pointerId === drag.id) { drag.x = (e.clientX - r.left) * view.w / r.width; drag.y = (e.clientY - r.top) * view.h / r.height; }
    const f = fingers.get(e.pointerId);
    if (f) { f.x = (e.clientX - r.left) * view.w / r.width; f.y = (e.clientY - r.top) * view.h / r.height; }
    if (e.pointerId !== stick.id) return;
    stick.x = e.clientX - r.left; stick.y = e.clientY - r.top;
  });
  const up = (e: PointerEvent): void => {
    if (e.pointerId === stick.id) stick.id = -1;
    const f = fingers.get(e.pointerId);
    if (f) liftList.push({ id: e.pointerId, x0: f.x0, y0: f.y0, dx: f.x - f.x0, dy: f.y - f.y0 });
    fingers.delete(e.pointerId);
    if (e.pointerId !== drag.id) return;
    const r = canvas.getBoundingClientRect();
    dropList.push({ x: (e.clientX - r.left) * view.w / r.width, y: (e.clientY - r.top) * view.h / r.height });
    drag.id = -1;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  // A finger's own events are answered here so the browser does nothing more with a tap: no made-up mouse events
  // and click after it, no waiting to see whether a second tap makes a double tap, no highlight. On a phone that
  // work lands on the page between frames, and quick taps on a button then cost frames.
  const mine = (e: TouchEvent): void => { if (e.cancelable) e.preventDefault(); };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) canvas.addEventListener(type, mine, { passive: false });
}

/** Is any of these keys held? The list form, which readers that run every step use: it makes no array (an index
 *  loop, since a for-of loop makes an iterator each call until the function is optimized). */
export function anyHeld(codes: readonly string[]): boolean {
  for (let i = 0; i < codes.length; i++) { const k = codes[i]; if (k !== undefined && held.has(k)) return true; }
  return false;
}
/** Was any of these keys pressed since the last step? The list form of wasPressed. */
export function anyPressed(codes: readonly string[]): boolean {
  for (let i = 0; i < codes.length; i++) { const k = codes[i]; if (k !== undefined && pressed.has(k)) return true; }
  return false;
}
/** Was this one key pressed since the last step? */
export const keyPressed = (code: string): boolean => pressed.has(code);
export const isHeld = (...codes: string[]): boolean => anyHeld(codes);
export const wasPressed = (...codes: string[]): boolean => anyPressed(codes);
/** Every key pressed since the last step, as key codes: for a menu that asks the player to press the key they want. */
export const pressedKeys = (): string[] => [...pressed];
/** Which way the mouse wheel turned since the last step: 1 down, -1 up, 0 not at all. */
export const wheelTurn = (): 1 | -1 | 0 => (wheel > 0 ? 1 : wheel < 0 ? -1 : 0);
/** A point the pointer was at, as the part of the screen in use measures it (`within` in gfx.ts): the pointer is followed across the whole window. */
const inView = <P extends { x: number }>(p: P): P => (view.x ? { ...p, x: p.x - view.x } : p);
/** Every tap and click since the last step, oldest first. */
export const taps = (): readonly Tap[] => (view.x ? tapList.map(inView) : tapList);
/** The fingers (not the walk stick) let go since the last step, and how far each slid. */
export const lifts = (): readonly Lift[] => liftList;
/** Each finger that is down (not the walk stick): its pointer id, where it went down, and how far it has slid since (dx, dy), in game pixels. */
export const fingersDown = (): Array<{ id: number; x: number; y: number; dx: number; dy: number }> =>
  [...fingers.entries()].map(([id, f]) => ({ id, x: f.x0 - view.x, y: f.y0, dx: f.x - f.x0, dy: f.y - f.y0 }));
/** Where the screen was first tapped or clicked this step, in game pixels, or null. */
export const tapped = (): { x: number; y: number } | null => taps()[0] ?? null;

/** Where the pointer that is held down is now, in game pixels, or null while none is down. */
export const pointerHeld = (): { x: number; y: number } | null => (drag.id < 0 ? null : { x: drag.x - view.x, y: drag.y });
/** Where a held pointer was let go this step, in game pixels, or null. */
export const pointerDropped = (): { x: number; y: number } | null => { const p = dropList[0]; return p ? inView(p) : null; };

/** How far the thumb must travel (CSS pixels) before the stick counts as pushed. */
const STICK_DEAD = 10;

/** The keys that walk each way. */
export interface WalkKeys { up: readonly string[]; down: readonly string[]; left: readonly string[]; right: readonly string[] }
const WALK_KEYS: WalkKeys = { up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'] };

/** The walk direction this step: each axis is -1, 0 or 1. The caller may say which keys walk. */
export function moveAxis(keys: WalkKeys = WALK_KEYS): { x: number; y: number } {
  let x = (anyHeld(keys.right) ? 1 : 0) - (anyHeld(keys.left) ? 1 : 0);
  let y = (anyHeld(keys.down) ? 1 : 0) - (anyHeld(keys.up) ? 1 : 0);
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

/** The text field, made the first time a screen asks for it: invisible, over the canvas, typing into it noted. */
function fieldEl(canvas: HTMLCanvasElement): HTMLInputElement {
  if (field.el) return field.el;
  const el = document.createElement('input');
  Object.assign(el, { type: 'text', autocomplete: 'off', spellcheck: false, enterKeyHint: 'done' });
  el.setAttribute('autocapitalize', 'words');
  // invisible but there to be tapped: the screen under it draws the text and the caret
  Object.assign(el.style, { position: 'fixed', opacity: '0', border: '0', padding: '0', margin: '0', background: 'transparent', color: 'transparent', caretColor: 'transparent', fontSize: '16px', zIndex: '10', userSelect: 'text' });
  el.addEventListener('input', () => { field.edited = true; });
  // what it holds when it is tapped is all chosen, so typing replaces the name on offer, as a key on the screen does
  el.addEventListener('focus', () => { el.select(); setTimeout(() => el.select(), 0); });
  el.addEventListener('keydown', e => { if (e.key === 'Enter') field.done = true; });
  (canvas.parentElement ?? document.body).appendChild(el);
  field.el = el;
  return el;
}

/**
 * Ask for the text field this step, over `r` (in game pixels), holding `value` and at most `max` letters. Call it on
 * every step the screen is open: a step that does not ask takes the field away. Returns what the player typed into
 * it since the last step, or null if nothing. On a step with nothing typed the field is set to `value`, so the
 * screen may tidy what was typed or put in a name of its own. Does nothing, and returns null, where there is no page (Node, the editor's previews).
 */
export function textField(r: { x: number; y: number; w: number; h: number }, value: string, max: number): string | null {
  if (!host) return null;
  const el = fieldEl(host), box = host.getBoundingClientRect(), k = box.height / view.h; // game pixels are square, and the height is never narrowed (`within`)
  Object.assign(el.style, { left: `${box.left + (view.x + r.x) * k}px`, top: `${box.top + r.y * k}px`, width: `${r.w * k}px`, height: `${r.h * k}px`, display: 'block' });
  el.maxLength = max;
  const typed = field.edited ? el.value : null;
  field.edited = false;
  // a value the screen changed (an idea picked, the typing tidied) goes into the field; what was just typed stays as it is
  if (typed === null && el.value !== value) el.value = value;
  if (!field.placed && document.activeElement !== el) el.focus({ preventScroll: true });
  field.placed = true;
  return typed;
}

/** How long after typing ends a phone's keyboard may still be on its way out (ms). */
const CLOSING = 700;
let typedUntil = 0;
/** Is a name being typed on a touch screen, or was one a moment ago: may a phone's keyboard be up? */
export function touchTyping(now: number): boolean {
  if (touchSeen && field.el && document.activeElement === field.el) typedUntil = now + CLOSING;
  return now < typedUntil;
}

/** Was Enter (or a phone keyboard's Done) pressed in the text field since the last step? */
export function textFieldDone(): boolean {
  const done = field.done;
  field.done = false;
  return done;
}

/**
 * Call at the end of every step: presses are seen by exactly one step. `stepped` is false where the scene did not
 * step (the dev hook's stopped clock): then no screen had the chance to ask for the text field, which stays.
 */
export function endStep(stepped = true): void {
  // the text field goes as soon as a step passes with no screen asking for it
  if (stepped && field.el && !field.placed && field.el.style.display !== 'none') { field.el.blur(); field.el.style.display = 'none'; field.edited = false; field.done = false; }
  if (stepped) field.placed = false;
  pressed.clear();
  tapList = [];
  dropList = [];
  liftList = [];
  wheel = 0;
}

export function releaseAll(): void {
  held.clear();
  pressed.clear();
  stick.id = -1;
  drag.id = -1;
  fingers.clear();
  tapList = [];
  dropList = [];
  liftList = [];
  wheel = 0;
}
