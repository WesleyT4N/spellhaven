// Drawing monsters: each has a strip of frames per action (idle, walk, wind-up, attack, hurt, death) described by
// assets/monsters/<id>/<id>.json, and the clip shown follows its state. On top of that come the warning ring on
// the ground where its hit will land, the wind-up's red glow, the stars over an open Shell Crab, the Capling's glob in the air, and the death
// clip the scene plays where a monster fell. Everything is read from the World each frame except those deaths.
import { assetData, assetImage } from '../engine/assets';
import { cell, sprite, type Ctx } from '../engine/gfx';
import type { Actor } from '../game/actors';
import { STEP_HZ } from '../game/clock';
import { monsterRow } from '../game/data/monsters';
import type { GameEvent } from '../game/events';
import { anchorOf, EFFECTS, type EffectName } from '../game/fx';
import type { ParticleFx } from './particleFx';
import { MONSTER, spitAt } from '../game/monsters';
import { lockTarget } from '../game/mage';
import type { World } from '../game/world';
import { stateHere } from '../game/here';
import { stateOf } from '../game/states';
import type { HitFeelView } from './hitFeelView';
import { kitColor } from './ui';

/** Where a monster's feet are in its single 48px frame (only drawn if its sheet is missing). */
const FOOT = { x: 24, y: 43 };
/** How red a monster is at the start and at the end of its wind-up (0 to 1). */
const WARN_GLOW = { from: 0.15, to: 0.65 };
/** How far above a shelled monster's feet its stars circle. */
const STARS_UP = 40;
/** How high a glob flies at the top of its arc, and how high it leaves the Capling, in pixels. */
const SPIT_ARC = 30, SPIT_FROM = 14;

/** One frame of an effect sheet with its anchor at (x, y), picked by a step count. */
function frame(c: Ctx, name: EffectName, t: number, x: number, y: number): void {
  const d = EFFECTS[name], img = assetImage(d.file), [ax, ay] = anchorOf(d);
  if (!img) return;
  const f = Math.floor(t * d.fps / STEP_HZ) % d.frames;
  c.drawImage(img, (f % d.columns) * d.frameWidth, Math.floor(f / d.columns) * d.frameHeight, d.frameWidth, d.frameHeight,
    Math.round(x) - ax, Math.round(y) - ay, d.frameWidth, d.frameHeight);
}

/** Under the characters: a warning ring wherever a slam or a glob is about to land. */
export function drawWarnings(c: Ctx, world: World): void {
  for (const a of stateHere(world).actors) {
    if (a.kind !== 'monster' || a.state !== 'windup') continue;
    const row = monsterRow(a.row), aim = world.monsters.brains[a.id]?.aim;
    if (aim && row.behavior === 'brute') frame(c, 'warn-ring-large', a.t, aim.x, aim.y);
    else if (aim && row.behavior === 'spitter') frame(c, 'warn-ring-small', a.t, aim.x, aim.y);
  }
  for (const p of world.monsters.spits) {
    frame(c, 'warn-ring-small', p.t + monsterRow(p.row).windup, p.tx, p.ty);
    const at = spitAt(p);
    frame(c, 'spore-shadow', 0, at.x, at.y);
  }
}

/** Under the characters: the turning ring under the actor the mage is locked onto. */
export function drawLock(c: Ctx, world: World): void {
  const o = lockTarget(world);
  if (o) frame(c, 'lock-on', world.step, o.x, o.y);
}

/** Globs in the air, on an arc from the Capling to the marked spot: toon particles, held while each one flies. */
export function spitFx(parts: ParticleFx, world: World): void {
  for (const p of world.monsters.spits) {
    const at = spitAt(p);
    parts.hold(`spit:${p.source}:${p.x0}:${p.y0}:${p.tx}:${p.ty}`, 'spore', at.x, at.y, SPIT_FROM * (1 - at.k) + SPIT_ARC * 4 * at.k * (1 - at.k));
  }
}

