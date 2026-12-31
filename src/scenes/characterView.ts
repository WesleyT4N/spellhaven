// Drawing the mage and the villagers: the mage has a clip per action (assets/characters/mage/mage.json), a villager
// stands or walks (assets/villagers/villagers.json), and anything without a sheet is its one frame. Everything is
// read from the World each frame, except how the mage moved this step, which worldLooks.ts works out.
import { assetData, assetImage } from '../engine/assets';
import { cell, sprite, type Ctx } from '../engine/gfx';
import type { Actor, Dir } from '../game/actors';
import type { Area } from '../game/area';
import { heldItem } from '../game/bag';
import { STEP_HZ } from '../game/clock';
import { itemRow, STAFF } from '../game/data/items';
import { MONSTERS } from '../game/data/monsters';
import { spellRow } from '../game/data/spells';
import { VILLAGERS } from '../game/data/villagers';
import { HIT_FEEL, isDown } from '../game/hitFeel';
import { heightAt } from '../game/height';
import { areaHere } from '../game/here';
import type { World } from '../game/world';
import type { Tip } from './particles';
import { kitColor, kitSprite } from './ui';

/** assets/characters/mage/mage.json */
interface MageSheet {
  cell: number;
  foot: { x: number; y: number };
  idle: { sheet: string; cell: number; columns: Dir[] };
  rows: Dir[];
  walk: Clip; dodge: Clip; knockout: Clip;
  /** With something other than the staff in hand: no staff, hands up, and the item drawn over his head. */
  carryIdle: { sheet: string; cell: number; columns: Dir[] }; carryWalk: Clip; carryAt: { y: number };
  /** Floating a piece of furniture in front of him (furniture.ts): no staff, both arms held out toward it. */
  levitateIdle: { sheet: string; cell: number; columns: Dir[] }; levitateWalk: Clip;
  /** Eating or drinking. */
  consume: Clip;
  /** One clip per casting action: the throw for a shot, the raised staff for a spray or a ring, and the shuffle. */
  cast: Clip; channel: Clip; wallCast: Clip; castWalk: Clip; castStrafe: Clip; guardStep: Clip;
  /** The staff's tip in a cell: how far across for each way he faces, and how far down while he holds it at his side. */
  staffTip: { across: Record<Dir, number>; held: number };
}
interface Clip {
  sheet: string; frames: number; fps: number;
  /** Play once and stay on the last frame. */
  hold?: boolean;
  /** Where the staff's tip is down each frame's cell, for a clip that lifts it; in the others it is at `staffTip.held`. */
  tip?: number[];
}

/** assets/villagers/villagers.json: the layout every villager's folder shares. */
interface VillagerSheet {
  cell: number;
  foot: { x: number; y: number };
  idle: { file: string; cell: number; columns: Dir[] };
  rows: Dir[];
  walk: { file: string; frames: number; fps: number };
  /** At the table, seen from the front only: the first frame holds what they have, the rest are a bite of it. `rest` is the steps between two bites. */
  eat: { file: string; cell: number; frames: number; fps: number; rest: number };
}

/** Monsters are one 48px frame each for now, with their feet at this point. */
const STANDEE_FOOT = { x: 24, y: 43 };
const SPRITES: Record<string, string> = Object.fromEntries(MONSTERS.map(r => [r.id, r.sprite]));
const VILLAGER_ART: Record<string, string> = Object.fromEntries(VILLAGERS.map(r => [r.id, r.sprite]));

const mageSheet = (): MageSheet | undefined => assetData<MageSheet>('characters/mage/mage.json');
const villagerSheet = (): VillagerSheet | undefined => assetData<VillagerSheet>('villagers/villagers.json');

/** How the mage moved this step, which picks between clips the World's state alone cannot tell apart. */
export interface MageMove {
  /** During a cast: the way he faces (cast-walk clip), any other way (the sidestep clip) or not at all. */
  shuffling: 'forward' | 'strafe' | null;
  /** He moved while locked onto a foe, and not toward it: the guard-step clip plays in place of the walk. */
  guarding: boolean;
}

