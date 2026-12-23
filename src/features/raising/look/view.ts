// How the tower rises (../rules/raise.ts). The World says how many floors stand and how many layers of the next are done;
// this draws the tower between two of its looks, out of the models of both: the workshop's walls go up under the ruin's
// mended roof, which rides on them, and the top floor's spire comes up out of the battlements. It also holds what burns
// on a lit rune stone, sends its light up to the spire, holds the light that burns there and sweeps its beam over the
// country at night, and draws the marks over the stones and the plans. Looks only: the play scene owns one, and it
// is not saved.
import type { Model } from '../../../engine/modelFile';
import type { Prop } from '../../../game/area';
import { TOWER_DOOR } from '../../../game/areas/hill';
import { ROOF_RIDE, roofShift } from '../../../game/areas/floors';
import type { GameEvent } from '../../../game/events';
import type { Tier } from '../../../game/hitFeel';
import type { World } from '../../../game/world';
import { modelFor, type V } from '../../../scenes/hdModels';
import { nightOf, type HdView } from '../../../scenes/hdView';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import type { SoundName } from '../../../scenes/sound';
import { icon } from '../../../scenes/ui';
import type { FeatureView, Hands } from '../../kinds';
import { canStock } from '../rules/needs';
import { asks, awake, isLit, lightLeft } from '../rules/reading';
import { stoneAt } from '../rules/stands';
import { PLANS_USE, STONES, type Element } from '../rules/tables';
import { PlansOverlay } from './plans';
import { areaW } from '../../../game/area';
import { areaHere } from '../../../game/here';
import { outdoors } from '../../../game/sky';

/** Steps a layer takes to come up. */
const RISE = 96;
/** While it does, the camera looks up at the tower: steps to get there, until when it stays, and when it is back on the mage. */
const LOOK = { there: 26, stay: 112, back: 146 }, LOOK_UP = { there: 40, stay: 170, back: 214 };
/** The tip of the finished tower's spire, and the steps a stone's light takes up to it. */
const TIP = { x: TOWER_DOOR.x, y: TOWER_DOOR.y - 25, h: 319 }, CLIMB = 84;
/** The spire's beam: how far away its light stands from the middle of any area but the tower's hill (map pixels, up the map), the steps of one sweep and back, and how far it turns to each side. */
const BEAM = { away: 1500, turn: 60 * 34, wide: 0.5 };
/** What it looks at: the middle of the tower's upper half, whatever stands of it. */
const TOP = { x: TOWER_DOOR.x, y: TOWER_DOOR.y - 160 }, SPIRE = { x: TOWER_DOOR.x, y: TOWER_DOOR.y - 350, past: 150 };
/** Heights on the tower's models (art-src/models/growth.ts): the top of the mended wall, and of the open tower's under its battlements. */
const MENDED = 130, SHAFT = 182;
/** How far over the mended wall its roof hangs before it comes down on it. */
const DROP = 70;
const RUNE: Record<Element, string> = { fire: 'rune_ember_20', water: 'rune_tide_20', earth: 'rune_root_20', wind: 'rune_gale_20' };
const BURN = { fire: 'stone-burn-fire', water: 'stone-burn-water', earth: 'stone-burn-earth', wind: 'stone-burn-wind' } as const;
const CLIMBS = { fire: 'stone-climb-fire', water: 'stone-climb-water', earth: 'stone-climb-earth', wind: 'stone-climb-wind' } as const;
const GLOW: Record<Element, readonly [number, number, number]> = { fire: [1.3, 0.6, 0.25], water: [0.35, 0.8, 1.3], earth: [0.5, 1.1, 0.4], wind: [0.9, 1.1, 1.2] };
const BAR: Record<Element, string> = { fire: '#f26b3a', water: '#5ab6e8', earth: '#6fc45a', wind: '#e4f4f6' };

