// What the HUD covers, for the things that are drawn near the edges of the screen and have to keep clear of it
// (the story's arrow). The places are asked of the parts themselves, so this never disagrees with what is drawn.
import { view } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { BAR_SLOTS } from '../game/bag';
import { SHAPE_IDS } from '../game/data/spells';
import type { World } from '../game/world';
import { clockBox } from './day';
import { nightPanels } from './defenseView';
import { hotbarSlot, leftBottom, runeSlot, shapeSlot, spellCardPlace, STICK } from './layout';
import { touchButtons } from './touch';
import type { Rect } from './ui';

/** The box round two boxes. */
const span = (a: Rect, b: Rect): Rect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
const meet = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Whether any of the HUD is in this box of the screen. `quest` is the quest panel's place, or null without one, and `more` whatever else is up. */
export function hudCovers(world: World, quest: Rect | null, r: Rect, more: ReadonlyArray<Rect | null> = []): boolean {
  const clock = clockBox(), touch = touchActive(), night = nightPanels(world), card = spellCardPlace();
  const boxes: Rect[] = [
    // health, gold, the quick slots and the brew under them
    { x: 8, y: 8, w: 126, h: leftBottom(world) - 8 },
    clock,
    span(hotbarSlot(0), hotbarSlot(BAR_SLOTS - 1)),
    ...[quest, ...more].filter(b => b !== null),
    ...(night ? [{ ...night, x: night.x - 67, w: night.w + 67 }] : []),
    // the spell being made, with its name over it
    { x: card.x - 40, y: card.y - 18, w: card.w + 80, h: card.h + 18 },
    // the stick, or the row of spell buttons and the menu buttons in the corner
    ...(touch ? [STICK] : [{ ...span(runeSlot(0), shapeSlot(SHAPE_IDS.length - 1)), h: 32 }, { x: view.w - 66, y: 268, w: 66, h: 116 }]),
    ...(touch ? touchButtons().map(b => ({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 })) : []),
  ];
  return boxes.some(b => meet(b, r));
}
