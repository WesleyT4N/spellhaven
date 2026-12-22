// Drawing monsters: each has a strip of frames per action (idle, walk, wind-up, attack, hurt, death) described by
// assets/monsters/<id>/<id>.json, and the clip shown follows its state. On top of that come the warning ring on
// the ground where its hit will land, the wind-up's red glow, the stars over an open Shell Crab, the Capling's glob in the air, the pip of
// the element it is weak to over its head, and the death clip the scene plays where a monster fell. A boss has a wind-up and an attack clip
// for each of its moves. Everything is read from the World each frame except those deaths.
import { assetData, assetImage } from '../engine/assets';
import { cell, sprite, type Ctx } from '../engine/gfx';
import type { Actor } from '../game/actors';
import { STEP_HZ } from '../game/clock';
import { attackOf, isBoss, monsterRow, type MonsterRow } from '../game/data/monsters';
import type { Tag } from '../game/effects';
import type { GameEvent } from '../game/events';
import { anchorOf, EFFECTS, type EffectName } from '../game/fx';
import type { ParticleFx } from './particleFx';
import { MONSTER, spitAt } from '../game/monsters';
import { lockTarget } from '../game/mage';
import type { World } from '../game/world';
import { stateHere } from '../game/here';
import { stateOf } from '../game/states';
import type { HitFeelView } from './hitFeelView';
import { iconCentred, kitColor } from './ui';

/** Where a monster's feet are in its single 48px frame (only drawn if its sheet is missing). */
const FOOT = { x: 24, y: 43 };
/** How red a monster is at the start and at the end of its wind-up (0 to 1). */
const WARN_GLOW = { from: 0.15, to: 0.65 };
/** How far above a shelled monster's feet its stars circle. */
const STARS_UP = 40;
/** How high a glob flies at the top of its arc, and how high it leaves the Capling, in pixels. */
const SPIT_ARC = 30, SPIT_FROM = 14;
/** The same for a boss's boulder. */
const BOULDER_ARC = 46, BOULDER_FROM = 50;
/** How far above its feet a monster's small health bar and weak-element pip sit, for a 56px sheet. */
const HEAD = 47;

/** One frame of an effect sheet with its anchor at (x, y), picked by a step count. */
function frame(c: Ctx, name: EffectName, t: number, x: number, y: number): void {
  const d = EFFECTS[name], img = assetImage(d.file), [ax, ay] = anchorOf(d);
  if (!img) return;
  const f = Math.floor(t * d.fps / STEP_HZ) % d.frames;
  c.drawImage(img, (f % d.columns) * d.frameWidth, Math.floor(f / d.columns) * d.frameHeight, d.frameWidth, d.frameHeight,
    Math.round(x) - ax, Math.round(y) - ay, d.frameWidth, d.frameHeight);
}

/** The warning ring nearest in size to a hit that lands within `radius`. */
const ringFor = (radius: number): EffectName => radius <= 22 ? 'warn-ring-small' : radius <= 31 ? 'warn-ring-mid' : radius <= 40 ? 'warn-ring-large' : 'warn-ring-boss';
/** The numbers a monster attacks by right now: its row's, or those of the move a boss has picked. */
const attackNow = (world: World, a: Actor): ReturnType<typeof attackOf> => attackOf(monsterRow(a.row), world.monsters.brains[a.id]?.move);

/** Under the characters: a warning ring wherever a slam or a glob is about to land. */
export function drawWarnings(c: Ctx, world: World): void {
  for (const a of stateHere(world).actors) {
    if (a.kind !== 'monster' || a.state !== 'windup') continue;
    const row = attackNow(world, a), aim = world.monsters.brains[a.id]?.aim;
    if (aim && (row.behavior === 'brute' || row.behavior === 'spitter')) frame(c, ringFor(row.radius), a.t, aim.x, aim.y);
  }
  for (const p of world.monsters.spits) {
    const row = attackOf(monsterRow(p.row), p.move);
    frame(c, ringFor(row.radius), p.t + row.windup, p.tx, p.ty);
    const at = spitAt(p);
    frame(c, 'spore-shadow', 0, at.x, at.y);
  }
}

/** Under the characters: the turning ring under the actor the mage is locked onto. */
export function drawLock(c: Ctx, world: World): void {
  const o = lockTarget(world);
  if (o) frame(c, 'lock-on', world.step, o.x, o.y);
}