const parts = new WeakMap<Model, Map<string, Model>>();
/** A model's faces that pass a test on their lowest and highest point, kept by `name`. */
function part(m: Model, name: string, keep: (low: number, high: number) => boolean): Model {
  let byName = parts.get(m);
  if (!byName) { byName = new Map(); parts.set(m, byName); }
  let out = byName.get(name);
  if (!out) { out = { ...m, windows: [], faces: m.faces.filter(f => { const hs = f.p.map(q => q[2]); return keep(Math.min(...hs), Math.max(...hs)); }) }; byName.set(name, out); }
  return out;
}
/** The walls of a round tower below its roof or battlements, with the step at the door. */
const wallsOf = (m: Model): Model => part(m, 'walls', low => low < 100);
/** Everything above them. */
const crownOf = (m: Model): Model => part(m, 'crown', low => low >= 100);
/** The finished tower's spire. */
const spireOf = (m: Model): Model => part(m, 'spire', low => low >= 205);

/** Slow to start, quick through the middle, and settling at the end: something very heavy. */
const heave = (k: number): number => k * k * (3 - 2 * k);
const up = (h: number, shake = 0) => (q: V): V => [q[0] + shake, q[1], q[2] + h];

export class RaisingView implements FeatureView {
  /** The layer coming up now, and what stood before it: floors and layers. */
  private move: { t: number; up: number; layers: number } | null = null;
  private now = { ruined: false, up: 3, layers: 0 };
  private thuds = 0;
  /** Steps since the camera began to look up, or null; and whether it is at the spire's tip, as its light catches. */
  private look: number | null = null;
  private atSpire = false;
  /** The stones' lights on their way up to the spire, and whether they are to light it. */
  private climbs: Array<{ t: number; stone: number; el: Element; lights: boolean }> = [];
  /** Lights that have reached it since this was last asked: the first of all, or one more for the shield. */
  private caught: 'lit' | 'fed' | null = null;

  clear(): void { this.move = null; this.look = null; this.climbs = []; }
  takeMemory(): null { return null; }

  onEvents(events: readonly GameEvent[], _parts: ParticleFx, world: World): void {
    // (its events come after the World has changed: before the last layer of a floor there was one floor less)
    for (const e of events) if (e.type === 'layer-raised') { this.move = { t: 0, up: e.layer === e.of ? world.floors.up - 1 : world.floors.up, layers: e.layer - 1 }; this.look = 0; this.atSpire = false; }
    for (const e of events) {
      if (e.type === 'stone-charged') this.climbs.push({ t: 0, stone: e.stone, el: e.element, lights: false });
      else if (e.type === 'spire-lit') { STONES.forEach((_, i) => this.climbs.push({ t: 0, stone: i, el: asks(world, i), lights: true })); this.look = 0; this.atSpire = true; }
    }
    this.read(world);
  }

  step(world: World, fx: ParticleFx): void {
    this.read(world);
    if (this.move && ++this.move.t >= RISE) { this.move = null; this.thuds++; }
    if (this.look !== null && ++this.look >= (this.atSpire ? LOOK_UP : LOOK).back) this.look = null;
    if (world.mage.area !== 'hill') return;
    for (const c of this.climbs) {
      const from = stoneAt(c.stone), k = heave(Math.min(1, ++c.t / CLIMB)), bow = Math.sin(Math.PI * k) * 26 * Math.sign(from.x - TIP.x);
      if (c.t < CLIMB) { fx.hold(`climb:${c.stone}`, CLIMBS[c.el], from.x + (TIP.x - from.x) * k + bow, from.y + (TIP.y - from.y) * k, 52 + (TIP.h - 52) * k); continue; }
      if (!c.lights) { fx.burst('spire-feed', TIP.x, TIP.y, TIP.h); this.caught ??= 'fed'; }
      else if (this.caught !== 'lit') { fx.burst('spire-catch', TIP.x, TIP.y, TIP.h); this.caught = 'lit'; }
    }
    this.climbs = this.climbs.filter(c => c.t < CLIMB);
    if (this.shining(world)) fx.hold('spire', 'spire-light', TIP.x, TIP.y, TIP.h);
    if (world.defense.over && world.floors.light) return; // the stones are gone from the hill
    STONES.forEach((_, i) => { if (isLit(world, i)) { const p = stoneAt(i), el = asks(world, i); fx.hold(`stone:${i}:${el}`, BURN[el], p.x, p.y + 1); } });
  }
  /** The light burns on the spire, and has got there. */
  private shining(world: World): boolean { return world.floors.light && !this.climbs.some(c => c.lights); }
  private read(world: World): void { const { ruined, up: n, layers } = world.floors; this.now = { ruined, up: n, layers }; }

