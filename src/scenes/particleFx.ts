// The toon particle effects: which recipe plays for what the rules report, where, and how each particle goes on the
// stage. The play scene owns one; like the effect sheets it is looks only, not saved. The spells' (spellRecipes.ts):
//   cast-start  the rune circle and the staff's glow, riding along with the mage until his cast ends
//   spell-cast  the spell's own effect at his feet, his staff or the middle of a spray, turned the way he faces
//   a new shot  its trail, which stays on the shot while it flies
//   shot-burst  where it landed
//   wall-raised its pillars, each held as it stands (`pillars`), wall-banked the sand set round one against the
//               tide, and wall-fell as each comes down
// and the world's (worldRecipes.ts): a `burst` plays once where something happened (a hit, a monster's last breath,
// a defense going off), and a `hold` keeps a steady one going for as long as the scene asks for it each step (the fire
// in a hearth, smoke off a chimney, frost on a slowed monster).
// A light pool in a recipe becomes a real light on the stage, so a fireball lights the ground and walls it passes.
import { DASHED, HEART, PUDDLE, RING, RUNE, STAR, TOON_KINDS, type ToonFx, type ToonKind } from '../engine/toonFx';
import { alive, BANKED, isPillar, pillarSpell, vecOf } from '../game/actors';
import { STEP_HZ } from '../game/clock';
import type { GameEvent } from '../game/events';
import type { World } from '../game/world';
import { look, Particles, type Anchor, type At, type Emitter, type Kind, type Particle } from './particles';
import { pillarLook, recipeFor } from './spellBuilder';
import { stateHere } from '../game/here';
import { CAST, SHOT_H, STAFF } from './spellRecipes';
import { BURSTS, STEADY, type BurstName, type SteadyName } from './worldRecipes';

/** Is a particle of this kind drawn as a solid shape? */
const isToon = (k: Kind): k is ToonKind => TOON_KINDS.some(t => t === k);
/** A light pool's radius on the ground, against the reach of the real light it becomes. */
const LIGHT_REACH = 3.5;

/** Where the stage is, for drawing: its particles, and its lights. */
export interface FxStage { toon: ToonFx; light(x: number, y: number, h: number, radius: number, r: number, g: number, b: number): void }

export class ParticleFx {
  readonly parts = new Particles();
  private seen = new WeakSet<object>();

  /** Drop everything playing (a new area, waking up). */
  clear(): void { this.parts.clear(); }

  /** Play a world effect once at (x, y), `h` above the ground. `flip` turns one that has a direction to face west. */
  burst(name: BurstName, x: number, y: number, h = 0, flip = false, turn = 0): void {
    this.parts.start(BURSTS[name], { hit: { kind: 'fixed', x, y, h } }, (flip ? -1 : 1) * Math.cos(turn), -Math.sin(turn), 0);
  }

  /** Keep a steady world effect going at (x, y), `h` up, while this is called each step; `key` names which one it is. */
  hold(key: string, name: SteadyName, x: number, y: number, h = 0, turn = 0): void {
    this.parts.hold(key, STEADY[name], { x, y, h }, Math.cos(turn), -Math.sin(turn));
  }

  /** Start the effects a step's events call for. */
  onEvents(events: readonly GameEvent[], world: World): void {
    for (const e of events) {
      if (e.type === 'cast-start') {
        if (e.actor !== world.mage.id) continue;
        const v = vecOf(world.mage.dir);
        this.parts.start(CAST, { feet: { kind: 'mage', ahead: 0, side: 0, h: 0 }, staff: { kind: 'mage', ...STAFF } }, v.x, v.y, e.steps / STEP_HZ, true);
      } else if (e.type === 'spell-cast') {
        const recipe = recipeFor(e.spell);
        if (!recipe) continue;
        const v = vecOf(e.dir), feet = { kind: 'fixed', x: e.x, y: e.y, h: 0 } as const;
        const staff: Anchor = { kind: 'fixed', x: e.x + v.x * STAFF.ahead - v.y * STAFF.side, y: e.y + v.y * STAFF.ahead + v.x * STAFF.side, h: STAFF.h };
        const target: Anchor = e.at ? { kind: 'fixed', x: e.at.x, y: e.at.y, h: 0 } : feet;
        const now = recipe.fx.filter(f => f.at !== 'shot');
        if (now.length) this.parts.start(now, { feet, staff, target }, v.x, v.y, 0);
      } else if (e.type === 'shot-burst') {
        const recipe = recipeFor(e.spell);
        if (recipe?.hit.length) this.parts.start(recipe.hit, { hit: { kind: 'fixed', x: e.x, y: e.y, h: SHOT_H } }, 1, 0, 0);
      } else if (e.type === 'wall-fell') {
        const fall = pillarLook(e.spell)?.fall;
        if (fall) this.parts.start(fall, { hit: { kind: 'fixed', x: e.x, y: e.y, h: 0 } }, 1, 0, 0);
      } else if (e.type === 'wall-banked') this.burst('bank-set', e.x, e.y);
    }
  }

