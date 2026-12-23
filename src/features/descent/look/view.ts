// What the way down shows from frame to frame (../rules/descent.ts): the spire's light on the seal and the air out of the old
// stair, the light of the stones in the dark rooms, the answer to a spell of the wrong shape, and what moves as a whole when a trial
// gives way: a slab going up into its lintel, the blocks of the bridge, the roots sinking in, the stones that dam the stream. The World
// says how things stand; this holds only what is showing, and is not saved.
import { TILE, type Prop } from '../../../game/area';
import { spellRow } from '../../../game/data/spells';
import type { GameEvent } from '../../../game/events';
import { areaHere } from '../../../game/here';
import type { World } from '../../../game/world';
import { answerMark, TOLD, type Part } from '../../../scenes/answerMark';
import type { HdView } from '../../../scenes/hdView';
import type { ParticleFx } from '../../../scenes/particleFx';
import type { Mark } from '../../../scenes/requestView';
import { icon } from '../../../scenes/ui';
import type { FeatureView } from '../../kinds';
import { isSolved, waveShown, wayShines } from '../rules/reading';
import { CAMP, CAMP_AT, campDoor, CROWD_MIDDLE, GALLERY, GALLERY_STONES, SMALL_STONES, STONES_ROOM, STREAM_AT, TRIAL_AT } from '../rules/rooms';
import type { Element } from '../rules/tables';

/** The slab inside its frame, on the pictures of the doors: where it is, and the steps it takes to go up. */
const SLAB = { x: 22, y: 15, w: 46, h: 59 }, SLAB_UP = 80;
/** The bridge's blocks: how many, how high each is on the picture, the steps from one to the next, and how it drops in. */
const BLOCKS = 7, BLOCK_H = 16, APART = 9, FALL = { h: 26, steps: 8 };
/** Steps the roots take to sink in, and the stones over the stream to come down. */
const WITHER = 70, DROP = { steps: 16, h: 90, apart: 8 };

/** The camera's look at the gallery's stones: steps to get there, until when it stays, and when it is back. */
const LOOK = { there: 20, stay: 62, back: 90 }, STONES_MID = { x: 11 * TILE, y: 5 * TILE };

const BURN = { fire: 'stone-burn-fire', water: 'stone-burn-water', earth: 'stone-burn-earth', wind: 'stone-burn-wind' } as const satisfies Record<Element, string>;
const GLOW: Record<Element, readonly [number, number, number]> = { fire: [1.3, 0.6, 0.25], water: [0.35, 0.8, 1.3], earth: [0.5, 1.1, 0.4], wind: [0.9, 1.1, 1.2] };

export class DescentView implements FeatureView {
  /** The answer over the mage's head. */
  private told: { part: Part; t: number } | null = null;
  /** Steps since the gallery's stones last changed, while the camera looks at them. */
  private look: number | null = null;
  /** What is moving, by the prop that shows it, and for how many steps. */
  private moving = new Map<string, number>();

  clear(): void { this.told = null; this.moving.clear(); this.look = null; }
  takeMemory(): null { return null; }

  onEvents(events: readonly GameEvent[], _parts: ParticleFx, world: World): void {
    for (const e of events) {
      if (e.type === 'trial-struck') this.told = { part: { icon: `shape_${spellRow(e.cast).shape.kind}`, right: false }, t: 0 };
      // the right shape, only not from the middle
      else if (e.type === 'stones-rang') this.told = { part: { icon: 'shape_ring', right: true }, t: 0 };
      else if (e.type === 'trial-solved') {
        this.told = null;
        if (e.trial === 'gap') this.moving.set('bridge', 0);
        else if (e.trial === 'roots') this.moving.set('roots', 0);
        else if (e.trial === 'stream') { this.moving.set('dam-1', 0); this.moving.set('dam-2', 0); }
      } else if (e.type === 'wave-near') this.look = 0;
      else if (e.type === 'slab-opened') {
        const door = areaHere(world).props.find(p => p.sprite === 'props/stone-door-open.png' && p.x === e.x && p.y === e.y);
        if (door) this.moving.set(door.id, 0);
      }
    }
  }