  gaze(): { x: number; y: number; k: number; past?: number } | null {
    const t = this.look, l = this.atSpire ? LOOK_UP : LOOK;
    if (t === null) return null;
    return { ...(this.atSpire ? SPIRE : TOP), k: heave(t < l.there ? t / l.there : t < l.stay ? 1 : 1 - (t - l.stay) / (l.back - l.stay)) };
  }

  takeThud(): { tier: Tier; sound: SoundName } | null {
    const n = this.thuds;
    this.thuds = 0;
    const caught = this.caught;
    this.caught = null;
    return n > 0 ? { tier: 3, sound: 'tower-land' } : caught === 'lit' ? { tier: 2, sound: 'spire-catch' } : caught ? { tier: 0, sound: 'spire-feed' } : null;
  }

  used(world: World, use: string, _prop: string, hands: Hands): void {
    if (use === PLANS_USE) hands.open(new PlansOverlay(world, hands.ask));
  }

  marks(world: World): readonly Mark[] { return raisingMarks(world); }

  lights(v: HdView, world: World): void {
    if (this.shining(world)) shine(v, world);
    if (world.mage.area !== 'hill' || (world.defense.over && world.floors.light)) return;
    STONES.forEach((_, i) => {
      if (!isLit(world, i)) return;
      const p = stoneAt(i), [r, g, b] = GLOW[asks(world, i)], k = (0.55 + 0.45 * lightLeft(world, i)) * (0.93 + 0.07 * Math.sin(world.step * 0.2 + i));
      v.light(p.x, p.y + 8, 46, 130, r * k, g * k, b * k);
      v.halo(p.x, p.y + 1, 54, 22, 0.5 * r * k, 0.5 * g * k, 0.5 * b * k);
    });
  }

  /** The tower is drawn here while it moves, and for as long as it stands between two looks. */
  busy(p: Prop): boolean { return p.id === 'tower' && this.now.ruined && (this.move !== null || this.now.layers > 0); }

  draw(v: HdView, p: Prop): boolean {
    const look = (name: string): { path: string; model: Model } | null => { const path = `props/${name}.png`, model = modelFor(path, p.id); return model ? { path, model } : null; };
    const mended = look('tower-mended'), open = look('tower-open'), whole = look('tower');
    if (!mended || !open || !whole) return false;
    const m = this.move, k = m ? heave(m.t / RISE) : 1, shake = m ? Math.sin(m.t * 1.7) * (1 - m.t / RISE) * 1.4 : 0;
    // where it was, and how far it has come toward where it is
    const from = m ?? { up: this.now.up, layers: this.now.layers - 1 };
    if (p.solid) v.contact(p.x - p.solid.halfW - 4, p.y - p.solid.up - 3, p.x + p.solid.halfW + 4, p.y + p.solid.down + 6);
    const put = (l: { path: string }, model: Model, turn?: (q: V) => V, fade?: number): void => { v.model(l.path, p.x, p.y, model, { ...(turn ? { turn } : {}), ...(fade ? { fade } : {}) }); };
    if (from.up === 0) {
      // the ruin's wall grows whole, and a roof comes down on it
      const grown = 0.62 + 0.38 * Math.min(1, k * 1.5), roof = Math.min(1, m ? m.t / RISE : 1);
      put(mended, wallsOf(mended.model), q => [q[0] + shake, q[1], q[2] * grown]);
      put(mended, crownOf(mended.model), up(DROP * (1 - roof * roof * roof)), Math.max(0, 1 - roof * 3));
      return true;
    }
    if (from.up === 1) {
      const ride = roofShift(1, from.layers) + ROOF_RIDE * k, last = m !== null && this.now.up > 1;
      // the new wall is drawn from the finished one's stones, squeezed to the height it has come to
      const high = MENDED + ride, wall = wallsOf(open.model);
      put(open, wall, q => [q[0] + shake * (q[2] / SHAFT), q[1], q[2] * high / SHAFT]);
      if (last) put(open, crownOf(open.model), up(high - SHAFT, shake));
      // (its roof has had its day once the battlements are there: it goes as they come)
      put(mended, crownOf(mended.model), up(ride, shake), last ? Math.min(1, k * 1.6) : 0);
      return true;
    }
    // the open tower stands, and its spire comes up from inside it
    const start = from.layers === 0 ? -SPIRE_HIDDEN : roofShift(2, from.layers), end = this.now.up > 2 ? 0 : roofShift(2, from.layers + 1);
    put(open, open.model);
    put(whole, spireOf(whole.model), up(start + (end - start) * k, shake));
    return true;
  }
}
/** How far down the spire waits, out of sight under the battlements' floor, before its first layer. */
const SPIRE_HIDDEN = 112;

