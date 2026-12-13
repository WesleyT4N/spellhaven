// Casting: what happens when the mage's cast begins and when it goes off. A stand-in for the rune system, which
// is not designed yet: three fixed spells, one per finished effect, so the effects can be seen in the town.
// None of them does anything to the world yet.
import { STEP_HZ } from './clock';
import { spawnFx, stepFx, type Fx } from './fx';
import { CAST_STEPS, vecOf, type Mage } from './mage';
import { blocksShot } from './town';

export const SPELLS = ['fireball', 'sprinkle', 'heal'] as const;
export type Spell = typeof SPELLS[number];

/** A fireball in flight. (x, y) is the spot on the ground under it. */
export interface Shot { x: number; y: number; vx: number; vy: number; left: number; fx: Fx }

export interface Spells {
  selected: Spell;
  fx: Fx[];
  shots: Shot[];
}
export const newSpells = (): Spells => ({ selected: 'fireball', fx: [], shots: [] });

/** How high above the ground spells leave the staff and fly, in pixels. */
export const STAFF_H = 18;
/** Fireball speed (pixels per second) and how far it flies before bursting. Placeholders. */
export const SHOT_SPEED = 240, SHOT_RANGE = 176;

/** The mage began casting: the rune circle plays around his feet for the length of the cast. */
export function castStart(s: Spells, m: Mage): void {
  spawnFx(s.fx, 'cast-circle-ground', m.x, m.y, { life: CAST_STEPS });
  spawnFx(s.fx, 'cast-circle-motes', m.x, m.y, { life: CAST_STEPS });
}

/** The cast finished: the selected spell goes off. */
export function castEnd(s: Spells, m: Mage): void {
  const v = vecOf(m.dir);
  if (s.selected === 'fireball') {
    const fx = spawnFx(s.fx, 'fireball-shot', m.x, m.y - STAFF_H, { life: Infinity, angle: Math.atan2(v.y, v.x) });
    s.shots.push({ x: m.x, y: m.y, vx: v.x * SHOT_SPEED / STEP_HZ, vy: v.y * SHOT_SPEED / STEP_HZ, left: SHOT_RANGE, fx });
  } else if (s.selected === 'sprinkle') {
    // the sheet sprays right from the staff tip; facing west it is mirrored
    const left = v.x < 0;
    spawnFx(s.fx, 'water-sprinkle', m.x + (left ? -13 : 13), m.y - STAFF_H, { flip: left });
  } else {
    // heals the mage himself until spells can be aimed at villagers
    spawnFx(s.fx, 'heal-ring', m.x, m.y);
    spawnFx(s.fx, 'heal-plus', m.x, m.y);
  }
}

/** Advance the effects and move the fireballs one step. */
export function stepSpells(s: Spells): void {
  for (let i = s.shots.length - 1; i >= 0; i--) {
    const shot = s.shots[i];
    shot.x += shot.vx; shot.y += shot.vy;
    shot.left -= Math.hypot(shot.vx, shot.vy);
    shot.fx.x = shot.x; shot.fx.y = shot.y - STAFF_H;
    if (shot.left <= 0 || blocksShot(shot.x, shot.y)) {
      shot.fx.life = 0; // removed by stepFx below
      spawnFx(s.fx, 'fireball-impact', shot.x, shot.y - STAFF_H);
      s.shots.splice(i, 1);
    }
  }
  stepFx(s.fx);
}