  /** Hold each standing pillar of a wall spell here for another step: its look is built from the spell's parts (spellBuilder.ts). */
  pillars(world: World): void {
    for (const a of stateHere(world).actors) {
      const look = isPillar(a) && alive(a) ? pillarLook(pillarSpell(a)) : undefined;
      if (!look) continue;
      this.parts.hold(`pillar:${a.id}`, look.stand, { x: a.x, y: a.y, h: 0 });
      // set as a sandbank against the tide: a mound of wet sand at its foot as well
      if (a.state === BANKED) this.hold(`bank:${a.id}`, 'sandbank', a.x, a.y);
    }
  }

  /** One step of the world: new shots get their trails, and everything moves on. */
  step(world: World): void {
    const shots = world.spells.shots;
    for (const s of shots) {
      if (this.seen.has(s)) continue;
      this.seen.add(s);
      const recipe = recipeFor(s.spell), along: Emitter[] = recipe ? recipe.fx.filter(f => f.at === 'shot') : [];
      const l = Math.hypot(s.vx, s.vy) || 1;
      if (along.length) this.parts.start(along, { shot: { kind: 'shot', shot: s, h: SHOT_H } }, s.vx / l, s.vy / l, 0);
    }
    const m = world.mage;
    this.parts.step(1 / STEP_HZ, {
      mage: { x: m.x, y: m.y, casting: m.state === 'cast' },
      shotAt: shot => shots.find(s => s === shot) ?? null,
    });
  }

  /** Put this frame's particles on the stage. */
  draw(stage: FxStage): void {
    for (const p of this.parts.list) drawOne(stage, p);
  }
}

/** Which anchor kinds an effect uses: for tests. */
export const anchorsOf = (fx: readonly Emitter[]): At[] => [...new Set(fx.map(f => f.at))];

// scratch for a turn, so drawing makes nothing new
const q = [0, 0, 0, 1];
/** The turn that takes straight up (0, 0, 1) to the way (x, y, h) points. */
function turnTo(x: number, y: number, h: number): void {
  const l = Math.hypot(x, y, h);
  if (l < 1e-6) { q[0] = 0; q[1] = 0; q[2] = 0; q[3] = 1; return; }
  const bx = x / l, by = y / l, bz = h / l, w = 1 + bz;
  if (w < 1e-6) { q[0] = 1; q[1] = 0; q[2] = 0; q[3] = 0; return; }
  // cross((0,0,1), b) = (-by, bx, 0)
  const n = Math.hypot(-by, bx, 0, w);
  q[0] = -by / n; q[1] = bx / n; q[2] = 0; q[3] = w / n;
}
/** A turn of `angle` about the axis (x, y, z) (a unit vector). */
function turnAbout(x: number, y: number, z: number, angle: number): void {
  const s = Math.sin(angle / 2);
  q[0] = x * s; q[1] = y * s; q[2] = z * s; q[3] = Math.cos(angle / 2);
}