  /** Up to the stones as they change, and back to the mage before the wave is on him. */
  gaze(): { x: number; y: number; k: number } | null {
    const t = this.look;
    return t === null ? null : { ...STONES_MID, k: 0.45 * ease(t < LOOK.stay ? t / LOOK.there : 1 - (t - LOOK.stay) / (LOOK.back - LOOK.stay)) };
  }

  step(world: World, parts: ParticleFx): void {
    if (this.look !== null && ++this.look >= LOOK.back) this.look = null;
    if (this.told && ++this.told.t >= TOLD) this.told = null;
    const m = world.mage, here = areaHere(world);
    for (const [id, t] of this.moving) {
      const p = here.props.find(q => q.id === id), next = t + 1;
      if (p && id === 'bridge' && next >= FALL.steps && (next - FALL.steps) % APART === 0) parts.burst('block-lands', p.x, p.y - 8 - ((next - FALL.steps) / APART) * BLOCK_H);
      if (p && id.startsWith('dam') && next === DROP.steps + (id === 'dam-1' ? 0 : DROP.apart)) parts.burst('dam-lands', p.x, p.y);
      if (next >= lasts(id)) this.moving.delete(id); else this.moving.set(id, next);
    }
    for (const id of ['old-way', 'old-hatch']) {
      const p = here.props.find(q => q.id === id);
      if (!p) continue;
      const name = wayShines(world) ? 'way-light' : 'stair-breath';
      parts.hold(`way:${id}:${name}`, name, p.x, p.y);
    }
    if (m.area === STONES_ROOM) this.holdTrials(world, parts);
    const wave = waveShown(world);
    if (m.area === GALLERY && wave && world.descent.wave) GALLERY_STONES.forEach((s, i) => parts.hold(`gallery:${i}:${wave.element}`, BURN[wave.element], s.x, s.y + 1));
  }

  private holdTrials(world: World, parts: ParticleFx): void {
    if (!isSolved(world, 'gap')) parts.hold('trial:orb', 'stone-waits', TRIAL_AT.gap.x, TRIAL_AT.gap.y + 1);
    for (const [i, dx] of [-110, 0, 110].entries()) parts.hold(`trial:mist:${i}`, 'gap-mist', 11 * 32 + dx, 34.2 * 32);
    if (!isSolved(world, 'crowd')) SMALL_STONES.forEach((s, i) => parts.hold(`trial:small:${i}`, 'stone-waits', CROWD_MIDDLE.x + s.x, CROWD_MIDDLE.y + s.y + 1));
    if (!isSolved(world, 'stream')) STREAM_AT.forEach((s, i) => parts.hold(`trial:stream:${i}`, 'stream-runs', s.x, s.y));
  }

  /** The answer to a spell, and a note over the lift while there is something under the mine to go and see. */
  marks(world: World): readonly Mark[] {
    const out: Mark[] = this.told ? [answerMark(world, [this.told.part], this.told.t)] : [];
    if (world.mage.area === 'mountain' && wayShines(world)) {
      const p = areaHere(world).props.find(q => q.id === 'mine-lift'), bob = Math.round(Math.sin(world.step / 14) * 1.5);
      if (p) out.push({ x: p.x, y: p.y, draw: c => icon(c, 'marker_request', p.x - 9, p.y - 76 + bob) });
    }
    return out;
  }

