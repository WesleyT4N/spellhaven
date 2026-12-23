// How the growing town shows (../rules/town.ts): a course of wall rising under a spell, the roof coming down on the
// finished walls, the marks that say which spell a building or a wild patch is waiting for, and what a building
// looks like while its magic is awake, and how far the town is to its next level. What each state of a building is made of is the area's props (../rules/grown.ts); this
// file only plays the change from one to the next. Using the load of stone, the town's plans or a traveller opens the choices (homes.ts,
// travellers.ts). Looks only: the play scene owns one, and it is not saved.
import type { Model } from '../../../engine/modelFile';
import { sprite } from '../../../engine/gfx';
import type { Prop } from '../../../game/area';
import { patchOf, SITES } from '../rules/grown';
import { COURSES, STONES_USE, TOWN_PLANS_USE, TRAVELLER_USE, type Element } from '../rules/tables';
import type { GameEvent } from '../../../game/events';
import { boonOn } from '../rules/boons';
import { boonOf, travellersAsk, wants } from '../rules/town';
import { nightOn } from '../../../game/defense/state';
import type { Tier } from '../../../game/hitFeel';
import { areaHere } from '../../../game/here';
import { line } from '../../../game/script';
import type { World } from '../../../game/world';
import { modelFor, type V } from '../../../scenes/hdModels';
import type { HdView } from '../../../scenes/hdView';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import type { SoundName } from '../../../scenes/sound';
import { icon, panel } from '../../../scenes/ui';
import type { SteadyName } from '../../../scenes/worldRecipes';
import type { FeatureView, Hands } from '../../kinds';
import { HomesOverlay } from './homes';
import { levelMark } from './level';
import { TravellersOverlay } from './travellers';

/** Steps a course takes to rise, a roof to come down, and how far up it starts. */
const RISE = 26, FALL = 30, DROP = 54;
/** How near the mage must be for a mark that is not over a building site to show: a wild patch, a hut, a finished building asleep. */
const NEAR_PATCH = 150, NEAR_HOME = 120;
/** The runes' names in the UI kit, by element. */
const RUNE: Record<Element, string> = { fire: 'rune_ember_20', water: 'rune_tide_20', earth: 'rune_root_20', wind: 'rune_gale_20' };
const MOTES: Record<Element, SteadyName> = { fire: 'awake-fire', water: 'awake-water', earth: 'awake-earth', wind: 'awake-wind' };
const PORTAL: Record<Element, SteadyName> = { fire: 'way-fire', water: 'way-water', earth: 'way-earth', wind: 'way-wind' };
const GLOW: Record<Element, readonly [number, number, number]> = { fire: [1.3, 0.6, 0.25], water: [0.35, 0.8, 1.3], earth: [0.5, 1.1, 0.4], wind: [0.9, 1.1, 1.2] };

interface Move { what: 'course' | 'roof'; t: number }

const tops = new WeakMap<Model, number>();
/** How high a model stands. */
function topOf(m: Model): number {
  let h = tops.get(m);
  if (h === undefined) { h = 0; for (const f of m.faces) for (const q of f.p) h = Math.max(h, q[2]); tops.set(m, h); }
  return h;
}
const roofs = new WeakMap<Model, Model>();
/** The part of a finished house that is not its walls: every face that reaches above them. */
function roofOf(house: Model, walls: number): Model {
  let r = roofs.get(house);
  if (!r) { r = { ...house, faces: house.faces.filter(f => f.p.some(q => q[2] > walls + 1)), windows: [] }; roofs.set(house, r); }
  return r;
}
const easeOut = (k: number): number => 1 - (1 - k) * (1 - k);

export class GrowingView implements FeatureView {
  private moves = new Map<string, Move>();
  private thuds = 0;

  /** Nothing goes on changing once he has left. */
  clear(): void { this.moves.clear(); }

  onEvents(events: readonly GameEvent[], parts: ParticleFx, world: World): void {
    for (const e of events) {
      if (e.type === 'course-raised') this.moves.set(e.building, { what: 'course', t: 0 });
      else if (e.type === 'building-raised') this.moves.set(e.building, { what: 'roof', t: 0 });
      else if (e.type === 'site-opened' && world.mage.area === 'town') {
        // (only when he is there to see it: a home's stones go down in front of him)
        const p = areaHere(world).props.find(q => q.id === e.building);
        if (p) for (const dx of [-64, 0, 64]) parts.burst('stone-rise', p.x + dx, p.y + 5);
      }
    }
  }

