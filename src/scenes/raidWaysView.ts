// The ways the raid will take, as red arrows on the ground: along each road from its gate to the inn, pointing and
// sliding the way the monsters will walk, so the player can see where a trap, a ward or a barrier does the most. They are bold while he has a defense in hand, faint for the rest of a defense day
// until the first wave walks in, and gone otherwise. The ways are the rules' own (raidWays in game/defense/field.ts),
// with the barriers he has set down, so moving one bends them at once.
// Drawn on the stage's `shining` sheet, so they lie on the ground and still show after dark. Looks only: nothing here is saved.
import type { Ctx } from '../engine/gfx';
import { must } from '../must';
import { heldItem } from '../game/bag';
import { isDefenseDay } from '../game/calendar';
import { wardRow } from '../game/data/wards';
import { wavesOf } from '../game/data/waves';
import { DEFENSES_UNLOCK, nightAhead, raidWays, wardsHere, WAY_STEP, type RaidWay } from '../game/defense';
import { TOWN } from '../game/defense/state';
import { unlocked } from '../game/progress';
import type { World } from '../game/world';
import { repainted } from './hdSheets';
import { kitColor } from './ui';

/** The gates the raid comes by: on the night, the wave now on (the first, before it); by day, the whole of the next raid. In the HUD's order. */
export function raidGates(world: World): string[] {
  const n = world.defense.night, today = world.time.day;
  if (n) return gatesIn(wavesOf(n.day).filter(r => r.wave === Math.max(1, n.wave)));
  let day = nightAhead(world) ? today : today + 1;
  while (!isDefenseDay(day)) day++;
  return gatesIn(wavesOf(day));
}
const gatesIn = (rows: ReadonlyArray<{ gate: string }>): string[] => ['west', 'north', 'south', 'east'].filter(g => rows.some(r => r.gate === g));

/** How strongly the ways show now, 0 to 1: in the town, once he can make defenses and while raids still come. */
export function waysShown(world: World): number {
  const n = world.defense.night;
  if (world.mage.area !== TOWN || !wardsHere(world) || !unlocked(world, DEFENSES_UNLOCK) || (n && n.phase !== 'fight')) return 0;
  if (wardRow(heldItem(world) ?? '')) return BOLD;
  return nightAhead(world) && !n?.wave ? FAINT : 0;
}
const BOLD = 1, FAINT = 0.55;

/** The arrows: how far apart along the way, how far from a way's two ends they fade, and how near each other two roads' arrows may lie before one is left out. */
const GAP = 24, FADE = 28, CLOSE = 14;
/** How they slide: how many pixels at a time (from one of the way's points to the next), and how many steps lie between (each move sends the arrows to the graphics card again, so not every frame). */
const STRIDE = WAY_STEP, EVERY = 12;
/** How many ways an arrow can point, and its picture's size. */
const TURNS = 32, SIZE = 19;
const pictures: HTMLCanvasElement[] = [];

/** An arrow turned one of TURNS ways: a chevron worked out pixel by pixel, so it is as crisp as the rest of the art, with a rim of ink. */
function arrow(turn: number): HTMLCanvasElement {
  const known = pictures[turn];
  if (known) return known;
  const cv = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), g = must(cv.getContext('2d'), 'a 2D canvas');
  const a = turn / TURNS * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), mid = (SIZE - 1) / 2;
  const inside = (x: number, y: number): boolean => {
    const along = (x - mid) * c + (y - mid) * s, across = Math.abs((y - mid) * c - (x - mid) * s), back = along + across * 0.9;
    return across <= 6.3 && back >= -0.6 && back <= 4.8;
  };
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) {
    const on = inside(x, y);
    if (!on && !inside(x - 1, y) && !inside(x + 1, y) && !inside(x, y - 1) && !inside(x, y + 1)) continue;
    g.fillStyle = on ? kitColor('hp', '#c8352f') : kitColor('ink', '#1a1420');
    g.fillRect(x, y, 1, 1);
  }
  repainted(cv);
  pictures[turn] = cv;
  return cv;
}

/** One arrow: its picture and where it goes, and how much of it the way's ends leave. */
interface Arrow { pic: HTMLCanvasElement; x: number; y: number; ends: number }
/** The arrows last laid out, a set for each place in their slide, and the ways they were laid along: raidWays hands back the same ways until one changes. */
let laid: { along: Array<RaidWay['points']>; sets: Arrow[][] } = { along: [], sets: [] };

function arrowsAlong(ways: readonly RaidWay[], slid: number): Arrow[] {
  if (laid.along.length !== ways.length || !ways.every((w, i) => laid.along[i] === w.points)) laid = { along: ways.map(w => w.points), sets: [] };
  const known = laid.sets[slid];
  if (known) return known;
  const arrows: Arrow[] = [], put: Array<{ x: number; y: number }> = [];
  for (const { points } of ways) {
    const long = (points.length - 1) * WAY_STEP;
    // counted from the inn, so where two ways join their arrows fall on the same spots
    for (let left = GAP - slid; left < long; left += GAP) {
      const i = points.length - 1 - left / WAY_STEP, at = points[i];
      if (!at || put.some(p => Math.hypot(p.x - at.x, p.y - at.y) < CLOSE)) continue;
      put.push(at);
      const back = points[i - 3] ?? at, on = points[i + 3] ?? at;
      arrows.push({
        pic: arrow(Math.round(Math.atan2(on.y - back.y, on.x - back.x) / (Math.PI * 2) * TURNS + TURNS) % TURNS),
        x: Math.round(at.x - SIZE / 2), y: Math.round(at.y - SIZE / 2), ends: Math.min(1, left / FADE, (long - left) / FADE),
      });
    }
  }
  laid.sets[slid] = arrows;
  return arrows;
}

/** Draw the ways that show now on the ground, over the part of the map the screen covers. */
export function drawRaidWays(g: Ctx, world: World, r: { x: number; y: number; w: number; h: number }): void {
  const shown = waysShown(world);
  if (!shown) return;
  for (const a of arrowsAlong(raidWays(world, raidGates(world)), Math.floor(world.step / EVERY) * STRIDE % GAP)) {
    if (a.x < r.x - SIZE || a.y < r.y - SIZE || a.x > r.x + r.w || a.y > r.y + r.h) continue;
    g.globalAlpha = shown * a.ends;
    g.drawImage(a.pic, a.x, a.y);
  }
  g.globalAlpha = 1;
}
