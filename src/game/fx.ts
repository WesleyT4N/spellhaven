// Spell effects: which sheets are playing, where, and for how long. The list belongs to the play scene, not to
// the World (effects are looks, not rules, and are not saved); src/scenes/worldFx.ts fills and draws it. This
// file is pure so the frame maths can be tested in Node. The sheets and their layout come from assets/fx/effects.json.
import sheet from '../../assets/fx/effects.json';
import { STEP_HZ } from './clock';

export interface EffectDef {
  file: string;
  frameWidth: number; frameHeight: number;
  frames: number; columns: number; fps: number;
  loop: boolean;
  /** The point in a frame that goes on the effect's position (the caster's feet, a staff tip, a hit point). */
  anchor: number[];
  /** Whether it draws under or over the characters. */
  layer: string;
}
export type EffectName = keyof typeof sheet.effects;
export const EFFECTS: Record<EffectName, EffectDef> = sheet.effects;
/** An effect's anchor as x and y (effects.json gives every sheet both). */
export const anchorOf = (d: EffectDef): readonly [number, number] => [d.anchor[0] ?? 0, d.anchor[1] ?? 0];
/** Is this the name of an effect sheet? */
export const isEffectName = (name: string): name is EffectName => name in EFFECTS;

/** One effect playing in the world. */
export interface Fx {
  name: EffectName;
  x: number; y: number;
  /** Steps played so far. */
  t: number;
  /** Steps until it is removed. */
  life: number;
  /** Mirror it left to right (the sheets that have a direction face right). */
  flip?: boolean;
  /** Turn it about its anchor, in radians clockwise from facing right. */
  angle?: number;
  /** Stay on the mage as he moves, and stop when his cast does (the rune circle). */
  follow?: boolean;
}

/** How many steps one pass through an effect's frames takes. */
export const fxSteps = (name: EffectName): number => Math.round(EFFECTS[name].frames * STEP_HZ / EFFECTS[name].fps);

/** Start an effect. It plays through once unless `life` (in steps) says otherwise; looping sheets wrap. */
export function spawnFx(list: Fx[], name: EffectName, x: number, y: number, opts: Partial<Pick<Fx, 'life' | 'flip' | 'angle' | 'follow'>> = {}): Fx {
  const fx: Fx = { name, x, y, t: 0, life: fxSteps(name), ...opts };
  list.push(fx);
  return fx;
}

/** The sheet frame an effect is showing. */
export function fxFrame(fx: Pick<Fx, 'name' | 't'>): number {
  const d = EFFECTS[fx.name];
  const f = Math.floor(fx.t * d.fps / STEP_HZ);
  return d.loop ? f % d.frames : Math.min(d.frames - 1, f);
}

/** Keep the effects that follow the mage on his feet, and drop them once he is no longer casting (the cast ended or was cut short). */
export function followFx(list: Fx[], mage: { x: number; y: number; state: string }): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const fx = list[i];
    if (!fx?.follow) continue;
    if (mage.state !== 'cast') list.splice(i, 1);
    else { fx.x = mage.x; fx.y = mage.y; }
  }
}

/** Advance every effect one step and drop the finished ones. */
export function stepFx(list: Fx[]): void {
  for (let i = list.length - 1; i >= 0; i--) {
    const fx = list[i];
    if (fx && ++fx.t >= fx.life) list.splice(i, 1);
  }
}