  /** Advance one step (not while a hit pause holds the world). */
  step(world: World, parts: ParticleFx): void {
    for (const [id, m] of this.moves) {
      m.t++;
      if (m.what === 'course' && m.t >= RISE) this.moves.delete(id);
      else if (m.what === 'roof' && m.t >= FALL) {
        this.moves.delete(id);
        const p = areaHere(world).props.find(q => q.id === id);
        this.thuds++;
        if (p) for (const dx of [-50, 0, 50]) parts.burst('mend-burst', p.x + dx, p.y + 5);
      }
    }
    this.hold(world, parts);
  }
  /** Roofs that came down since this was last asked. */
  takeThud(): { tier: Tier; sound: SoundName } | null {
    const n = this.thuds;
    this.thuds = 0;
    return n > 0 ? { tier: 2, sound: 'roof-land' } : null;
  }

  used(world: World, use: string, prop: string, hands: Hands): void {
    if (use === TRAVELLER_USE) {
      // which of the travellers builds first, and a word from either once that is settled
      if (travellersAsk(world)) hands.open(new TravellersOverlay(prop, hands.ask));
      else hands.say(prop, newcomerLine(world, prop));
    } else if ((use === STONES_USE || use === TOWN_PLANS_USE) && !nightOn(world)) hands.open(new HomesOverlay(world, hands.ask));
  }
  takeMemory(): null { return null; }
  marks(world: World): readonly Mark[] { return growthMarks(world); }
  /** The travellers, waiting or by their buildings: they are props, not actors. */
  speakers(world: World): Prop[] { return world.town.growing && world.mage.area === 'town' ? areaHere(world).props.filter(p => p.use === TRAVELLER_USE) : []; }

  /** What plays on a building for as long as its magic is awake. */
  private hold(world: World, parts: ParticleFx): void {
    const t = world.town;
    if (!t.growing || world.mage.area !== 'town') return;
    for (const p of areaHere(world).props) {
      const boon = boonOf(world, p.id);
      if (!boon) continue;
      if (boon.id === 'way') { if (t.way) parts.hold(`way:${t.way}`, PORTAL[t.way], p.x, p.y + 1, 62); continue; }
      const on = boonOn(world, boon.id) ? t.boons[boon.id]?.tag : undefined;
      if (on && boon.id !== 'bath') parts.hold(`awake:${p.id}`, MOTES[on], p.x, p.y + 6);
    }
  }

  /** The lit gate's light. */
  lights(v: HdView, world: World): void {
    const way = world.town.way, at = SITES['waygate'];
    if (!way || !at || world.mage.area !== 'town') return;
    const k = 0.9 + 0.1 * Math.sin(world.step * 0.07), [r, g, b] = GLOW[way];
    v.light(at.x, at.y + 10, 50, 170, r * k, g * k, b * k);
    v.halo(at.x, at.y, 62, 30, 0.45 * r * k, 0.45 * g * k, 0.45 * b * k);
  }

  /** Is this building changing now, so that `draw` draws it? */
  busy(p: Prop): boolean { return this.moves.size > 0 && this.moves.has(p.id); }

  /**
   * A building mid-change: its walls stretched up from the last course's height to the next one's, or its walls with
   * the roof on its way down. Gives false if it has no models to draw it with.
   */
  draw(v: HdView, p: Prop, path: string): boolean {
    const m = this.moves.get(p.id);
    if (!m) return false;
    if (m.what === 'course') {
      const now = modelFor(path, p.id, p.course), before = modelFor(path, p.id, (p.course ?? 1) - 1);
      if (!now || !before) return false;
      const from = topOf(before), to = topOf(now), k = easeOut(m.t / RISE), rise = (from + (to - from) * k) / to;
      const shake = Math.sin(m.t * 1.9) * (1 - k) * 1.2;
      v.model(path, p.x, p.y, now, { turn: (q: V): V => [q[0] + shake, q[1], q[2] * rise] });
      return true;
    }
    const walls = path.replace(/props\/(stone-)?/, 'props/walls-'), up = modelFor(walls, p.id, COURSES), house = modelFor(path, p.id);
    if (!up || !house) return false;
    // it hangs a moment on the wind, then drops the last of the way
    const k = m.t / FALL, h = DROP * (1 - k * k), sway = Math.sin(m.t * 0.35) * 3 * (1 - k);
    v.model(walls, p.x, p.y, up);
    v.model(path, p.x, p.y, roofOf(house, topOf(up)), { turn: (q: V): V => [q[0] + sway, q[1], q[2] + h] });
    return true;
  }
}