/**
 * The light on the spire. On its hill it stands on the tower's tip and lights the ground round it; and after dark, in every
 * area under the sky, its beam comes over the ground from far off, turning slowly from side to side: three pools of
 * light in a line from where it stands, so wherever the mage is he sees it go by.
 */
function shine(v: HdView, world: World): void {
  const m = world.mage, hill = m.area === 'hill', night = nightOf(world.time.minutes);
  if (hill) {
    const k = 0.35 + 0.65 * night;
    v.halo(TIP.x, TIP.y, TIP.h, 120, 0.55 * k, 0.46 * k, 0.26 * k);
    v.light(TIP.x, TIP.y + 110, 150, 330, 0.7 * k, 0.6 * k, 0.36 * k);
  }
  if (night < 0.25 || !outdoors(m.area)) return;
  const area = areaHere(world), from = hill ? { x: TIP.x, y: TIP.y } : { x: areaW(area) / 2, y: -BEAM.away };
  // on its own hill the beam goes all the way round; anywhere else it swings to and fro over the place
  const turn = world.step / BEAM.turn * Math.PI * 2, a = hill ? turn : Math.sin(turn) * BEAM.wide;
  const d = Math.max(150, Math.hypot(m.x - from.x, m.y - from.y)), k = 1.1 * night;
  for (const off of [-120, 0, 120]) {
    const r = d + off;
    if (r > 60) v.light(from.x + Math.sin(a) * r, from.y + Math.cos(a) * r, 60, 170, 1 * k, 0.86 * k, 0.55 * k);
  }
}

/** How near the mage must be to the tower for the marks round it to show. */
const NEAR = 420;

/** The marks: over each stone the rune it asks for, with what is left of its light while it burns; and a note over the plans once he has all they ask for. */
function raisingMarks(world: World): Mark[] {
  const m = world.mage, out: Mark[] = [];
  if (m.area !== 'hill') return out;
  const bob = Math.round(Math.sin(world.step / 14) * 1.5);
  if (canStock(world)) {
    const p = areaHere(world).props.find(q => q.use === PLANS_USE);
    if (p) out.push({ x: p.x, y: p.y, draw: c => icon(c, 'marker_request', p.x - 9, p.y - 72 + bob) });
  }
  if (!awake(world)) return out;
  STONES.forEach((_, i) => {
    const p = stoneAt(i);
    if (Math.hypot(p.x - m.x, p.y - m.y) > NEAR) return;
    const el = asks(world, i), left = lightLeft(world, i);
    out.push({ x: p.x, y: p.y, draw: c => {
      if (left <= 0) { icon(c, RUNE[el], p.x - 10, p.y - 82 + bob); return; }
      // a lit one asks for nothing more: only how long it will last, and a charged one lasts until the raid
      if (world.floors.light) return;
      c.fillStyle = '#2a2230'; c.fillRect(p.x - 14, p.y - 78, 28, 6);
      c.fillStyle = BAR[el]; c.fillRect(p.x - 13, p.y - 77, Math.max(1, Math.round(26 * left)), 4);
    } });
  });
  return out;
}