/** The clip of what he is doing other than standing, and its frame now. */
function mageClip(s: MageSheet, m: World['mage'], move: MageMove, floats: boolean, carried: boolean): { clip: Clip; frame: number } {
  // each action has its own clip: walking, carrying, sidestepping round a locked target, the dodge step, walking or sidestepping through a cast, throwing a shot, raising the staff, driving it into the ground for a wall
  const clip = m.state === 'walk' ? (floats ? s.levitateWalk : carried ? s.carryWalk : move.guarding ? s.guardStep : s.walk) : m.state === 'dodge' ? s.dodge : m.state === 'use' ? s.consume
    : move.shuffling === 'forward' ? s.castWalk : move.shuffling === 'strafe' ? s.castStrafe
    : m.casting && spellRow(m.casting).shape.kind === 'bolt' ? s.cast : m.casting && spellRow(m.casting).shape.kind === 'wall' ? s.wallCast : s.channel;
  // walking and the casts loop; the dodge and the channel play once and hold their last frame
  const at = Math.floor(m.t * clip.fps / STEP_HZ);
  return { clip, frame: m.state === 'dodge' || m.state === 'use' || clip.hold ? Math.min(at, clip.frames - 1) : at % clip.frames };
}

/** How much nearer than the mage his staff's glow is, in map pixels: more than the stage brings a card forward on raised ground (`CARD_NEARER` in engine/shaders/common.ts), so the glow is never behind him. */
const TIP_NEARER = 9;

/**
 * The place for a particle that should show on his picture `x` to the right of his feet and `up` above them. Coming
 * nearer by as much as it goes up leaves it where it is on the screen. The stage lifts a particle by the ground under the
 * particle itself, but his picture by the ground at his feet, so on a slope the difference is made up here: without it
 * the glow slides off the staff.
 */
export function onMage(area: Area, m: { x: number; y: number }, x: number, up: number): Tip {
  return { x, y: TIP_NEARER, h: up + TIP_NEARER + heightAt(area, m.x, m.y) - heightAt(area, m.x + x, m.y + TIP_NEARER) };
}

/** Where the tip of his staff is from his feet while he casts, in map pixels, in the frame `drawMage` shows: what the glow of a charging spell sits on. */
export function staffTip(world: World, move: MageMove): Tip {
  const s = mageSheet(), m = world.mage;
  if (!s) return { x: 0, y: 0, h: 0 };
  const { clip, frame } = mageClip(s, m, move, false, false);
  return onMage(areaHere(world), m, s.staffTip.across[m.dir] - s.foot.x, s.foot.y - (clip.tip?.[frame] ?? s.staffTip.held));
}

/** The mage: the clip for what he is doing, in the row for the way he faces. */
export function drawMage(c: Ctx, world: World, move: MageMove): void {
  const s = mageSheet(), m = world.mage;
  if (!s) return;
  // his cells are drawn as they are: enlarged here, a graphics card would widen other pixels of his face in each frame (scripts/steady.py makes him larger instead)
  const x = Math.round(m.x) - s.foot.x, y = Math.round(m.y) - s.foot.y;
  if (isDown(world)) {
    // knocked out: he falls the way he was facing, once, and lies there until he wakes
    const clip = s.knockout, fallen = (world.monsters.feel.downFor ?? HIT_FEEL.down) - world.monsters.feel.down;
    cell(c, clip.sheet, Math.min(clip.frames - 1, Math.floor(fallen * clip.fps / STEP_HZ)) * s.cell, s.rows.indexOf(m.dir) * s.cell, s.cell, s.cell, x, y);
    return;
  }
  // with an item in hand instead of the staff he holds it up over his head, standing and walking
  // floating a piece of furniture he holds nothing: both arms are out toward it, standing and walking
  const floats = world.tower.held !== null && world.tower.held !== undefined;
  const held = heldItem(world), carried = !floats && held && held !== STAFF ? itemRow(held) : undefined;
  if (m.state === 'idle') {
    const idle = floats ? s.levitateIdle : carried ? s.carryIdle : s.idle, pad = (s.cell - idle.cell) / 2;
    cell(c, idle.sheet, idle.columns.indexOf(m.dir) * idle.cell, 0, idle.cell, idle.cell, x + pad, y + pad);
    if (carried) drawCarried(c, world, s, carried.icon, 0);
    return;
  }
  const { clip, frame } = mageClip(s, m, move, floats, carried !== undefined);
  const row = s.rows.indexOf(m.dir) * s.cell;
  if (m.state === 'dodge') {
    // a trail: two fading copies of him where he was a few steps ago
    for (const [back, alpha] of [[5, 0.2], [2.5, 0.4]] as const) {
      c.globalAlpha = alpha;
      cell(c, clip.sheet, frame * s.cell, row, s.cell, s.cell, x - m.vx * back, y - m.vy * back);
    }
    c.globalAlpha = 1;
  }
  cell(c, clip.sheet, frame * s.cell, row, s.cell, s.cell, x, y);
  // the item bobs a pixel with his steps
  if (carried && m.state === 'walk') drawCarried(c, world, s, carried.icon, frame % 3 === 1 ? -1 : 0);
}

