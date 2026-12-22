// Drawing the floating spell that moves the furniture of the tower's rooms (game/furniture.ts): the room's grid on the
// floor while a piece is in the air, the square of floor the piece would take (pale where it may stand, red where
// it may not), how high it hangs, and the line that says which key does what. The play scene draws the piece itself,
// with the other props, and the mage's own clip is characterView.ts's.
import type { Ctx } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { ROOM } from '../game/areas/room';
import { GRID, floating, groundOf, liftablePiece, placeRefusal, turnsOf, type Layout } from '../game/furniture';
import type { World } from '../game/world';
import { hudPart } from './hudParts';
import { hintFor } from './settings';
import { kitColor, label } from './ui';

/** How high a floating piece hangs over the floor, in pixels, how many steps it takes to rise there, and how slowly it bobs. */
const LIFT = 7, RISE_STEPS = 10, BOB_STEPS = 16;

let risen: { world: World; prop: string; since: number } | null = null;

/** How far the piece in the air is off the floor now: it rises when lifted, then bobs a pixel. 0 with nothing in the air. */
export function floatLift(world: World): number {
  const h = world.tower.held;
  if (!h) { risen = null; return 0; }
  if (!risen || risen.world !== world || risen.prop !== h.prop) risen = { world, prop: h.prop, since: world.step };
  const t = world.step - risen.since;
  return t < RISE_STEPS ? Math.round(LIFT * t / RISE_STEPS) : LIFT + Math.round(Math.sin((t - RISE_STEPS) / BOB_STEPS));
}

// whether the piece may stand on a square is asked of the rules once per square, not once per frame
let asked: { layout: Layout; key: string; ok: boolean } | null = null;
function mayStand(world: World, id: string, x: number, y: number, face: string): boolean {
  const key = `${id} ${x} ${y} ${face}`;
  if (!asked || asked.layout !== world.tower.layout || asked.key !== key) {
    asked = { layout: world.tower.layout, key, ok: placeRefusal(world, id, { x, y, face: world.tower.held?.face }) === null };
  }
  return asked.ok;
}

/** On the floor, in map pixels: the grid's crossings and the square the floating piece would be set down on. */
export function drawFloatFloor(c: Ctx, world: World): void {
  const p = floating(world), h = world.tower.held;
  if (!p || !h) return;
  c.save();
  c.fillStyle = kitColor('cream', '#fff6e6');
  // faint lines a square apart from the room's top-left corner, brighter where they cross
  c.globalAlpha = 0.18;
  for (let x = ROOM.x0; x <= ROOM.x1; x += GRID) c.fillRect(Math.min(x, ROOM.x1 - 1), ROOM.y0, 1, ROOM.y1 - ROOM.y0);
  for (let y = ROOM.y0; y <= ROOM.y1; y += GRID) c.fillRect(ROOM.x0, Math.min(y, ROOM.y1 - 1), ROOM.x1 - ROOM.x0, 1);
  c.globalAlpha = 0.35;
  for (let y = ROOM.y0; y <= ROOM.y1; y += GRID) for (let x = ROOM.x0; x <= ROOM.x1; x += GRID) c.fillRect(Math.min(x, ROOM.x1 - 1), Math.min(y, ROOM.y1 - 1), 1, 1);
  const g = groundOf(p), x = p.x - g.halfW, y = p.y - g.up, w = g.halfW * 2, hgt = g.up + g.down;
  if (!mayStand(world, h.prop, p.x, p.y, h.face)) c.fillStyle = kitColor('hp', '#c8352f');
  c.globalAlpha = 0.22; c.fillRect(x, y, w, hgt);
  c.globalAlpha = 0.85;
  c.fillRect(x, y, w, 1); c.fillRect(x, y + hgt - 1, w, 1); c.fillRect(x, y, 1, hgt); c.fillRect(x + w - 1, y, 1, hgt);
  c.restore();
}

/** The prop that is the room's floor and walls (areas/room.ts): the grid is drawn straight after it. */
export const ROOM_PROP = 'room';

/** Down the left side, under the purse, a word a key (the touch buttons' own words): what the keys do with a piece in the air, or the key that lifts the piece in reach. Touch buttons name themselves (hud.ts). */
export function drawFloatHints(c: Ctx, world: World): void {
  if (touchActive()) return;
  hudPart('lift hint');
  const lines: string[] = [];
  if (world.tower.held) {
    const p = floating(world);
    lines.push(`${hintFor('interact')}: set`);
    if (p && turnsOf(world, p).length > 1) lines.push(`${hintFor('cast')}: turn`);
    lines.push(`${hintFor('dodge')}: back`);
  } else {
    const near = liftablePiece(world);
    if (near) lines.push(`${near.use === 'arrange' ? hintFor('interact') : hintFor('lock')}: lift`);
  }
  // under the brew's little panel too, while there is one (hud.ts)
  const top = world.tower.brew ? 128 : 104;
  lines.forEach((line, i) => label(c, line, 10, top + i * 14, { outline: true }));
}
