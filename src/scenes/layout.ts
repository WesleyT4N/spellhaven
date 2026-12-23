// Where everything a finger or the mouse can press on the play screen sits, and which of them a point is on.
// hud.ts draws at these places and controls.ts asks tapTarget what a tap meant, so the picture and the input
// cannot disagree, and the order in which things claim a tap is written once, here. Where the touch buttons
// themselves sit is in touch.ts; this file puts them together with the bars of the HUD.
//
// Nothing here draws, so tests/touch.ts checks it in Node on every screen shape.
import { H, view } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { BAR_SLOTS } from '../game/bag';
import { RUNES } from '../game/data/runes';
import { SHAPE_IDS } from '../game/data/spells';
import type { World } from '../game/world';
import { inRect, type Rect } from './ui';
import { touchButtonAt, touchButtons, type TouchButtonId } from './touch';

type Point = { x: number; y: number };

/**
 * Where the hotbar sits: bottom middle, under the spell bar. With touch buttons on screen it is in the same place
 * and its slots are tapped. On a narrow screen it would run under the dodge button, so there it closes up and
 * slides left to stay clear of the buttons (tests/touch.ts).
 */
export const BAR = 30, BAR_Y = H - 38;
/** The left edge of the hotbar and the gap between its slots. */
export function hotbarPlace(): { x: number; gap: number } {
  const width = (gap: number): number => BAR_SLOTS * (BAR + gap) - gap;
  const centred = Math.round(view.w / 2) - Math.floor(width(3) / 2);
  if (!touchActive()) return { x: centred, gap: 3 };
  // the furthest left a touch button reaches, with its slop and a little air
  const edge = Math.min(...touchButtons().filter(b => b.y + b.hit > BAR_Y).map(b => b.x - b.hit)) - 4;
  const gap = centred + width(3) > edge && width(3) > edge - 114 ? 1 : 3;
  return { x: Math.min(centred, edge - width(gap)), gap };
}
/** The box of hotbar slot i. */
export const hotbarSlot = (i: number): Rect => { const p = hotbarPlace(); return { x: p.x + i * (BAR + p.gap), y: BAR_Y, w: BAR, h: BAR }; };

/**
 * The spell bar, bottom middle, above the hotbar: the four rune slots, then the four shape slots, a little smaller.
 * It shows while the staff is in hand. Where the screen is too narrow for it between the keys in the two bottom
 * corners (the asset lab's test ground in a small window), it closes up.
 */
export const RUNE_SLOT = 34, RUNE_Y = H - 80, SHAPE_SLOT = 30;
const CORNERS = 132;
function spellBar(): { x: number; gap: number; shapes: number } {
  const runes = (gap: number): number => RUNES.length * (RUNE_SLOT + gap) + gap;
  const width = (gap: number): number => runes(gap) + SHAPE_IDS.length * (SHAPE_SLOT + gap) - gap;
  const gap = width(6) <= view.w - CORNERS ? 6 : 2, x = Math.round(view.w / 2) - width(gap) / 2;
  return { x, gap, shapes: x + runes(gap) };
}
/** The box of rune slot i. */
export const runeSlot = (i: number): Rect => { const b = spellBar(); return { x: b.x + i * (RUNE_SLOT + b.gap), y: RUNE_Y, w: RUNE_SLOT, h: RUNE_SLOT }; };
/** The box of shape slot i, in the order of SHAPE_IDS. */
export const shapeSlot = (i: number): Rect => { const b = spellBar(); return { x: b.shapes + i * (SHAPE_SLOT + b.gap), y: RUNE_Y + (RUNE_SLOT - SHAPE_SLOT) / 2, w: SHAPE_SLOT, h: SHAPE_SLOT }; };

/** The walk stick, bottom left, on a touch screen. */
export const STICK: Rect = { x: 24, y: H - 99, w: 83, h: 83 };

/** The two quick-item slots, under the health and mana bars. */
export const QUICK = 30;
/** The top of the quick slots and the gold box, under the health, mana and XP box. */
export const QUICK_Y = 67;
/** Where the column at the top left ends: at the quick slots, or at the brew's little panel under them while there is one. */
export const leftBottom = (world: World): number => QUICK_Y + (world.tower.brew ? 44 : QUICK);
/** The box of quick slot i (0 or 1). */
export const quickSlot = (i: number): Rect => ({ x: 70 + i * (QUICK + 4), y: QUICK_Y, w: QUICK, h: QUICK });

const slotAt = (p: Point, n: number, box: (i: number) => Rect): number | null => {
  for (let i = 0; i < n; i++) if (inRect(p, box(i))) return i;
  return null;
};
/** Which hotbar slot a point of the screen is on, or null. */
export const hotbarSlotAt = (p: Point): number | null => slotAt(p, BAR_SLOTS, hotbarSlot);
/** Which rune slot a point of the screen is on (0 to 3), or null. */
export const runeSlotAt = (p: Point): number | null => slotAt(p, RUNES.length, runeSlot);
/** Which shape slot a point of the screen is on (0 to 3), or null. */
export const shapeSlotAt = (p: Point): number | null => slotAt(p, SHAPE_IDS.length, shapeSlot);
/** Which quick slot a point of the screen is on (0 or 1), or null. */
export const quickSlotAt = (p: Point): number | null => slotAt(p, 2, quickSlot);

/** What a tap or click on the play screen landed on. */
export type TapTarget =
  | { on: 'button'; id: TouchButtonId }
  | { on: 'rune'; slot: number }
  | { on: 'shape'; slot: number }
  | { on: 'hotbar'; slot: number }
  | { on: 'quick'; slot: number };

/** What is on screen that changes what a tap can land on. */
export interface TapScreen {
  /** The touch buttons are on screen (a touch has been seen). */
  touch: boolean;
  /** The clear button is among them. */
  clear: boolean;
}

/**
 * The one thing a tap or click at this point presses, or null for bare ground. The order things claim it in:
 * a touch button first, while the touch buttons are on screen (one that is not shown takes no touch); then a
 * slot of the spell bar, a rune or a shape, which takes clicks only without touch buttons (with them the rune
 * buttons and the flick fan do that job);
 * then a hotbar slot; then a quick slot.
 */
export function tapTarget(p: Point, screen: TapScreen): TapTarget | null {
  const b = screen.touch ? touchButtonAt(p) : null;
  if (b && (b.id !== 'clear' || screen.clear)) return { on: 'button', id: b.id };
  const rune = screen.touch ? null : runeSlotAt(p);
  if (rune !== null) return { on: 'rune', slot: rune };
  const shape = screen.touch ? null : shapeSlotAt(p);
  if (shape !== null) return { on: 'shape', slot: shape };
  const bar = hotbarSlotAt(p);
  if (bar !== null) return { on: 'hotbar', slot: bar };
  const quick = quickSlotAt(p);
  return quick === null ? null : { on: 'quick', slot: quick };
}
