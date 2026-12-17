// How requests show in the world and on the HUD: the look a request has given a prop, the things a request puts
// on the map, the marks over a villager with something to say and over the board with a note to take, and the
// short list of taken requests in the corner. Reads the World and draws; it holds no state.
import { sprite, view, type Ctx } from '../engine/gfx';
import { clockBottom } from './day';
import type { Actor } from '../game/actors';
import type { Prop } from '../game/area';
import { areaOf } from '../game/areas';
import { requestRow } from '../game/data/requests';
import { VILLAGERS } from '../game/data/villagers';
import { boardRequests, propStage, requestProgress, takenRequests, villagerMark } from '../game/requests';
import { villagerActor } from '../game/villagers';
import type { World } from '../game/world';
import { icon, kitColor, label } from './ui';
import { must } from '../must';

/** The sprite a prop shows now: its own, or the one for the stage a request has put it in. '' draws nothing. */
export function stagedSprite(world: World, area: string, p: Prop): string {
  const stage = propStage(world, area, p.id);
  return stage > 0 ? p.stages?.[stage - 1] ?? p.sprite : p.sprite;
}

/** What each thing a request puts on the map looks like, by its row: a sprite and the point of it that meets the ground. */
const OBSTACLES: Record<string, { sprite: string; foot: { x: number; y: number }; h: number }> = {
  'fallen-tree': { sprite: 'props/fallen-tree.png', foot: { x: 40, y: 34 }, h: 26 },
};

/** An obstacle's sprite alone: what throws its shadow. */
export function drawObstacleBody(c: Ctx, a: Actor): void {
  const art = OBSTACLES[a.row];
  if (art) sprite(c, art.sprite, a.x - art.foot.x, a.y - art.foot.y);
}

/** Something a request put on the map, with a small health bar over it once it is hurt. */
export function drawObstacle(c: Ctx, a: Actor): void {
  const art = OBSTACLES[a.row];
  if (!art) return;
  drawObstacleBody(c, a);
  if (a.hp >= a.maxHp) return;
  const x = Math.round(a.x) - 12, y = Math.round(a.y) - art.h - 6;
  c.fillStyle = kitColor('ink');
  c.fillRect(x - 1, y - 1, 26, 5);
  c.fillStyle = kitColor('hp', '#c00');
  c.fillRect(x, y, Math.ceil(24 * a.hp / a.maxHp), 3);
}

/** The request note's size (assets/ui/kit/marker_request.png): it is drawn centred, standing on the point it marks. */
export const NOTE_TALL = 26;
const NOTE_HALF = 9;

/** The marks over heads, in map pixels: a note over a villager who will ask or take something, a heart over one with thanks to give, a note over the board. */
export function drawRequestMarks(c: Ctx, world: World): void {
  const here = world.mage.area, bob = Math.round(Math.sin(world.step / 14) * 1.5);
  for (const row of VILLAGERS) {
    if (row.area !== here) continue;
    const mark = villagerMark(world, row.id), a = mark && villagerActor(world, row);
    if (!a) continue;
    if (mark === 'thanks') icon(c, 'icon_heart', Math.round(a.x) - 4, Math.round(a.y) - 58 + bob);
    else icon(c, 'marker_request', Math.round(a.x) - NOTE_HALF, Math.round(a.y) - 48 - NOTE_TALL + bob);
  }
  if (boardRequests(world).some(r => !must(world.requests.byId[r.id], `request ${r.id}`).taken)) {
    for (const p of areaOf(here).props) if (p.use === 'board') icon(c, 'marker_request', p.x - NOTE_HALF, p.y - p.foot.y - NOTE_TALL + bob);
  }
}

/** The most requests the corner list shows. */
const TRACKED = 3;
/** The list starts under the clock panel (which itself sits under the touch menu buttons when they are on screen). */
const trackY = (): number => clockBottom();

/** The taken requests, top right: a pin each (the text is drawn by drawTrackerText). */
export function drawTracker(c: Ctx, world: World): void {
  takenRequests(world).slice(0, TRACKED).forEach((_, i) => icon(c, 'icon_pin', view.w - 16, trackY() + 13 + i * 15));
}

export function drawTrackerText(c: Ctx, world: World): void {
  const taken = takenRequests(world);
  taken.slice(0, TRACKED).forEach((row, i) => {
    const p = requestProgress(world, row.id);
    label(c, p.of > 1 ? `${row.title}  ${p.done}/${p.of}` : row.title, view.w - 21, trackY() + 20 + i * 15, { align: 'right', outline: true });
  });
  if (taken.length > TRACKED) label(c, `and ${taken.length - TRACKED} more (J)`, view.w - 21, trackY() + 20 + TRACKED * 15, { align: 'right', outline: true, size: 12 });
}

/** A request's title, for a toast or a note. */
export const requestTitle = (id: string): string => requestRow(id)?.title ?? id;