/** assets/monsters/<id>/<id>.json: one strip of 56px frames per action. */
/** `from`: a clip that loops only its frames from there on (the ones before are its way in). */
interface Clip { sheet: string; frames: number; fps: number; from?: number }
interface MonsterSheet { cell: number; foot: { x: number; y: number }; idle: Clip; walk: Clip; windup: Clip; attack: Clip; hurt: Clip; death: Clip; tuck?: Clip; scuttle?: Clip; dazed?: Clip; doused?: Clip }
const sheetOf = (row: string): MonsterSheet | undefined => assetData<MonsterSheet>(`monsters/${row}/${row}.json`);
/** The frame of a clip `t` steps in: looping, or played once and held on its last frame. */
const looped = (clip: Clip, t: number): number => Math.floor(t * clip.fps / STEP_HZ) % clip.frames;
const once = (clip: Clip, t: number): number => Math.min(clip.frames - 1, Math.floor(t * clip.fps / STEP_HZ));
const lengthOf = (clip: Clip): number => Math.ceil(clip.frames * STEP_HZ / clip.fps);

/**
 * Which clip and frame a monster shows. Every action has its own clip: walking, winding up, attacking, being
 * staggered. Standing uses the idle clip, and so do noticing someone and catching its breath, which are both
 * just standing there. A monster with a shell (the Shell Crab) has two more: `tuck`, folding into its shell, and
 * `scuttle`, moving while shut.
 */
function pose(world: World, a: Actor, s: MonsterSheet): { clip: Clip; frame: number } {
  const row = monsterRow(a.row), t = a.t;
  if (a.state === 'windup') return { clip: s.windup, frame: Math.min(s.windup.frames - 1, Math.floor(t / row.windup * s.windup.frames)) };
  if (a.state === 'strike') return { clip: s.attack, frame: once(s.attack, t) };
  // the attack clip runs on into the recovery, then it stands and breathes
  if (a.state === 'recover' && row.strike + t < lengthOf(s.attack)) return { clip: s.attack, frame: once(s.attack, row.strike + t) };
  // a shelled monster spends the rest of its recovery slumped and dazed: the opening to hit it
  if (a.state === 'recover' && row.shell && s.dazed) return { clip: s.dazed, frame: looped(s.dazed, t) };
  if (a.state === 'stagger') return { clip: s.hurt, frame: Math.min(s.hurt.frames - 1, Math.floor(t / MONSTER.stagger * s.hurt.frames)) };
  const brain = world.monsters.brains[a.id];
  const moving = a.state === 'approach' || (a.state === 'idle' && brain && Math.hypot(a.x - brain.home.x, a.y - brain.home.y) > 2);
  // a shelled monster is shut whenever it is not attacking or catching its breath after: it folds in once and holds, and shuffles along shut
  if (row.shell && s.tuck && s.scuttle && a.state !== 'recover') {
    if (moving) return { clip: s.scuttle, frame: looped(s.scuttle, t) };
    return { clip: s.tuck, frame: a.state === 'notice' ? s.tuck.frames - 1 : once(s.tuck, t) };
  }
  // a monster whose light a soaking puts out (the Lantern Shade) droops, lantern dark, while it is Wet
  if (s.doused && row.dousedTimes && stateOf(world, a.id) === 'wet') {
    const from = s.doused.from ?? 0;
    return { clip: s.doused, frame: from + (Math.floor(world.step * s.doused.fps / STEP_HZ) % (s.doused.frames - from)) };
  }
  return moving ? { clip: s.walk, frame: looped(s.walk, t) } : { clip: s.idle, frame: looped(s.idle, t) };
}