function drawOne(stage: FxStage, p: Particle): void {
  const lk = look(p), toon = stage.toon;
  if (p.kind === 'light') {
    // a pool of light is a real light: it lights what is round it
    const k = lk.a * 0.8;
    if (k > 0.02) stage.light(p.x, p.y, p.h + 8, lk.radius * LIGHT_REACH, lk.r * k, lk.g * k, lk.b * k);
    return;
  }
  if (p.kind === 'dome') {
    if (lk.a > 0.02) toon.dome(p.x, p.y, Math.max(0, p.h), lk.radius, lk.r, lk.g, lk.b, lk.a, p.glow, p.age);
    return;
  }
  if (p.kind === 'ring' || p.kind === 'disc') {
    const puddle = p.kind === 'disc';
    // a puddle dries up by shrinking: toon shapes do not fade
    toon.onGround(puddle ? PUDDLE : p.dashed ? DASHED : RING, p.x, p.y, Math.max(0, p.h) + 0.6, lk.radius * (puddle ? Math.min(1, lk.a * 1.5) : 1), lk.thick, p.rot,
      lk.r, lk.g, lk.b, puddle ? 1 : lk.a, p.glow, p.upright ? p.play.cos : 0, p.upright ? p.play.sin : 0);
    return;
  }
  if (p.tr) drawTrail(toon, p, lk.r, lk.g, lk.b, lk.a);
  if (p.kind === 'streak') return;
  // see-through puffs (mist, a light haze) are flat and uninked
  if (p.kind === 'puff' && p.a < 0.75) {
    if (lk.a > 0.02) toon.flat(0, p.x, p.y, p.h, p.vx, p.vy, p.vh, lk.size * 1.1, p.rot, 0, lk.r, lk.g, lk.b, lk.a * 0.8, p.glow);
    return;
  }
  if (!isToon(p.kind)) {
    // a heart stands upright and only rocks a little; a star or rune turns as it pleases
    const shape = p.kind === 'rune' ? RUNE + p.glyph : p.kind === 'heart' ? HEART : STAR, rot = p.kind === 'heart' ? Math.sin(p.rot) * 0.3 : p.rot;
    if (lk.a > 0.5 && lk.size > 0.5) toon.flat(shape, p.x, p.y, p.h, p.vx, p.vy, p.vh, lk.size, rot, p.stretch, lk.r, lk.g, lk.b, 1, p.glow);
    return;
  }
  // toon shapes do not fade: they shrink away
  const s = lk.size * 0.5 * (p.fade === 'none' ? 1 : Math.min(1, lk.a * 1.3)) * (p.kind === 'puff' ? 0.85 : 1);
  if (s < 0.25) return;
  let sx = s, sy = s, sz = s;
  if (p.kind === 'drop') { turnTo(p.vx, p.vy, p.vh); const st = Math.min(3, 1 + Math.hypot(p.vx, p.vy, p.vh) * 0.006 * (p.stretch || 1)); sx = sy = s * 0.75; sz = s * st; }
  else if (p.kind === 'leaf') { turnAbout(p.ax, p.ay, p.az, p.rot); sx = s * 1.1; sy = s * 0.5; sz = s * 0.22; }
  else if (p.kind === 'spark' && p.stretch) { turnTo(p.vx, p.vy, p.vh); sx = sy = s * 0.6; sz = s * 2; }
  // a flame stands up, leaning a little the way it drifts, and flickers taller and shorter
  else if (p.kind === 'flame') { turnTo(p.vx * 0.25, p.vy * 0.25, 30); sx = sy = s * 0.8; sz = s * (1 + 0.15 * Math.sin(p.age * 30 + p.rot * 5)); }
  else turnAbout(p.ax, p.ay, p.az, p.rot + (p.kind === 'puff' ? 0 : p.age * 2));
  toon.mesh(p.kind, p.x, p.y, p.h, q[0] ?? 0, q[1] ?? 0, q[2] ?? 0, q[3] ?? 1, sx, sy, sz, lk.r, lk.g, lk.b, p.glow);
}

/** A trail as segments, thin and faint at its tail, full at its head. */
function drawTrail(toon: ToonFx, p: Particle, r: number, g: number, b: number, a: number): void {
  const tr = p.tr;
  if (!tr || tr.length < 2) return;
  const n = tr.length;
  for (let i = 1; i < n; i++) {
    const from = tr[i - 1], to = tr[i];
    if (!from || !to) continue;
    const fa = (i - 1) / (n - 1), fb = i / (n - 1), dim = 0.75 + 0.25 * fa;
    toon.trail(from[0], from[1], from[2], to[0], to[1], to[2], p.w0 * (0.25 + 0.75 * fa), p.w0 * (0.25 + 0.75 * fb), r * dim, g * dim, b * dim, a * fa, r, g, b, a * fb, p.glow);
  }
}
