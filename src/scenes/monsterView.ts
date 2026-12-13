// Drawing monsters: each is one 48px frame for now, so what it is doing is shown by moving and squashing that
// frame (a hop while it walks, a crouch and a blink while it winds up, a stretch as it strikes), plus the warning
// ring on the ground where its hit will land and the Capling's glob in the air. Everything is read from the World
// each frame; nothing here is saved.
import { assetImage } from '../engine/assets';
import { sprite, type Ctx } from '../engine/gfx';
import type { Actor } from '../game/actors';
import { STEP_HZ } from '../game/clock';
import { monsterRow } from '../game/data/monsters';
import { EFFECTS, type EffectName } from '../game/fx';
import { MONSTER, spitAt } from '../game/monsters';
import { stateHere, type World } from '../game/world';
import type { HitFeelView } from './hitFeelView';
import { kitColor } from './ui';

/** Where a monster's feet are in its 48px frame. */
const FOOT = { x: 24, y: 43 };
/** How high a glob flies at the top of its arc, and how high it leaves the Capling, in pixels. */
const SPIT_ARC = 30, SPIT_FROM = 14;

/** One frame of an effect sheet with its anchor at (x, y), picked by a step count. */
function frame(c: Ctx, name: EffectName, t: number, x: number, y: number): void {
  const d = EFFECTS[name], img = assetImage(d.file);
  if (!img) return;
  const f = Math.floor(t * d.fps / STEP_HZ) % d.frames;
  c.drawImage(img, (f % d.columns) * d.frameWidth, Math.floor(f / d.columns) * d.frameHeight, d.frameWidth, d.frameHeight,
    Math.round(x) - d.anchor[0], Math.round(y) - d.anchor[1], d.frameWidth, d.frameHeight);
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

/** Over the characters: globs in the air, on an arc from the Capling to the marked spot. */
export function drawSpits(c: Ctx, world: World): void {
  for (const p of world.monsters.spits) {
    const at = spitAt(p);
    frame(c, 'spore-shot', p.t, at.x, at.y - SPIT_FROM * (1 - at.k) - SPIT_ARC * 4 * at.k * (1 - at.k));
  }
}

/** One monster, posed by its state, with a small health bar once it is hurt. */
export function drawMonster(c: Ctx, world: World, a: Actor, feel: HitFeelView): void {
  const row = monsterRow(a.row);
  let sx = 1, sy = 1, dx = 0, dy = 0, flash = false;
  const t = a.t;
  if (a.state === 'idle' || a.state === 'approach') {
    const brain = world.monsters.brains[a.id];
    const moving = a.state === 'approach' || (brain && Math.hypot(a.x - brain.home.x, a.y - brain.home.y) > 2);
    // walking is a hop (the heavy one only sways); standing still it breathes
    if (moving) dy = row.behavior === 'brute' ? Math.round(Math.sin(t * 0.12) * 1.5) : -Math.abs(Math.sin(t * (row.speed / 400))) * 3;
    else sy = 1 + Math.sin(t / 22) * 0.025;
  } else if (a.state === 'notice') {
    dy = -Math.sin(Math.PI * Math.min(1, t / MONSTER.notice)) * 5;
  } else if (a.state === 'windup') {
    // the warning: it sinks into a crouch, shakes, and blinks white faster and faster
    const k = Math.min(1, t / row.windup);
    sx = 1 + 0.16 * k; sy = 1 - 0.16 * k;
    dx = k > 0.3 ? (Math.floor(t / 2) % 2 ? 1 : -1) : 0;
    flash = t % (k > 0.66 ? 4 : 8) < 2;
  } else if (a.state === 'strike') {
    const k = Math.min(1, t / 4);
    sx = 1 - 0.12 * k; sy = 1 + 0.16 * k;
    if (row.behavior === 'brute') { sx = 1 + 0.2 * k; sy = 1 - 0.18 * k; }
  } else if (a.state === 'recover') {
    sy = 0.95 + 0.05 * Math.min(1, t / row.recover);
  } else if (a.state === 'stagger') {
    dx = Math.floor(t / 2) % 2 ? 1 : -1;
    sx = 0.94; sy = 1.06;
  }
  feel.actor(c, a, g => {
    g.save();
    g.translate(Math.round(a.x + dx), Math.round(a.y + dy));
    g.scale(sx, sy);
    sprite(g, row.sprite, -FOOT.x, -FOOT.y);
    g.restore();
  }, flash);
  if (a.hp >= a.maxHp) return;
  const x = Math.round(a.x) - 12, y = Math.round(a.y) - FOOT.y - 4;
  c.fillStyle = kitColor('ink');
  c.fillRect(x - 1, y - 1, 26, 5);
  c.fillStyle = kitColor('hp', '#c00');
  c.fillRect(x, y, Math.ceil(24 * a.hp / a.maxHp), 3);
}
