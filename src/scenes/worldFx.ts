// Effects for what happens in the World. The rules only report events; this file decides which effect sheets
// those play, keeps the list of effects playing (the scene owns it, it is not saved) and draws them. The spells' own
// effects (the cast circle, what each spell does, shots and where they land) are toon particles: see spellFx.ts.
import { assetImage } from '../engine/assets';
import type { Ctx } from '../engine/gfx';
import { itemRow } from '../game/data/items';
import type { GameEvent } from '../game/events';
import { anchorOf, EFFECTS, fxFrame, spawnFx, type EffectName, type Fx } from '../game/fx';
import { STAFF_H } from '../game/spells';
import { mageScale } from './characterView';

/** How far above his feet the mage's mouth and the top of his hat are. */
const MOUTH_H = 24, HEAD_H = 40;

/** Start the effects a step's events call for. */
export function fxFromEvents(list: Fx[], events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'spell-fizzled') {
      // a puff of smoke at the staff, unless there was nothing to cast
      if (e.reason !== 'empty') spawnFx(list, 'fizzle-puff', e.x, e.y - STAFF_H);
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

/** The playing effects on one layer (under or over the characters). The spells' own effects are particles (spellFx.ts). */
export function drawFx(c: Ctx, list: readonly Fx[], layer: 'behind' | 'front'): void {
  for (const fx of list) if (EFFECTS[fx.name].layer === layer) drawFrame(c, fx.name, fxFrame(fx), fx.x, fx.y, fx.flip, fx.angle);
}
