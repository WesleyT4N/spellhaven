// Keyboard and touch input. The game reads one Intent per step (src/game/mage.ts); this module only tracks what
// is held and what was pressed since the last step.
//
// Keyboard: WASD or the arrow keys walk, Space casts. Touch: drag anywhere on the left half of the screen to
// walk (a stick appears under the thumb), tap the cast button on the right. The key choices are placeholders
// until the rune controls are designed.

const held = new Set<string>();
const pressed = new Set<string>();

/** The touch stick: where the thumb went down and where it is now, in canvas CSS pixels. Null when not held. */
export const stick: { id: number; x0: number; y0: number; x: number; y: number } = { id: -1, x0: 0, y0: 0, x: 0, y: 0 };
let touchSeen = false;
let castTap = false;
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
    if (e.pointerType !== 'touch') return;
    touchSeen = true;
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left, y = e.clientY - r.top;
    if (x < r.width / 2) {
      if (stick.id < 0) Object.assign(stick, { id: e.pointerId, x0: x, y0: y, x, y });
    } else castTap = true;
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', e => {
    if (e.pointerId !== stick.id) return;
    const r = canvas.getBoundingClientRect();
    stick.x = e.clientX - r.left; stick.y = e.clientY - r.top;
  });
  const up = (e: PointerEvent): void => { if (e.pointerId === stick.id) stick.id = -1; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}

export const isHeld = (...codes: string[]): boolean => codes.some(k => held.has(k));
export const wasPressed = (...codes: string[]): boolean => codes.some(k => pressed.has(k));
/** True once per tap on the right half of the touch screen. */
export const castTapped = (): boolean => castTap;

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
  castTap = false;
}

export function releaseAll(): void {
  held.clear();
  pressed.clear();
  stick.id = -1;
  castTap = false;
}
