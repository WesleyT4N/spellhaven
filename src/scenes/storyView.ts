// How the story shows on screen: a gold marker bobbing over what the current beat points at, and an arrow at the
// edge of the screen when that is out of sight (or in another area, where it points at the way there). The beat's
// goal is a quest in the quest tracker (questView.ts) and the quest log, where its how-to line is shown too.
// Reads the World (game/story.ts) and draws; it holds no state.
import { cell, sprite, H, view, type Ctx } from '../engine/gfx';
import { touchActive } from '../engine/input';
import { villagerMark } from '../game/requests';
import { beatRow } from '../game/data/story';
import { holdsClock } from '../features/content';
import { areaHere } from '../game/here';
import { heightAt } from '../game/height';
import { objective, wayTo, type Objective } from '../game/story';
import type { World } from '../game/world';
import { hudPart } from './hudParts';
import type { Rect } from './ui';
import { hintFor, isActionId } from './settings';
import { NOTE_TALL, type Mark } from './requestView';

const MARKER = 'ui/story/marker.png', ARROW = 'ui/story/arrow.png';
/** The arrow sheet: eight 17px frames, east first and then clockwise. */
const ARROW_CELL = 17;
/** How far the edge arrow stays from the sides of the screen, and from its top and bottom. */
const EDGE = { side: 22, top: 62, bottom: 100 };

/** A beat's lines as the player reads them: `[action]` becomes the key that does it. */
export function objectiveText(o: Objective, touch = touchActive()): { goal: string; hint?: string } {
  const keys = (s: string): string => s.replace(/\[(\w+)\]/g, (all: string, id: string) => (isActionId(id) ? hintFor(id) : all));
  // on a touch screen the script's touch line stands in for a hint that names a key
  const hint = touch ? beatRow(o.beat)?.touch ?? (o.hint?.includes('[') ? undefined : o.hint) : o.hint;
  return { goal: keys(o.goal), hint: hint === undefined ? undefined : keys(hint) };
}

/** The markers over what the beat points at, in map pixels, each standing up from the foot of what it marks (see `Mark`). */
export function storyMarks(world: World): Mark[] {
  const o = objective(world);
  if (!o) return [];
  const bob = Math.round(Math.sin(world.step / 11) * 2), out: Mark[] = [];
  for (const spot of o.spots) {
    const at = wayTo(world, spot);
    if (!at) continue;
    // a villager with a request mark over their head already: the story's marker sits above it
    const lift = spot.villager && villagerMark(world, spot.villager) ? NOTE_TALL : 0;
    const x = Math.round(at.x), y = Math.round(at.y);
    out.push({ x, y, draw: c => sprite(c, MARKER, x - 6, y - at.up - 13 - lift + bob) });
  }
  return out;
}

/**
 * The arrow at the edge of the screen toward the nearest marked thing that is out of sight. `cam` is the screen's
 * top-left corner in map pixels, and `covered` says whether the HUD is in a box of the screen: the arrow comes in
 * from the edge toward the mage until it is clear of it.
 */
export function drawStoryEdge(c: Ctx, world: World, cam: { x: number; y: number }, covered: (r: Rect) => boolean): void {
  const o = objective(world);
  // (while a feature holds the day's clock, as the duel does, there is nowhere else to go)
  if (!o || holdsClock(world)) return;
  const m = world.mage, area = areaHere(world);
  let best: { x: number; y: number } | null = null, bestD = Infinity;
  for (const spot of o.spots) {
    const at = wayTo(world, spot);
    if (!at) continue;
    const sx = at.x - cam.x, sy = at.y - at.up - heightAt(area, at.x, at.y) - cam.y;
    // something marked is on screen: no arrow at all
    if (sx >= 0 && sx <= view.w && sy > 24 && sy < H - 40) return;
    const d = Math.hypot(at.x - m.x, at.y - m.y);
    if (d < bestD) { bestD = d; best = { x: sx, y: sy }; }
  }
  if (!best) return;
  const mx = m.x - cam.x, my = m.y - heightAt(area, m.x, m.y) - cam.y - 20;
  const frame = (Math.round(Math.atan2(best.y - my, best.x - mx) / (Math.PI / 4)) + 8) % 8;
  let x = Math.max(EDGE.side, Math.min(view.w - EDGE.side, best.x)), y = Math.max(EDGE.top, Math.min(H - EDGE.bottom, best.y));
  for (let left = Math.hypot(mx - x, my - y); left > 60 && covered({ x: x - 12, y: y - 12, w: 24, h: 24 }); left -= 4) { x += (mx - x) * 4 / left; y += (my - y) * 4 / left; }
  hudPart('story arrow');
  const pulse = Math.round(Math.sin(world.step / 9) * 2), a = frame * Math.PI / 4;
  cell(c, ARROW, frame * ARROW_CELL, 0, ARROW_CELL, ARROW_CELL, Math.round(x + Math.cos(a) * pulse) - 8, Math.round(y + Math.sin(a) * pulse) - 8);
}