/** A row of runes over a point: `h` up from the foot of what it marks. */
function runes(out: Mark[], els: readonly Element[], x: number, y: number, h: number): void {
  els.forEach((el, i) => { const at = Math.round(x + (i - (els.length - 1) / 2) * 24); out.push({ x: at, y, draw: c => icon(c, RUNE[el], at - 10, Math.round(y - h)) }); });
}

/**
 * The marks of the growing town: over a building site the rune of the spell it waits for, with a stone for each
 * course up; over a wild patch near the mage the rune that clears it; over a hut or the town's plans near him how far the
 * town is to its next level; over a finished building near him the runes that wake it; and a note over the load on the square, and over the
 * travellers while they wait to hear who builds first.
 */
function growthMarks(world: World): Mark[] {
  const t = world.town, out: Mark[] = [], here = world.mage.area, m = world.mage;
  if (!t.growing || (here !== 'town' && here !== 'hill') || world.defense.night) return out;
  const bob = Math.round(Math.sin(world.step / 14) * 1.5), near = (p: { x: number; y: number }, d: number): boolean => Math.hypot(p.x - m.x, p.y - m.y) < d;
  if (here === 'hill') {
    const seen = new Set<string>();
    for (const p of areaHere(world).props) {
      const patch = patchOf(p.id);
      if (patch === null || seen.has(patch) || !near(p, NEAR_PATCH)) continue;
      seen.add(patch);
      const want = wants(world, p.id);
      if (want) runes(out, [want.element], p.x, p.y, 58 - bob);
    }
    return out;
  }
  for (const p of areaHere(world).props) {
    if (p.use === STONES_USE || (p.use === TRAVELLER_USE && travellersAsk(world))) { const h = p.use === STONES_USE ? 56 : 74; out.push({ x: p.x, y: p.y, draw: c => icon(c, 'marker_request', p.x - 9, p.y - h + bob) }); continue; }
    const want = wants(world, p.id);
    if (want) {
      runes(out, [want.element], p.x, p.y + 24, 106 - bob);
      // a stone for each course that is up, and the ones to come faint
      out.push({ x: p.x, y: p.y + 24, draw: c => pips(c, 'icon_stone', p.x, p.y + 24 - 80, want.element === 'wind' ? COURSES : want.done, COURSES) });
      continue;
    }
    if (!near(p, NEAR_HOME)) continue;
    if (p.use === TOWN_PLANS_USE || t.homes[p.id]?.look === 'hut') { out.push({ x: p.x, y: p.y, draw: c => levelMark(c, world, p.x, p.y - (p.use === TOWN_PLANS_USE ? 78 : 86)) }); continue; }
    const boon = boonOf(world, p.id);
    if (!boon || boonOn(world, boon.id)) continue;
    const next = boon.id === 'bath' ? (t.pool === 'dry' ? ['water' as const] : t.pool === 'full' ? ['fire' as const] : []) : boon.id === 'way' ? boon.wakes.filter(e => e !== t.way) : boon.wakes;
    runes(out, next, p.x, p.y, (boon.id === 'bath' ? 60 : 86) - bob);
  }
  return out;
}

/** `done` icons and the rest of `of` faint, on a small sheet centred on x with its top at y. */
function pips(c: Parameters<typeof sprite>[0], name: string, x: number, y: number, done: number, of: number): void {
  const step = 17, w = of * step + 9, left = Math.round(x - w / 2);
  panel(c, 'panel_parchment_flat', { x: left, y, w, h: 24 });
  for (let i = 0; i < of; i++) {
    c.globalAlpha = i < done ? 1 : 0.4;
    icon(c, name, left + 5 + i * step, y + 4);
  }
  c.globalAlpha = 1;
}

/** What a newcomer says when spoken to: while the other builds first, while their own building goes up, and once it stands. */
function newcomerLine(world: World, who: string): string {
  // (both still waiting, and the stones went to a home)
  if (Object.values(world.town.newcomers).every(s => s.look === 'waiting')) return line('growth.travellers.wait');
  const look = world.town.newcomers[who]?.look;
  return line(`growth.${who}.${look === 'stone' ? 'home' : look === 'laid' ? 'site' : 'next'}`);
}
