// The ways the raid will take, as claw prints on the ground: along each road from its gate to the inn, toes the way the
// monsters will walk, with a brighter stretch running along them toward the inn, so the player can see where a trap, a
// ward or a barrier does the most. They are bold while he has a defense in hand, faint for the rest of a defense day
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

/** The prints: how far apart along the way, how far to its left and right by turns, how far from a way's two ends they fade, and how near each other two roads' prints may lie before one is left out. */
const GAP = 24, SIDE = 7, FADE = 28, CLOSE = 14;
/** The brighter stretch: from one to the next along the way in pixels, how many pixels it runs at a time and how many steps lie between (each run sends the prints to the graphics card again, so not every frame), and how strong a print is outside it. */
const RUN = 192, STRIDE = 16, EVERY = 12, DIM = 0.6;
/** How many ways a print can point, and its picture's size. */
const TURNS = 32, SIZE = 19;
const pictures: HTMLCanvasElement[] = [];

/** A print turned one of TURNS ways: a pad and three toes, worked out pixel by pixel so it is as crisp as the rest of the art, with a rim of ink. */
function claw(turn: number): HTMLCanvasElement {
  const known = pictures[turn];
  if (known) return known;
  const cv = Object.assign(document.createElement('canvas'), { width: SIZE, height: SIZE }), g = must(cv.getContext('2d'), 'a 2D canvas');
  const a = turn / TURNS * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), mid = (SIZE - 1) / 2;
  const inside = (x: number, y: number): boolean => {
    const along = (x - mid) * c + (y - mid) * s, across = Math.abs((y - mid) * c - (x - mid) * s);
    const oval = (at: number, out: number, long: number, wide: number): boolean => ((along - at) / long) ** 2 + ((across - out) / wide) ** 2 <= 1;
    return oval(-2.5, 0, 3.3, 3.6) || oval(4, 0, 2.8, 1.5) || oval(2.8, 4, 2.6, 1.4);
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

/** One print: its picture and where it goes, how far along the way it lies from the inn, and how much of it the way's ends leave. */
interface Claw { pic: HTMLCanvasElement; x: number; y: number; left: number; ends: number }
/** The prints last laid out, and the ways they were laid along: raidWays hands back the same ways until one changes. */
let laid: { along: Array<RaidWay['points']>; claws: Claw[] } = { along: [], claws: [] };

function clawsAlong(ways: readonly RaidWay[]): Claw[] {
  if (laid.along.length === ways.length && ways.every((w, i) => laid.along[i] === w.points)) return laid.claws;
  const claws: Claw[] = [], put: Array<{ x: number; y: number }> = [];
  for (const { points } of ways) {
    const long = (points.length - 1) * WAY_STEP;
    // counted from the inn, so where two ways join their prints fall on the same spots
    for (let n = 1; n * GAP < long; n++) {
      const left = n * GAP, i = points.length - 1 - left / WAY_STEP, at = points[i], back = points[Math.max(0, i - 3)], on = points[i + 3];
      if (!at || !back || !on || put.some(p => Math.hypot(p.x - at.x, p.y - at.y) < CLOSE)) continue;
      put.push(at);
      const way = Math.atan2(on.y - back.y, on.x - back.x), side = n % 2 ? SIDE : -SIDE;
      claws.push({
        pic: claw(Math.round(way / (Math.PI * 2) * TURNS + TURNS) % TURNS), left, ends: Math.min(1, left / FADE, (long - left) / FADE),
        x: Math.round(at.x - Math.sin(way) * side - SIZE / 2), y: Math.round(at.y + Math.cos(way) * side - SIZE / 2),
      });
    }
  }
  laid = { along: ways.map(w => w.points), claws };
  return claws;
}

/** Draw the ways that show now on the ground, over the part of the map the screen covers. */
export function drawRaidWays(g: Ctx, world: World, r: { x: number; y: number; w: number; h: number }): void {
  const shown = waysShown(world);
  if (!shown) return;
  const run = Math.floor(world.step / EVERY) * STRIDE;
  for (const c of clawsAlong(raidWays(world, raidGates(world)))) {
    if (c.x < r.x - SIZE || c.y < r.y - SIZE || c.x > r.x + r.w || c.y > r.y + r.h) continue;
    g.globalAlpha = shown * c.ends * (DIM + (1 - DIM) * (0.5 + 0.5 * Math.cos((c.left + run) / RUN * Math.PI * 2)));
    g.drawImage(c.pic, c.x, c.y);
  }
  g.globalAlpha = 1;
}
