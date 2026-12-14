// How the story shows on screen: the current beat's line at the top, a gold marker bobbing over what it points
// at, and an arrow at the edge of the screen when that is out of sight (or in another area, where it points at
// the way there). Reads the World (game/story.ts) and draws; it holds no state.
import { cell, sprite, H, view, type Ctx } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { villagerMark } from '../game/requests';
import { objective, wayTo, type Objective } from '../game/story';
import type { World } from '../game/world';
import { hintFor, type ActionId } from './settings';
import { label } from './ui';

const MARKER = 'ui/story/marker.png', ARROW = 'ui/story/arrow.png';
/** The arrow sheet: eight 17px frames, east first and then clockwise. */
const ARROW_CELL = 17;
/** How far the edge arrow stays from the sides of the screen, and from the HUD at its top and bottom. */
const EDGE = { side: 22, top: 62, bottom: 100 };

/** What a hint says on a touch screen, where there are buttons instead of keys. */
const TOUCH_HINTS: Record<string, string> = {
  arrive: 'The Use button talks',
  lantern: 'Tap the Ember rune, then Cast',
  gather: 'Stand by a plant and tap Use',
  craft: 'Open your pack and tap Craft',
  place: 'Hold it and tap Cast',
};

/** A beat's lines as the player reads them: `[action]` becomes the key that does it. */
export function objectiveText(o: Objective, touch = touchActive()): { goal: string; hint?: string } {
  const keys = (s: string): string => s.replace(/\[(\w+)\]/g, (_, id: string) => hintFor(id as ActionId));
  const hint = touch ? TOUCH_HINTS[o.beat] ?? (o.hint?.includes('[') ? undefined : o.hint) : o.hint;
  return { goal: keys(o.goal), hint: hint === undefined ? undefined : keys(hint) };
}

/** The markers over what the beat points at, in map pixels (call inside the world's camera). */
export function drawStoryMarks(c: Ctx, world: World): void {
  const o = objective(world);
  if (!o) return;
  const bob = Math.round(Math.sin(world.step / 11) * 2);
  for (const spot of o.spots) {
    const at = wayTo(world, spot);
    if (!at) continue;
    // a villager with a request mark over their head already: the story's marker sits above it
    const lift = spot.villager && villagerMark(world, spot.villager) ? 16 : 0;
    sprite(c, MARKER, Math.round(at.x) - 6, Math.round(at.y) - at.up - 13 - lift + bob);
  }
}

/** The arrow at the edge of the screen toward the nearest marked thing that is out of sight. `cam` is the screen's top-left corner in map pixels. */
export function drawStoryEdge(c: Ctx, world: World, cam: { x: number; y: number }): void {
  const o = objective(world);
  if (!o) return;
  const m = world.mage;
  let best: { x: number; y: number } | null = null, bestD = Infinity;
  for (const spot of o.spots) {
    const at = wayTo(world, spot);
    if (!at) continue;
    const sx = at.x - cam.x, sy = at.y - at.up - cam.y;
    // something marked is on screen: no arrow at all
    if (sx >= 0 && sx <= view.w && sy > 24 && sy < H - 40) return;
    const d = Math.hypot(at.x - m.x, at.y - m.y);
    if (d < bestD) { bestD = d; best = { x: sx, y: sy }; }
  }
  if (!best) return;
  const mx = m.x - cam.x, my = m.y - cam.y - 20;
  const frame = (Math.round(Math.atan2(best.y - my, best.x - mx) / (Math.PI / 4)) + 8) % 8;
  const x = Math.max(EDGE.side, Math.min(view.w - EDGE.side, best.x)), y = Math.max(EDGE.top, Math.min(H - EDGE.bottom, best.y));
  const pulse = Math.round(Math.sin(world.step / 9) * 2), a = frame * Math.PI / 4;
  cell(c, ARROW, frame * ARROW_CELL, 0, ARROW_CELL, ARROW_CELL, Math.round(x + Math.cos(a) * pulse) - 8, Math.round(y + Math.sin(a) * pulse) - 8);
}

/** The beat's line, top middle, with how to do it under it. */
export function drawObjectiveText(c: Ctx, world: World): void {
  const o = objective(world);
  if (!o) return;
  const t = objectiveText(o);
  label(c, t.goal, view.w / 2, 22, { align: 'center', outline: true, color: 'highlight', size: 18 });
  if (t.hint) label(c, t.hint, view.w / 2, 37, { align: 'center', outline: true, size: 14 });
}