/**
 * Globs in the air, on an arc from the Capling to the marked spot: toon particles, held while each one flies. A
 * boss's is a boulder, thrown from higher up on a higher arc.
 */
export function spitFx(parts: ParticleFx, world: World): void {
  for (const p of world.monsters.spits) {
    const at = spitAt(p), big = isBoss(p.row);
    parts.hold(`spit:${p.source}:${p.x0}:${p.y0}:${p.tx}:${p.ty}`, big ? 'boulder' : 'spore', at.x, at.y, (big ? BOULDER_FROM : SPIT_FROM) * (1 - at.k) + (big ? BOULDER_ARC : SPIT_ARC) * 4 * at.k * (1 - at.k));
  }
}

/** assets/monsters/<id>/<id>.json: one strip of 56px frames per action. */
/** `from`: a clip that loops only its frames from there on (the ones before are its way in). */
interface Clip { sheet: string; frames: number; fps: number; from?: number }
const isClip = (v: unknown): v is Clip => typeof v === 'object' && v !== null && 'sheet' in v && 'frames' in v && 'fps' in v;
type MoveClip = `${string}-windup` | `${string}-attack`;
interface MonsterSheet {
  cell: number; foot: { x: number; y: number };
  idle: Clip; walk: Clip; hurt: Clip;
  /** `after`: where it fell it first shows another clip for so many steps. */
  death: Clip & { after?: { clip: string; steps: number } };
  /** Its one attack. A boss has none of these two: each of its moves has its own pair, `<move>-windup` and `<move>-attack`. */
  windup?: Clip; attack?: Clip;
  tuck?: Clip; scuttle?: Clip; dazed?: Clip; doused?: Clip; soaked?: Clip;
  [move: MoveClip]: Clip | undefined;
}
const sheetOf = (row: string): MonsterSheet | undefined => assetData<MonsterSheet>(`monsters/${row}/${row}.json`);
/** The frame of a clip `t` steps in: looping, or played once and held on its last frame. */
const looped = (clip: Clip, t: number): number => Math.floor(t * clip.fps / STEP_HZ) % clip.frames;
/** Played through, and then round again from its frame `from` (its last, to hold it). */
const ran = (clip: Clip, t: number): number => {
  const f = Math.floor(t * clip.fps / STEP_HZ), from = clip.from ?? 0;
  return f < clip.frames ? f : from + (f - clip.frames) % (clip.frames - from);
};
/** A clip of a sheet by its name, for a monster whose state is one (`MonsterRow.own`). */
const clipNamed = (s: MonsterSheet, name: string): Clip | undefined => { const c: unknown = Reflect.get(s, name); return isClip(c) ? c : undefined; };
/** One frame of a clip of a monster's, `t` steps into it, with its feet at (x, y). */
export function drawMonsterClip(c: Ctx, row: string, name: string, t: number, x: number, y: number): void {
  const s = sheetOf(row), clip = s && clipNamed(s, name);
  if (s && clip) cell(c, clip.sheet, ran(clip, t) * s.cell, 0, s.cell, s.cell, Math.round(x) - s.foot.x, Math.round(y) - s.foot.y);
}
const once = (clip: Clip, t: number): number => Math.min(clip.frames - 1, Math.floor(t * clip.fps / STEP_HZ));
const lengthOf = (clip: Clip): number => Math.ceil(clip.frames * STEP_HZ / clip.fps);

/**
 * Which clip and frame a monster shows. Every action has its own clip: walking, winding up, attacking, being
 * staggered. Standing uses the idle clip, and so do noticing someone and catching its breath, which are both
 * just standing there. A monster with a shell (the Shell Crab) has two more: `tuck`, folding into its shell, and
 * `scuttle`, moving while shut.
 */
