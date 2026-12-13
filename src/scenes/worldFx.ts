// Effects for what happens in the World. The rules only report events; this file decides which effect sheets
// those play, keeps the list of effects playing (the scene owns it, it is not saved) and draws them.
import { assetImage } from '../engine/assets';
import type { Ctx } from '../engine/gfx';
import { vecOf } from '../game/actors';
import { spellRow } from '../game/data/spells';
import type { GameEvent } from '../game/events';
import { EFFECTS, fxFrame, spawnFx, type EffectName, type Fx } from '../game/fx';
import { STAFF_H, type Shot } from '../game/spells';

/** How far to the side of the caster the staff tip is, in pixels. */
const STAFF_X = 13;

/** Start the effects a step's events call for. */
export function fxFromEvents(list: Fx[], events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'cast-start') {
      // the rune circle plays around the caster's feet for the length of the cast
      spawnFx(list, 'cast-circle-ground', e.x, e.y, { life: e.steps });
      spawnFx(list, 'cast-circle-motes', e.x, e.y, { life: e.steps });
    } else if (e.type === 'cast-cancelled') {
      // a dodge cut the cast short: the rune circle goes with it
      for (let i = list.length - 1; i >= 0; i--) if (list[i].name.startsWith('cast-circle-')) list.splice(i, 1);
    } else if (e.type === 'spell-cast') {
      const cast = spellRow(e.spell).fx.cast;
      if (!cast) continue;
      // staff effects spray right from the staff tip; facing west they are mirrored
      const left = vecOf(e.dir).x < 0;
      for (const name of cast.sheets) {
        if (cast.at === 'staff') spawnFx(list, name, e.x + (left ? -STAFF_X : STAFF_X), e.y - STAFF_H, { flip: left });
        else spawnFx(list, name, e.x, e.y);
      }
    } else if (e.type === 'spell-fizzled') {
      // a puff of smoke at the staff, unless there was nothing to cast
      if (e.reason !== 'empty') spawnFx(list, 'fizzle-puff', e.x, e.y - STAFF_H);
    } else if (e.type === 'shot-burst') {
      const burst = spellRow(e.spell).fx.burst;
      if (burst) spawnFx(list, burst, e.x, e.y - STAFF_H);
    }
  }
}

/** Draw one frame of an effect sheet with its anchor at (x, y). */
function drawFrame(c: Ctx, name: EffectName, frame: number, x: number, y: number, flip?: boolean, angle?: number): void {
  const d = EFFECTS[name];
  const img = assetImage(d.file);
  if (!img) return;
  c.save();
  c.translate(Math.round(x), Math.round(y));
  if (angle) {
    c.rotate(angle);
    // past straight up or down the sheet would be upside down, so mirror it top to bottom
    if (Math.cos(angle) < -1e-6) c.scale(1, -1);
  }
  if (flip) c.scale(-1, 1);
  c.drawImage(img, (frame % d.columns) * d.frameWidth, Math.floor(frame / d.columns) * d.frameHeight, d.frameWidth, d.frameHeight,
    -d.anchor[0], -d.anchor[1], d.frameWidth, d.frameHeight);
  c.restore();
}

/** The playing effects on one layer (under or over the characters), then the shots in flight on that layer. */
export function drawFx(c: Ctx, list: readonly Fx[], shots: readonly Shot[], layer: 'behind' | 'front'): void {
  for (const fx of list) if (EFFECTS[fx.name].layer === layer) drawFrame(c, fx.name, fxFrame(fx), fx.x, fx.y, fx.flip, fx.angle);
  for (const s of shots) {
    const name = spellRow(s.spell).fx.shot;
    if (!name || EFFECTS[name].layer !== layer) continue;
    drawFrame(c, name, fxFrame({ name, t: s.t }), s.x, s.y - STAFF_H, false, Math.atan2(s.vy, s.vx));
  }
}