/** The item in his hands, over his head: its icon at the size the hotbar shows it, resting on the tip of his hat. */
function drawCarried(c: Ctx, world: World, s: MageSheet, icon: string, bob: number): void {
  const img = assetImage(kitSprite(icon)), m = world.mage;
  if (img) c.drawImage(img, Math.round(m.x - img.width), Math.round(m.y - s.carryAt.y - img.height * 2) + bob, img.width * 2, img.height * 2);
}

/** A villager: the frame for their facing while they stand, their walk clip while they walk. */
function drawVillager(c: Ctx, a: Actor, s: VillagerSheet, clock: number): void {
  const folder = VILLAGER_ART[a.row], x = a.x - s.foot.x, y = a.y - s.foot.y;
  if (a.state === 'walk') {
    const frame = Math.floor(a.t * s.walk.fps / STEP_HZ) % s.walk.frames;
    cell(c, `${folder}/${s.walk.file}`, frame * s.cell, s.rows.indexOf(a.dir) * s.cell, s.cell, s.cell, x, y);
  } else if (a.state === 'eat') {
    // each at a time of their own, so the table never lifts its spoons together
    const bite = (s.eat.frames - 1) * STEP_HZ / s.eat.fps, round = bite + s.eat.rest, own = VILLAGERS.findIndex(v => v.id === a.row) * round / VILLAGERS.length;
    const t = (a.t + clock + own) % round, frame = t < bite ? 1 + Math.floor(t * s.eat.fps / STEP_HZ) : 0, pad = (s.cell - s.eat.cell) / 2;
    cell(c, `${folder}/${s.eat.file}`, frame * s.eat.cell, 0, s.eat.cell, s.eat.cell, x + pad, y + pad);
  } else {
    const pad = (s.cell - s.idle.cell) / 2;
    cell(c, `${folder}/${s.idle.file}`, s.idle.columns.indexOf(a.dir) * s.idle.cell, 0, s.idle.cell, s.idle.cell, x + pad, y + pad);
  }
}

/** A villager's (or a sheetless monster's) sprite alone: what throws its shadow. `clock` is the steps a cutscene has run for while the World stood still: they go on eating. */
export function drawBody(c: Ctx, a: Actor, clock = 0): void {
  const s = a.kind === 'villager' ? villagerSheet() : undefined;
  if (s) drawVillager(c, a, s, clock);
  else sprite(c, SPRITES[a.row] ?? '', a.x - STANDEE_FOOT.x, a.y - STANDEE_FOOT.y);
}

/** A villager or monster, with a small health bar over it once it is hurt. Monsters are one frame each. */
export function drawStandee(c: Ctx, a: Actor, clock = 0): void {
  drawBody(c, a, clock);
  if (a.hp >= a.maxHp) return;
  const x = Math.round(a.x) - 12, y = Math.round(a.y) - STANDEE_FOOT.y - 4;
  c.fillStyle = kitColor('ink');
  c.fillRect(x - 1, y - 1, 26, 5);
  c.fillStyle = kitColor('hp', '#c00');
  c.fillRect(x, y, Math.ceil(24 * a.hp / a.maxHp), 3);
}
