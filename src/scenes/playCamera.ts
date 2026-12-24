// Where the play scene's camera stands: over the mage out of doors, closer in a room and up its stairs with him, and
// on its way to a cutscene's shot (shots.ts) and back. Nothing here is kept from frame to frame: each answer is worked
// out from the World, and the HD stage (hdView.ts) is set up with it. Which shots a cutscene has is storyPages.ts's.
import { H, view } from '../engine/gfx';
import { PITCH } from '../engine/diorama';
import type { FeatureView } from '../features/kinds';
import { areaH, areaW } from '../game/area';
import type { OnStairs } from '../game/crossing';
import { heightAt } from '../game/height';
import { areaHere } from '../game/here';
import type { World } from '../game/world';
import type { Cut } from './overlays/cutscene';
import { talkBox } from './overlays/talk';
import { isIndoors } from './shadows';
import type { Shot, Spot } from './shots';

/** How much of the screen's height the rune row and the hotbar take at the bottom. */
const BOTTOM_BARS = 80;
/** How far past an area's edge a cutscene's shot may look, in map pixels. */
const PAST_EDGE = 70;
/** How much closer the HD stage's camera comes inside a room, at most: less on a narrow screen, so the walls stay in view. */
const ROOM_ZOOM = 1.5;
/** How far the camera rises with him as he climbs a room's stairs, as a share of how high he is. */
const CLIMB_CAM = 0.7;
/**
 * How far it has risen, as a share of that, by how much of the way up he has behind him: evenly but for a gentle start
 * and stop, so it never outruns him, which would look like him slipping back.
 */
const climbed = (way: number): number => {
  const soft = 0.15, ends = (w: number): number => w * w / (2 * soft * (1 - soft));
  return way < soft ? ends(way) : way > 1 - soft ? 1 - ends(1 - way) : (way - soft / 2) / (1 - soft);
};

/** A view of the map: its top-left corner in map pixels, and how many times closer than out of doors. */
export interface View extends Spot { zoom: number }
/** A cutscene's view, with how the stage's camera is tilted and swung for it. */
export interface Filmed extends View { lens: { pitch: number; turn: number; rest: number } }

/** Where the camera looks: at the mage, or some of the way to what a feature wants seen (the tower's top as a floor rises). */
function gazed(world: World, views: readonly FeatureView[]): Spot & { past?: number } {
  const m = world.mage;
  for (const v of views) { const g = v.gaze?.(); if (g) return { x: m.x + (g.x - m.x) * g.k, y: m.y + (g.y - m.y) * g.k, past: (g.past ?? 0) * g.k }; }
  return m;
}

/** The top-left corner of the screen in map pixels: centred on the mage, stopped at the map's edges. An area smaller than the screen (the tower's room) is centred, sideways on the screen and up and down in the space above the bars at the bottom, so they do not cover its door. On a hill it stands higher by as much as the ground there does. */
export function playCorner(world: World, views: readonly FeatureView[]): Spot {
  const area = areaHere(world), m = gazed(world, views);
  const clamp = (v: number, max: number, taken = 0): number => Math.round(max < 0 ? Math.min(0, (max + taken) / 2) : Math.max(0, Math.min(max, v)));
  // (a feature may have it look a little past the top edge, at something that tall)
  const past = Math.max(0, Math.min(m.past ?? 0, H / 2 - m.y));
  // (and so near a tall edge: the further up the map he comes, the more of it is seen, until he is as far up as the middle of the screen)
  const tall = area.skyline ?? 0, over = Math.round(Math.max(past, Math.min(tall, (H / 2 + tall * 2 - m.y) / 2)));
  return { x: clamp(m.x - view.w / 2, areaW(area) - view.w), y: clamp(m.y - H / 2, areaH(area) - H, BOTTOM_BARS) - over - Math.round(heightAt(area, m.x, m.y)) };
}

/** How much closer than outdoors the camera stands in the area he is in: more than 1 in a room. */
function roomZoom(world: World): number {
  return isIndoors(world.mage.area) ? Math.max(1, Math.min(ROOM_ZOOM, view.w / (areaW(areaHere(world)) + 40))) : 1;
}

/**
 * The view of ordinary play. `flat` is where the camera stands outdoors (`playCorner`). A room is small: the camera
 * comes in so it fills the screen, and follows him up and down it, and up its stairs (`climb`) until his hat clears the
 * top of the screen.
 */
export function playView(world: World, flat: Spot, climb: OnStairs | null): View {
  const zoom = roomZoom(world), area = areaHere(world);
  if (zoom === 1) return { x: flat.x, y: flat.y, zoom };
  const w = view.w / zoom, h = H / zoom, up = climb ? Math.round(CLIMB_CAM * Math.max(0, climb.end) * climbed(climb.way)) : 0;
  return { x: Math.round((areaW(area) - w) / 2), y: Math.round(Math.max(-8, Math.min(areaH(area) - h + BOTTOM_BARS / zoom, world.mage.y - h * 0.5)) - up), zoom };
}

/** What the stage's camera does for a cutscene's shot: the view of play (`rest`) blended into it as far as the scene has left play. */
export function filmed(world: World, cut: Cut, rest: View): Filmed {
  const { shot, away: k } = cut, mix = (a: number, b: number): number => a + (b - a) * k;
  const zoom = rest.zoom * Math.pow(shot.zoom, k), w = view.w / zoom, h = H / zoom;
  // the talk box covers the foot of the screen, so what a shot looks at is held in the middle of what is left above it
  const x = mix(rest.x + view.w / rest.zoom / 2, shot.x), y = mix(rest.y + H / rest.zoom / 2, shot.y - heightAt(areaHere(world), shot.x, shot.y) + (H - talkBox().y) / 2 / zoom);
  return { x: x - w / 2, y: y - h / 2, zoom, lens: { pitch: mix(PITCH, shot.pitch), turn: shot.turn * k, rest: rest.zoom } };
}

/** The shots of a cutscene where the mage is, moved so that none looks far past the edge of the area. */
export function fitShots(world: World, shots: readonly Shot[]): Shot[] {
  const area = areaHere(world), rest = roomZoom(world);
  const fit = (v: number, size: number, seen: number, past: number): number => (seen - past * 2 >= size ? size / 2 : Math.max(seen / 2 - past, Math.min(size - seen / 2 + past, v)));
  return shots.map(s => ({ ...s, x: fit(s.x, areaW(area), view.w / rest / s.zoom, PAST_EDGE), y: fit(s.y, areaH(area), H / rest / s.zoom, PAST_EDGE) }));
}
