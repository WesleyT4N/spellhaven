// Effects for what happens in the World. The rules only report events; this file decides which effect sheets
// those play, keeps the list of effects playing (the scene owns it, it is not saved) and draws them.
import { assetImage } from '../engine/assets';
import type { Ctx } from '../engine/gfx';
import { vecOf } from '../game/actors';
import { itemRow } from '../game/data/items';
import { spellRow } from '../game/data/spells';
import type { GameEvent } from '../game/events';
import { anchorOf, EFFECTS, fxFrame, spawnFx, type EffectName, type Fx } from '../game/fx';
import { STAFF_H, type Shot } from '../game/spells';
import { mageScale } from './characterView';

/** How far to the side of the caster the staff tip is, in pixels. */
const STAFF_X = 13;

/** Start the effects a step's events call for. */
/** How far above his feet the mage's mouth and the top of his hat are. */
const MOUTH_H = 24, HEAD_H = 40;

export function fxFromEvents(list: Fx[], events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'cast-start') {
      // the rune circle plays around the caster's feet for the length of the cast, and moves with him
      spawnFx(list, 'cast-circle-ground', e.x, e.y, { life: e.steps, follow: true });
      spawnFx(list, 'cast-circle-motes', e.x, e.y, { life: e.steps, follow: true });
    } else if (e.type === 'spell-cast') {
      const row = spellRow(e.spell), cast = row.fx.cast;
      if (!cast) continue;
      // staff effects spray right from the staff tip; facing west they are mirrored
      const v = vecOf(e.dir), left = v.x < 0;
      for (const name of cast.sheets) {
        // an aimed staff effect is turned to the way he faces instead, and starts a staff's reach that way
        if (cast.at === 'staff' && cast.aim) spawnFx(list, name, e.x + v.x * STAFF_X, e.y - STAFF_H + v.y * STAFF_X, { angle: Math.atan2(v.y, v.x) });
        else if (cast.at === 'staff') spawnFx(list, name, e.x + (left ? -STAFF_X : STAFF_X), e.y - STAFF_H, { flip: left });
        // a target effect plays on the ground at the middle of the spray
        else if (cast.at === 'target' && row.shape.kind === 'spray') spawnFx(list, name, e.x + v.x * row.shape.dist, e.y + v.y * row.shape.dist);
        else spawnFx(list, name, e.x, e.y);
      }
    } else if (e.type === 'spell-fizzled') {
      // a puff of smoke at the staff, unless there was nothing to cast
      if (e.reason !== 'empty') spawnFx(list, 'fizzle-puff', e.x, e.y - STAFF_H);
    } else if (e.type === 'shot-burst') {
      const burst = spellRow(e.spell).fx.burst;
      if (burst) spawnFx(list, burst, e.x, e.y - STAFF_H);
    } else if (e.type === 'repaired') {
      spawnFx(list, 'mend-burst', e.x, e.y);
    } else if (e.type === 'item-used') {
      // crumbs at the mouth for food; hearts or drops over the head for a potion, by what it restores
      const row = itemRow(e.item);
      if (row?.consume === 'eat') spawnFx(list, 'eat-crumbs', e.x, e.y - Math.round(MOUTH_H * mageScale()));
      else spawnFx(list, row?.use?.some(f => f.heal) ? 'drink-heal' : 'drink-mana', e.x, e.y - Math.round(HEAD_H * mageScale()));
    }
  }
}

/** Draw one frame of an effect sheet with its anchor at (x, y). */
export function drawFrame(c: Ctx, name: EffectName, frame: number, x: number, y: number, flip?: boolean, angle?: number): void {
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
    -anchorOf(d)[0], -anchorOf(d)[1], d.frameWidth, d.frameHeight);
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
