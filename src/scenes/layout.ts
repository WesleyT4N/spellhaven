// Where everything a finger or the mouse can press on the play screen sits, and which of them a point is on.
// hud.ts draws at these places and controls.ts asks tapTarget what a tap meant, so the picture and the input
// cannot disagree, and the order in which things claim a tap is written once, here. Where the touch buttons
// themselves sit is in touch.ts; this file puts them together with the bars of the HUD.
//
// Nothing here draws, so tests/touch.ts checks it in Node on every screen shape.
import { H, view } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { BAR_SLOTS, holdingStaff } from '../game/bag';
import { RUNES } from '../game/data/runes';
import { SHAPE_IDS, type ShapeId } from '../game/data/spells';
import type { World } from '../game/world';
import { inRect, type Rect } from './ui';
import { touchButtonAt, touchButtons, type TouchButtonId } from './touch';

type Point = { x: number; y: number };

/**
 * Where the hotbar sits: bottom middle, under the spell row. With touch buttons on screen it is in the same place
 * and its slots are tapped. On a narrow screen it would run under the dodge button, so there it closes up and
 * slides left to stay clear of the buttons (tests/touch.ts).
 */
export const BAR = 30, BAR_Y = H - 38;
/** The left edge of the hotbar and the gap between its slots. Kept until the screen's width or the touch buttons change: every slot asks several times a frame. */
export function hotbarPlace(): { readonly x: number; readonly gap: number } {
  const touch = touchActive();
  if (!bar || bar.w !== view.w || bar.touch !== touch) bar = { w: view.w, touch, ...placeBar(touch) };
  return bar;
}
let bar: { w: number; touch: boolean; x: number; gap: number } | null = null;
function placeBar(touch: boolean): { x: number; gap: number } {
  const width = (gap: number): number => BAR_SLOTS * (BAR + gap) - gap;
  const centred = Math.round(view.w / 2) - Math.floor(width(3) / 2);
  if (!touch) return { x: centred, gap: 3 };
  // the furthest left a touch button reaches, with its slop and a little air
  const edge = Math.min(...touchButtons().filter(b => b.y + b.hit > BAR_Y).map(b => b.x - b.hit)) - 4;
  const gap = centred + width(3) > edge && width(3) > edge - 114 ? 1 : 3;
  return { x: Math.min(centred, edge - width(gap)), gap };
}
/** The left edge of hotbar slot i, and its box. */
export const hotbarX = (i: number): number => { const p = hotbarPlace(); return p.x + i * (BAR + p.gap); };
export const hotbarSlot = (i: number): Rect => ({ x: hotbarX(i), y: BAR_Y, w: BAR, h: BAR });

/** How big the card of the spell being made is, frame and all. */
export const CARD = 34;
/** The card of the spell being made (spellCard.ts): over the middle of the hotbar, and of the screen where the hotbar has not slid aside. */
export function spellCardPlace(): Rect {
  const first = hotbarSlot(0), last = hotbarSlot(BAR_SLOTS - 1);
  return { x: Math.round((first.x + last.x + last.w - CARD) / 2), y: BAR_Y - 41, w: CARD, h: CARD };
}
/**
 * The spell row, with a keyboard, while the staff is in hand: a small button for each rune left of the card, and one
 * for each shape right of it. Each has its key written under it.
 */
export const BUTTON = 20;
const BUTTON_GAP = 4, BUTTON_Y = BAR_Y - 38, CARD_GAP = 14;
const buttonAt = (x: number, i: number): Rect => ({ x: x + i * (BUTTON + BUTTON_GAP), y: BUTTON_Y, w: BUTTON, h: BUTTON });
/** The button of rune i. */
export const runeSlot = (i: number): Rect => buttonAt(spellCardPlace().x - CARD_GAP + BUTTON_GAP - RUNES.length * (BUTTON + BUTTON_GAP), i);
/** The button of shape i, in the order of SHAPE_IDS. */
export const shapeSlot = (i: number): Rect => buttonAt(spellCardPlace().x + CARD + CARD_GAP, i);
/** What a click has to land on to press a button: the button with a little room round it, and the key under it. */
const reach = (b: Rect): Rect => ({ x: b.x - BUTTON_GAP / 2, y: b.y - 2, w: b.w + BUTTON_GAP, h: b.h + 14 });
/** The shapes that have a button in the row (the ones he has learned), or null while there is no row: without the staff in hand. */
export const rowShapes = (world: World): readonly ShapeId[] | null => (holdingStaff(world) ? world.spells.shapes : null);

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
/** Which rune's button a point of the screen is on (0 to 3), or null. */
export const runeSlotAt = (p: Point): number | null => slotAt(p, RUNES.length, i => reach(runeSlot(i)));
/** Which shape's button a point of the screen is on (0 to 3), or null. */
export const shapeSlotAt = (p: Point): number | null => slotAt(p, SHAPE_IDS.length, i => reach(shapeSlot(i)));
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
  /** The shapes with a button in the spell row, or null while the row is not shown (`rowShapes`). */
  row: readonly ShapeId[] | null;
}

/**
 * The one thing a tap or click at this point presses, or null for bare ground. The order things claim it in:
 * a touch button first, while the touch buttons are on screen (one that is not shown takes no touch); then a
 * button of the spell row, a rune's or a learned shape's, which takes clicks only without touch buttons (with them
 * the rune buttons and the flick fan do that job);
 * then a hotbar slot; then a quick slot.
 */
export function tapTarget(p: Point, screen: TapScreen): TapTarget | null {
  const b = screen.touch ? touchButtonAt(p) : null;
  if (b && (b.id !== 'clear' || screen.clear)) return { on: 'button', id: b.id };
  const row = screen.touch ? null : screen.row, rune = row && runeSlotAt(p);
  if (rune !== null) return { on: 'rune', slot: rune };
  const shape = row && shapeSlotAt(p), id = SHAPE_IDS[shape ?? -1];
  if (shape !== null && id && row?.includes(id)) return { on: 'shape', slot: shape };
  const bar = hotbarSlotAt(p);
  if (bar !== null) return { on: 'hotbar', slot: bar };
  const quick = quickSlotAt(p);
  return quick === null ? null : { on: 'quick', slot: quick };
}