  lights(v: HdView, world: World): void {
    const here = areaHere(world), k = 0.94 + 0.06 * Math.sin(world.step * 0.06);
    for (const p of here.props) {
      if (p.id === 'old-way' && wayShines(world)) { v.light(p.x, p.y + 6, 70, 190, 1.5 * k, 1.2 * k, 0.6 * k); v.halo(p.x, p.y, 50, 90, 0.34 * k, 0.27 * k, 0.12 * k); }
      else if (p.id === 'old-way' || p.id === 'old-hatch') v.light(p.x, p.y + 4, 20, 90, 0.5 * k, 0.35 * k, 0.9 * k);
      else if (p.sprite === 'props/hall-brazier.png' && world.mage.area === GALLERY) { v.light(p.x, p.y + 6, 54, 210, 1.15 * k, 0.68 * k, 0.36 * k); v.halo(p.x, p.y - 8, 36, 40, 0.5 * k, 0.26 * k, 0.1 * k); }
    }
    if (world.mage.area === CAMP) {
      // what is left of her magic in the spell she never finished, and the slab's own dull glow
      v.light(CAMP_AT.x, CAMP_AT.y + 10, 56, 200, 0.7 * k, 0.62 * k, 1.05 * k);
      v.light(campDoor.x, campDoor.y + 12, 44, 110, 0.6 * k, 0.25 * k, 0.6 * k);
    }
    if (world.mage.area === STONES_ROOM) {
      const gap = isSolved(world, 'gap') ? 1.5 : 0.85, crowd = isSolved(world, 'crowd') ? 1.3 : 0.6, o = TRIAL_AT.gap;
      v.light(o.x, o.y + 8, 42, 170, 0.6 * gap * k, 0.45 * gap * k, 1.1 * gap * k);
      v.halo(o.x, o.y + 1, 44, 30, 0.22 * gap * k, 0.16 * gap * k, 0.42 * gap * k);
      v.light(CROWD_MIDDLE.x, CROWD_MIDDLE.y, 50, 150, 0.6 * crowd * k, 0.45 * crowd * k, 1.05 * crowd * k);
      // a little daylight finds its way down to what still grows, and the water shines by itself
      v.light(TRIAL_AT.roots.x, TRIAL_AT.roots.y + 26, 60, 140, 0.55, 0.75, 0.4);
      v.light(TRIAL_AT.stream.x, TRIAL_AT.stream.y + 10, 60, 200, 0.4 * k, 0.65 * k, 0.95 * k);
    }
    const wave = waveShown(world);
    if (world.mage.area === GALLERY && wave) {
      const [r, g, b] = GLOW[wave.element], lit = world.descent.wave ? 1 : 0.4;
      for (const s of GALLERY_STONES) { v.light(s.x, s.y + 8, 46, 130, r * lit * k, g * lit * k, b * lit * k); if (world.descent.wave) v.halo(s.x, s.y + 1, 54, 22, 0.5 * r * k, 0.5 * g * k, 0.5 * b * k); }
    }
  }

  busy(p: Prop): boolean { return this.moving.has(p.id); }

  draw(v: HdView, p: Prop, sprite: string): boolean {
    const t = this.moving.get(p.id) ?? 0, x = p.x - p.foot.x, y = p.y - p.foot.y;
    if (sprite === 'props/stone-door-open.png') {
      v.sprite(sprite, x, y, p.y, { shadow: true });
      // the slab goes up behind the lintel: what is left of it below shows
      const up = Math.round(SLAB.h * ease(t / SLAB_UP)), left = SLAB.h - up;
      if (left > 0) v.frame('props/stone-door.png', SLAB.x, SLAB.y + up, SLAB.w, left, x + SLAB.x, y + SLAB.y, p.y + 1, { lift: up });
      return true;
    }
    if (p.id === 'bridge') {
      for (let i = 0; i < BLOCKS; i++) {
        const k = (t - i * APART) / FALL.steps, top = p.h - (i + 1) * BLOCK_H;
        if (k > 0) v.frame(sprite, 0, top, p.w, BLOCK_H, x, y + top, y + top - 4, { lift: Math.round(FALL.h * (1 - Math.min(1, k)) ** 2) });
      }
      return true;
    }
    if (p.id === 'roots') {
      const live = 'props/root-wall.png', down = Math.round(p.h * ease(t / WITHER));
      v.sprite(sprite, x, y, p.y, { shadow: true });
      // what still stands sinks into the floor
      if (down < p.h) v.frame(live, 0, 0, p.w, p.h - down, x, y + down, p.y + 1);
      return true;
    }
    if (p.id.startsWith('dam')) {
      const k = (t - (p.id === 'dam-1' ? 0 : DROP.apart)) / DROP.steps;
      if (k > 0) v.sprite(sprite, x, y, p.y, { shadow: true, lift: Math.round(DROP.h * (1 - Math.min(1, k) ** 2)) });
      return true;
    }
    return false;
  }
}

const ease = (k: number): number => { const c = Math.max(0, Math.min(1, k)); return c * c * (3 - 2 * c); };
/** How many steps each thing that moves takes. */
const lasts = (id: string): number => (id === 'bridge' ? BLOCKS * APART + FALL.steps : id === 'roots' ? WITHER : id.startsWith('dam') ? DROP.steps + DROP.apart + 1 : SLAB_UP);
