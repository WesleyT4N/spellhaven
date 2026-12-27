// How requests show in the world: the look a request has given a prop, the things a request puts on the map, and
// the marks over a villager with something to say and over the board with a note to take. Reads the World and
// draws; it holds no state. (The quest tracker on the HUD is questView.ts.)
import { sprite, type Ctx } from '../engine/gfx';
import type { Actor } from '../game/actors';
import type { Prop } from '../game/area';
import { requestRow } from '../game/data/requests';
import { VILLAGERS } from '../game/data/villagers';
import { boardRequests, villagerMark } from '../game/requests';
import { propStage } from '../game/stages';
import { villagerActor } from '../game/villagers';
import type { World } from '../game/world';
import { builtArea } from '../game/here';
import { icon, kitColor } from './ui';
import { missing } from '../must';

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

/**
 * A mark over something, in map pixels: `draw` paints it where it hangs, and `y` is the foot of what it marks. On the
 * stage a mark stands up as a card from just in front of that foot, so it hangs at its height over a villager or a
 * model (the board) and hides the stage's ink behind it, rather than lying on the front sheet, which is flat and
 * near the ground and so would sink into a tall model and be crossed by its outline. `half` is how far it reaches to
 * each side of `x`, if that is more than MARK_HALF: the card ends there, and whatever is drawn past it is cut off.
 */
export interface Mark { x: number; y: number; draw: (c: Ctx) => void; half?: number }
/** How far a mark may reach to each side when it does not say. */
export const MARK_HALF = 32;
/** How far in front of the foot of what it marks a mark stands: clear of the board's roof, which reaches a little forward. */
export const MARK_FRONT = 4;

/** How far the marks have bobbed up or down now, in pixels: all of them together. */
export const markBob = (world: World): number => Math.round(Math.sin(world.step / 14) * 1.5);
/** The request note over something that stands at (x, y), its top `up` pixels above that. */
export const noteMark = (x: number, y: number, up: number, bob: number): Mark => ({ x, y, draw: c => icon(c, 'marker_request', Math.round(x) - NOTE_HALF, Math.round(y) - up + bob) });

/** The marks over heads: a note over a villager who will ask or take something, a heart over one with thanks to give, a note over the board. */
export function requestMarks(world: World): Mark[] {
  const here = world.mage.area, bob = markBob(world), out: Mark[] = [];
  for (const row of VILLAGERS) {
    if (row.area !== here) continue;
    const mark = villagerMark(world, row.id), a = mark && villagerActor(world, row);
    if (!a) continue;
    const x = Math.round(a.x), y = Math.round(a.y);
    if (mark === 'thanks') out.push({ x, y, draw: c => icon(c, 'icon_heart', x - 4, y - 58 + bob) });
    else out.push(noteMark(x, y, 48 + NOTE_TALL, bob));
  }
  if (boardRequests(world).some(r => !(world.requests.byId[r.id] ?? missing(`request ${r.id}`)).taken)) {
    for (const p of builtArea(world, here).props) {
      if (p.use === 'board') out.push(noteMark(p.x, p.y, p.foot.y + NOTE_TALL, bob));
    }
  }
  return out;
}

/** A request's title, for a toast or a note. */
export const requestTitle = (id: string): string => requestRow(id)?.title ?? id;
