// Effects for what happens in the World. The rules only report events; this file decides which effects those play
// (the mage's own: a fizzled cast, mending, eating and drinking) and draws the effect sheets that are left (the notice
// mark, warning rings, the lock-on mark, a shelled monster's stars), from the list the scene keeps (not saved). Every
// other effect is toon particles: see particleFx.ts.
import { assetImage } from '../engine/assets';
import type { Ctx } from '../engine/gfx';
import { itemRow } from '../game/data/items';
import { dousable } from '../game/data/monsters';
import type { GameEvent } from '../game/events';
import { anchorOf, EFFECTS, fxFrame, type EffectName, type Fx } from '../game/fx';
import type { ParticleFx } from './particleFx';
import { STAFF_H } from '../game/spells';
import { mageScale } from './characterView';
import { anyHeld, propStateOf, stateOf, type Reaction, type StateId } from '../game/states';
import { actorsHere, areaHere } from '../game/here';
import { raining } from '../game/sky';
import type { World } from '../game/world';
import type { BurstName, SteadyName } from './worldRecipes';

/** How far above his feet the mage's mouth and the top of his hat are. */
const MOUTH_H = 24, HEAD_H = 40;
/** How far above a mine rock's foot a chip lands. */
const ROCK_H = 8;

/** The burst for each reaction between a spell and a lasting state. Longer (the same element again) shows only the spell's own hit. */
const REACTION_BURST: Record<Reaction, BurstName | null> = {
  wet: 'state-soak', caught: 'react-catch', muddied: 'react-mud', baked: 'react-bake', steam: 'react-steam', doused: 'react-douse',
  smothered: 'react-smother', dried: 'react-dry', washed: 'react-wash', fanned: 'react-fan', longer: null,
};
/**
 * How far up a prop (as a share of its sprite's height above its base point) the look of its state is held, and
 * how far toward the camera, so it shows on the prop's face rather than inside its model.
 */
const PROP_LOOK_UP = 0.7, PROP_LOOK_FORE = 8;
/** What each lasting state looks like while it is held. */
const STATE_LOOK: Record<StateId, SteadyName> = { wet: 'state-wet', burning: 'state-burning', muddy: 'state-muddy', baked: 'state-baked' };

/** Hold the look of every lasting state on whoever, or whatever prop, has one here, for as long as it lasts. */
export function statesFx(parts: Pick<ParticleFx, 'hold'>, world: World): void {
  // (this runs every frame, and on nearly every one nothing holds a state: then nobody is listed and no prop's key is made)
  if (anyHeld(world.states.actors)) for (const a of actorsHere(world)) {
    const id = stateOf(world, a.id);
    // out in the rain everyone is wet: the rain says it
    if (id && !(id === 'wet' && raining(world))) parts.hold(`state:${a.id}:${id}`, STATE_LOOK[id], a.x, a.y);
  }
  if (!anyHeld(world.states.props)) return;
  // a prop's look is held part way up it, so it shows over the prop (a blaze of its own for a fire)
  const area = world.mage.area;
  for (const p of areaHere(world).props) {
    if (!p.catches) continue;
    const id = propStateOf(world, area, p.id), h = p.foot.y * PROP_LOOK_UP;
    if (id && !(id === 'wet' && raining(world))) parts.hold(`state:prop:${p.id}:${id}`, id === 'burning' ? 'prop-burning' : STATE_LOOK[id], p.x, p.y + PROP_LOOK_FORE, h);
  }
}

/** Start the effects a step's events call for. */
export function fxFromEvents(parts: ParticleFx, events: readonly GameEvent[]): void {
  for (const e of events) {
    if (e.type === 'spell-fizzled') {
      // a puff of smoke at the staff, unless there was nothing to cast
      if (e.reason !== 'empty') parts.burst('fizzle-puff', e.x, e.y, STAFF_H);
    } else if (e.type === 'brambles-burned') {
      parts.burst('brambles-burn', e.x, e.y);
    } else if (e.type === 'rock-chipped') {
      parts.burst('rock-chip', e.x, e.y, ROCK_H);
    } else if (e.type === 'rock-broken') {
      parts.burst('rock-break', e.x, e.y);
      if (e.hole) parts.burst('hole-open', e.x, e.y);
    } else if (e.type === 'floor-cleared') {
      parts.burst('hole-open', e.x, e.y);
    } else if (e.type === 'reaction') {
      const name = REACTION_BURST[e.reaction];
      if (name) parts.burst(name, e.x, e.y);
    } else if ((e.type === 'state-changed' || (e.type === 'prop-state-changed' && !e.gone)) && e.why === 'wore-off') {
      if (e.from === 'burning') parts.burst('burn-out', e.x, e.y);
      else if (e.from === 'baked') parts.burst('bake-break', e.x, e.y);
    }
    if (e.type === 'state-changed' && dousable(e.row) && (e.to === 'wet' || e.from === 'wet')) {
      parts.burst(e.to === 'wet' ? 'lantern-out' : 'lantern-relit', e.x, e.y);
    } else if (e.type === 'plot-fed') {
      parts.burst('crop-grow', e.x, e.y);
    } else if (e.type === 'repaired') {
      parts.burst('mend-burst', e.x, e.y);
    } else if (e.type === 'item-used') {
      // crumbs at the mouth for food; hearts or drops over the head for a potion, by what it restores
      const row = itemRow(e.item);
      if (row?.consume === 'eat') parts.burst('eat-crumbs', e.x, e.y, MOUTH_H * mageScale());
      else parts.burst(row?.use?.some(f => f.heal) ? 'drink-heal' : 'drink-mana', e.x, e.y, HEAD_H * mageScale());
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

/** The playing effect sheets on one layer (under or over the characters). Most effects are particles (particleFx.ts). */
export function drawFx(c: Ctx, list: readonly Fx[], layer: 'behind' | 'front'): void {
  for (const fx of list) if (EFFECTS[fx.name].layer === layer) drawFrame(c, fx.name, fxFrame(fx), fx.x, fx.y, fx.flip, fx.angle);
}
