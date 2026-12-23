// What the HUD covers, for the things that are drawn near the edges of the screen and have to keep clear of it
// (the story's arrow). The places are asked of the parts themselves, so this never disagrees with what is drawn.
import { view } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { BAR_SLOTS } from '../game/bag';
import { SHAPE_IDS } from '../game/data/spells';
import type { World } from '../game/world';
import { clockBox } from './day';
import { nightPanels } from './defenseView';
import { hotbarSlot, leftBottom, runeSlot, shapeSlot, STICK } from './layout';
import { touchButtons } from './touch';
import type { Rect } from './ui';

/** The box round two boxes. */
const span = (a: Rect, b: Rect): Rect => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };
const meet = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Whether any of the HUD is in this box of the screen. `quest` is the quest panel's place, or null without one, and `more` whatever else is up. */
export function hudCovers(world: World, quest: Rect | null, r: Rect, more: ReadonlyArray<Rect | null> = []): boolean {
  const clock = clockBox(), touch = touchActive(), night = nightPanels(world);
  const boxes: Rect[] = [
    // health, gold, the quick slots and the brew under them
    { x: 8, y: 8, w: 126, h: leftBottom(world) - 8 },
    // the clock with the forecast beside it
    { x: clock.x - 86, y: clock.y, w: clock.w + 86, h: clock.h },
    span(hotbarSlot(0), hotbarSlot(BAR_SLOTS - 1)),
    ...[quest, ...more].filter(b => b !== null),
    ...(night ? [{ ...night, x: night.x - 67, w: night.w + 67 }] : []),
    // the stick, or the spell bar with the spell over it and the keys in the two bottom corners
    ...(touch ? [STICK] : [{ ...span(runeSlot(0), shapeSlot(SHAPE_IDS.length - 1)), y: runeSlot(0).y - 46, h: 80 }, { x: 0, y: 280, w: 60, h: 104 }, { x: view.w - 66, y: 268, w: 66, h: 116 }]),
    ...(touch ? touchButtons().map(b => ({ x: b.x - b.r, y: b.y - b.r, w: b.r * 2, h: b.r * 2 })) : []),
  ];
  return boxes.some(b => meet(b, r));
}