/** A monster's sprite alone, with its feet at (x, y): the frame of the clip for what it is doing. Its shadow is thrown from this too. */
export function drawMonsterBody(c: Ctx, world: World, a: Actor, x: number, y: number): void {
  const s = sheetOf(a.row);
  if (!s) { sprite(c, monsterRow(a.row).sprite, x - FOOT.x, y - FOOT.y); return; }
  const p = pose(world, a, s);
  cell(c, p.clip.sheet, p.frame * s.cell, 0, s.cell, s.cell, x - s.foot.x, y - s.foot.y);
}

/** One monster, in the clip for what it is doing, with a small health bar once it is hurt. */
export function drawMonster(c: Ctx, world: World, a: Actor, feel: HitFeelView): void {
  const row = monsterRow(a.row);
  let dy = 0, glow = 0;
  if (a.state === 'notice') dy = -Math.sin(Math.PI * Math.min(1, a.t / MONSTER.notice)) * 5;
  // the warning on top of the clip: it turns steadily redder until it strikes. Nothing blinks or shakes
  else if (a.state === 'windup') glow = WARN_GLOW.from + (WARN_GLOW.to - WARN_GLOW.from) * Math.min(1, a.t / row.windup);
  feel.actor(c, a, g => drawMonsterBody(g, world, a, Math.round(a.x), Math.round(a.y + dy)), glow);
  // a shelled monster resting open after its attack: stars circle its head, three, then two, then one as its time runs out
  if (row.shell && (a.state === 'recover' || a.state === 'stagger')) {
    const d = EFFECTS['open-stars'], img = assetImage(d.file), per = d.columns;
    const left = a.state === 'recover' ? 1 - a.t / row.recover : 1;
    const n = Math.max(0, Math.min(2, Math.floor(left * 3)));
    const f = Math.floor(a.t * d.fps / STEP_HZ) % per;
    if (img) c.drawImage(img, f * d.frameWidth, n * d.frameHeight, d.frameWidth, d.frameHeight, Math.round(a.x) - anchorOf(d)[0], Math.round(a.y) - STARS_UP - anchorOf(d)[1], d.frameWidth, d.frameHeight);
  }
  if (a.hp >= a.maxHp) return;
  const x = Math.round(a.x) - 12, y = Math.round(a.y) - FOOT.y - 4;
  c.fillStyle = kitColor('ink');
  c.fillRect(x - 1, y - 1, 26, 5);
  c.fillStyle = kitColor('hp', '#c00');
  c.fillRect(x, y, Math.ceil(24 * a.hp / a.maxHp), 3);
}

/** A monster that has died: the rules have removed it, and the scene plays its death where it fell. Never saved. */
export interface Remains { row: string; x: number; y: number; t: number }
/** Steps the last frame of a death fades out over. */
const FADE = 24;

export function remainsFromEvents(list: Remains[], events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'actor-died' && e.kind === 'monster') list.push({ row: e.row, x: e.x, y: e.y, t: 0 });
    else if (e.type === 'area-changed' || e.type === 'mage-woke') list.length = 0;
  }
}

/** Advance the deaths one step (not on a step frozen by a hit pause). A puff of dust marks where each one ends. */
export function stepRemains(list: Remains[], parts: ParticleFx): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i];
    if (!r) continue;
    const s = sheetOf(r.row), len = s ? lengthOf(s.death) : 0;
    if (r.t === len) parts.burst('death-puff', r.x, r.y);
    if (++r.t > len + FADE) list.splice(i, 1);
  }
}

/** Under the living: each death clip played once, then its last frame fading away. */
export function drawRemains(c: Ctx, list: readonly Remains[]): void {
  for (const r of list) {
    const s = sheetOf(r.row);
    if (!s) continue;
    const len = lengthOf(s.death);
    c.globalAlpha = r.t <= len ? 1 : Math.max(0, 1 - (r.t - len) / FADE);
    cell(c, s.death.sheet, once(s.death, r.t) * s.cell, 0, s.cell, s.cell, Math.round(r.x) - s.foot.x, Math.round(r.y) - s.foot.y);
  }
  c.globalAlpha = 1;
}