function pose(world: World, a: Actor, s: MonsterSheet): { clip: Clip; frame: number } {
  // one its feature steps says which clip it shows
  if (monsterRow(a.row).own) { const clip = clipNamed(s, a.state) ?? s.idle; return { clip, frame: ran(clip, a.t) }; }
  const row = attackNow(world, a), t = a.t;
  // a boss's move has its own two clips; any other monster has the one pair
  const windup = (row.move === undefined ? undefined : s[`${row.move}-windup`]) ?? s.windup ?? s.idle;
  const attack = (row.move === undefined ? undefined : s[`${row.move}-attack`]) ?? s.attack ?? s.idle;
  if (a.state === 'windup') return { clip: windup, frame: Math.min(windup.frames - 1, Math.floor(t / row.windup * windup.frames)) };
  if (a.state === 'strike') return { clip: attack, frame: once(attack, t) };
  // the attack clip runs on into the recovery, then it stands and breathes
  if (a.state === 'recover' && row.strike + t < lengthOf(attack)) return { clip: attack, frame: once(attack, row.strike + t) };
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
  // a flier that a soaking has grounded (the Dusk Moth) drags its wet wings along the ground until it dries
  if (s.soaked && row.flies && stateOf(world, a.id) === 'wet') return { clip: s.soaked, frame: looped(s.soaked, world.step) };
  return moving ? { clip: s.walk, frame: looped(s.walk, t) } : { clip: s.idle, frame: looped(s.idle, t) };
}

const PIP: Partial<Record<Tag, string>> = { fire: 'pip_fire', water: 'pip_water', wind: 'pip_wind', earth: 'pip_earth' };
/** The pip of an element, for the marks that say what a monster is weak to and what it resists. */
export const elementPip = (tag: MonsterRow['weak']): string | undefined => (tag === null ? undefined : PIP[tag]);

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
  else if (a.state === 'windup') glow = WARN_GLOW.from + (WARN_GLOW.to - WARN_GLOW.from) * Math.min(1, a.t / attackNow(world, a).windup);
  feel.actor(c, a, g => drawMonsterBody(g, world, a, Math.round(a.x), Math.round(a.y + dy)), glow);
  // a shelled monster resting open after its attack: stars circle its head, three, then two, then one as its time runs out
  if (row.shell && (a.state === 'recover' || a.state === 'stagger')) {
    const d = EFFECTS['open-stars'], img = assetImage(d.file), per = d.columns;
    const left = a.state === 'recover' ? 1 - a.t / row.recover : 1;
    const n = Math.max(0, Math.min(2, Math.floor(left * 3)));
    const f = Math.floor(a.t * d.fps / STEP_HZ) % per;
    if (img) c.drawImage(img, f * d.frameWidth, n * d.frameHeight, d.frameWidth, d.frameHeight, Math.round(a.x) - anchorOf(d)[0], Math.round(a.y) - STARS_UP - anchorOf(d)[1], d.frameWidth, d.frameHeight);
  }
  // a boss's health and what it is weak to are on the night's panel (defenseView.ts), not over its head
  if (row.boss) return;
  // once it is up and about, the element it is weak to shows over its head: that is the spell to reach for
  const pip = elementPip(row.weak), hurt = a.hp < a.maxHp, y = Math.round(a.y) - HEAD - (row.flies && stateOf(world, a.id) !== 'wet' ? 6 : 0);
  if (pip && (a.state !== 'idle' || hurt || world.monsters.brains[a.id]?.march)) iconCentred(c, pip, Math.round(a.x) + (hurt ? 19 : 0), y + (hurt ? 1 : -3));
  if (!hurt) return;
  const x = Math.round(a.x) - 12;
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
    const s = sheetOf(r.row), len = s ? (s.death.after?.steps ?? 0) + lengthOf(s.death) : 0;
    if (r.t === len && !s?.death.after) parts.burst('death-puff', r.x, r.y);
    if (++r.t > len + FADE) list.splice(i, 1);
  }
}

/** Under the living: each death clip played once, then its last frame fading away. */
export function drawRemains(c: Ctx, list: readonly Remains[]): void {
  for (const r of list) {
    const s = sheetOf(r.row);
    if (!s) continue;
    const wait = s.death.after?.steps ?? 0, len = wait + lengthOf(s.death);
    if (s.death.after && r.t < wait) { drawMonsterClip(c, r.row, s.death.after.clip, r.t, r.x, r.y); continue; }
    c.globalAlpha = r.t <= len ? 1 : Math.max(0, 1 - (r.t - len) / FADE);
    cell(c, s.death.sheet, once(s.death, r.t - wait) * s.cell, 0, s.cell, s.cell, Math.round(r.x) - s.foot.x, Math.round(r.y) - s.foot.y);
  }
  c.globalAlpha = 1;
}
