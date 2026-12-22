// The particles the toon effects are made of (the spells', and the world's: hits, smoke, fires, drips): where each one is, how it moves and what it looks like as it ages.
// Looks only, like the effect sheets: the play scene owns the list, nothing here is saved or read by the rules, and
// it draws from its own random numbers, never the World's. Plain numbers and no drawing, so it runs in Node for tests.
//
// An effect is a `Play`: a few emitters (spellRecipes.ts, worldRecipes.ts) that start at set times and put out particles
// at one of the play's anchors (the caster's feet, his staff, the middle of a spray, a shot in flight, where a shot
// landed, where something happened). A steady effect (a fire, a chimney's smoke) is `hold`: it plays for as long as
// something asks for it, frame after frame, and stops soon after they stop asking. Places
// are map pixels: x east, y south, h up. Recipes are written for a caster facing east; a play turns them to its
// facing. A particle may stay on its anchor (`follow`), ride along as the anchor moves (`carry`), or fly free.

/** What a particle is drawn as: a solid toon shape, a flat star, rune or heart, a trail with no head, or something on the ground. */
export type Kind = 'spark' | 'ember' | 'core' | 'puff' | 'drop' | 'grain' | 'rock' | 'leaf' | 'plus' | 'flame' | 'star' | 'rune' | 'heart' | 'streak' | 'ring' | 'light' | 'disc' | 'dome';
/** Where an emitter puts out its particles. */
export type At = 'feet' | 'staff' | 'target' | 'shot' | 'hit';
/** A number, or a range to pick one from. */
export type Range = number | readonly [number, number];
type V3 = readonly [number, number, number];

/** Colour ramps from the game's Inkwell palette, each from the first colour a particle shows to its last. */
const RAMPS = {
  fire: ['#fff6e6', '#ffe37a', '#ffb04a', '#f26b3a', '#c8352f', '#7a1f2b'],
  smoke: ['#8a7690', '#54435a', '#2a2230'],
  water: ['#fff6e6', '#5ab6e8', '#2f6fc0', '#1e3a6a'],
  cloud: ['#fff6e6', '#c9bcc4', '#8a7690'],
  steam: ['#ffffff', '#fff6e6', '#c9bcc4'],
  green: ['#fff6e6', '#c6ea7a', '#6fc45a', '#2f8a4a', '#1f4a3a'],
  leaf: ['#c6ea7a', '#6fc45a', '#2f8a4a'],
  earth: ['#f3cfa0', '#dd9a55', '#a8642f', '#6a3d1f'],
  sand: ['#f3cfa0', '#dd9a55', '#a8642f'],
  wind: ['#ffffff', '#e4f4f6', '#b8dce4'],
  magic: ['#ffffff', '#bfe8ff', '#5ab6e8', '#2f6fc0', '#1e3a6a'],
  magma: ['#ffe37a', '#ffb04a', '#f26b3a', '#c8352f', '#7a1f2b', '#3a2226'],
  crust: ['#54435a', '#3a2e3a', '#2a2230'],
  heal: ['#ffffff', '#c6ea7a', '#6fc45a', '#2f8a4a'],
  gold: ['#fff6e6', '#ffe37a', '#ffb04a', '#c8352f'],
  love: ['#ffd6dc', '#f2708a', '#c8352f'],
} as const;
export type RampName = keyof typeof RAMPS;
type Rgb = readonly [number, number, number];
const hexRgb = (h: string): Rgb => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
const RGB: Record<RampName, Rgb[]> = {
  fire: RAMPS.fire.map(hexRgb), smoke: RAMPS.smoke.map(hexRgb), water: RAMPS.water.map(hexRgb), cloud: RAMPS.cloud.map(hexRgb),
  steam: RAMPS.steam.map(hexRgb), green: RAMPS.green.map(hexRgb), leaf: RAMPS.leaf.map(hexRgb), earth: RAMPS.earth.map(hexRgb),
  sand: RAMPS.sand.map(hexRgb), wind: RAMPS.wind.map(hexRgb), magic: RAMPS.magic.map(hexRgb), magma: RAMPS.magma.map(hexRgb),
  crust: RAMPS.crust.map(hexRgb), heal: RAMPS.heal.map(hexRgb), gold: RAMPS.gold.map(hexRgb), love: RAMPS.love.map(hexRgb),
};

/**
 * One emitter of a recipe. It starts `t` seconds into its play and puts out `n` particles at once, or `rate` a second
 * for `dur` seconds ('charge': for as long as the cast charges). The rest says where they start (`shape` round the
 * anchor, moved by `off`, `hJ` higher), how they move (a velocity along `dir` at `speed`, `spread` at random, `radial`
 * out from the middle, `up`; or circling it with `swirl`, winding up a `coil`, or a `helix` along their way; then
 * `grav`, `drag`, and what the `floor` does to them), how long they live, and how they look (`size` from birth to
 * death, a colour `ramp`, `glow`, alpha `a`, how they `fade`, `spin`, `stretch` along their way, a `trail`). Rings,
 * light pools, puddles and domes grow from radius `r[0]` to `r[1]` (over `grow` seconds, else their life); a dome's `stretch` makes it that share
 * taller than half a ball.
 */
export interface Emitter {
  at: At; t?: number; n?: number; rate?: number; dur?: number | 'charge';
  kind: Kind;
  shape?: { disc?: number; ring?: Range; sphere?: number; arc?: readonly [number, number, number]; box?: V3 };
  off?: V3; hJ?: Range; dir?: V3; speed?: Range; spread?: number; spreadY?: number; spreadH?: number; radial?: Range; up?: Range;
  swirl?: Range; coil?: { r: Range; w: Range }; helix?: { r: Range; w: Range; both?: boolean };
  grav?: number; drag?: number; floor?: 'die' | 'bounce' | 'splash' | 'stop';
  life?: Range | 'charge'; lifeAdd?: number; size?: readonly [number, number]; sj?: number;
  ramp?: RampName; rampFrom?: number; rampTo?: number; glow?: number; a?: number; fade?: 'out' | 'inout' | 'none';
  spin?: Range; stretch?: number; trail?: number; width?: Range;
  follow?: boolean; carry?: boolean;
  /** Starts on the ground under the anchor, not at its height (a ring where a shot lands). */
  ground?: boolean;
  r?: readonly [Range, Range]; thick?: readonly [number, number]; grow?: number; dashed?: boolean;
  splash?: RampName; splashSize?: number;
}

/** Where an anchor is: fixed, at the mage's feet, on the tip of his staff wherever this frame of him holds it, or on a shot in flight. */
export type Anchor =
  | { kind: 'fixed'; x: number; y: number; h: number }
  | { kind: 'mage' }
  | { kind: 'tip' }
  | { kind: 'shot'; shot: object; h: number };
export interface Where { x: number; y: number; h: number }
/** Where the tip of the mage's staff is from his feet: to the screen's right, and up. */
export interface Tip { x: number; h: number }
/** What the plays need to know of the World each step: where the mage is (and if he is still casting, and his staff's tip), and which shots are in flight. */
export interface Scene3 { mage: { x: number; y: number; casting: boolean; tip: Tip }; shotAt(shot: object): { x: number; y: number } | null }

interface Running { e: Emitter; start: number; acc: number; done: boolean }
/** One effect playing: its emitters, its anchors, the way it faces. */
export interface Play {
  anchors: Partial<Record<At, Anchor>>;
  /** The way it faces, as a unit vector on the ground. */
  cos: number; sin: number;
  /** Seconds the cast charges for ('charge' durations and lives). */
  charge: number;
  time: number;
  ems: Running[];
  /** It belongs to a cast that is still charging: it stops, and its carried particles go, if the cast does. */
  cast: boolean;
  /** A held play: seconds left before it stops, unless something asks for it again (`hold`). */
  lease?: number;
  dead: boolean;
}

/** How long a held effect keeps playing after the last time something asked for it, in seconds. */
export const HOLD_LEASE = 0.25;
/** A `dur` for an emitter of a held effect: it puts out particles for as long as the effect is held. */
export const HELD = Infinity;

export interface Particle {
  kind: Kind; play: Play;
  age: number; life: number;
  x: number; y: number; h: number; vx: number; vy: number; vh: number;
  drag: number; grav: number; floor: 'die' | 'bounce' | 'splash' | 'stop'; flat: boolean;
  ramp: Rgb[]; glow: number; a: number; fade: 'out' | 'inout' | 'none';
  s0: number; s1: number; rot: number; spin: number; stretch: number; grow: number;
  /** The axis it tumbles about. */
  ax: number; ay: number; az: number;
  glyph: number;
  splash?: RampName; splashSize: number;
  // rings, light pools and puddles
  r0: number; r1: number; t0: number; t1: number; dashed: boolean;
  // the ways of moving other than flying free
  orb?: { cx: number; cy: number; ang: number; r: number; w: number; dr: number };
  coil?: { x: number; y: number; r: number; ang: number; w: number };
  hx?: { x: number; y: number; h: number; d: number; ang: number; r: number; w: number; c: number; s: number };
  /** Staying on its anchor, at this offset, or riding along as it moves (`carry`). */
  fol?: At; ox: number; oy: number; oh: number; carry?: { at: At; x: number; y: number; h: number };
  tr?: Trail;
}

/** The way a particle has come, as points on it: `n` of them, oldest first, three numbers each (x, y, h) in `at`, which has room for as many as it may keep. */
export interface Trail { readonly at: Float64Array; n: number; /** How wide it is at its head. */ readonly width: number }

/** The particle's head is at (x, y, h) now. A trail only grows as its head moves, so a vine that stops growing keeps its length. */
function lengthen(t: Trail, x: number, y: number, h: number): void {
  const at = t.at;
  let i = t.n * 3;
  if (i && Math.hypot(x - (at[i - 3] ?? 0), y - (at[i - 2] ?? 0), h - (at[i - 1] ?? 0)) <= 0.9) i -= 3;
  else if (i < at.length) t.n++;
  // full: the oldest point goes
  else { at.copyWithin(0, 3); i -= 3; }
  at[i] = x; at[i + 1] = y; at[i + 2] = h;
}

/** What a particle shows at its age: how far through its life it is, its size, colour, alpha, and a ring's radius and band. */
export interface Look { f: number; size: number; r: number; g: number; b: number; a: number; radius: number; thick: number }

const TAU = Math.PI * 2;
const WHITE: Rgb = [1, 1, 1];
const ease = (f: number): number => 1 - (1 - f) * (1 - f);

/** The particles playing, and the plays that put them out. */
export class Particles {
  readonly list: Particle[] = [];
  readonly plays: Play[] = [];
  /** The held plays, by the key they are held with. */
  private held = new Map<string, Play>();
  private seed: number;
  constructor(seed = 1) { this.seed = seed >>> 0 || 1; }

  /** A random number from 0 to 1 (mulberry32): the effects' own, so they never touch the World's. */
  private rnd(): number {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  private between(a: number, b: number): number { return a + this.rnd() * (b - a); }
  private pick(v: Range | undefined): number { return v === undefined ? 0 : typeof v === 'number' ? v : this.between(v[0], v[1]); }

  /** Start an effect: `emitters` at `anchors`, facing (cos, sin). */
  start(emitters: readonly Emitter[], anchors: Partial<Record<At, Anchor>>, cos: number, sin: number, charge: number, cast = false): Play {
    const play: Play = { anchors, cos, sin, charge, time: 0, ems: emitters.map(e => ({ e, start: e.t ?? 0, acc: 0, done: false })), cast, dead: false };
    this.plays.push(play);
    return play;
  }

  /**
   * Keep a steady effect playing at `o` (its 'hit' anchor), for as long as this is called again within HOLD_LEASE
   * seconds: a fire, a chimney's smoke, frost on a slowed monster. `key` tells one held effect from another; calling
   * it again moves the effect to where it is now, and particles that stay on the anchor go with it.
   */
  hold(key: string, emitters: readonly Emitter[], o: Where): Play {
    const old = this.held.get(key);
    if (old && !old.dead) {
      const a = old.anchors.hit;
      if (a && a.kind === 'fixed') { a.x = o.x; a.y = o.y; a.h = o.h; }
      old.lease = HOLD_LEASE;
      return old;
    }
    const play = this.start(emitters, { hit: { kind: 'fixed', x: o.x, y: o.y, h: o.h } }, 1, 0, 0);
    play.lease = HOLD_LEASE;
    this.held.set(key, play);
    return play;
  }

  /** Drop everything. */
  clear(): void { this.list.length = 0; this.plays.length = 0; this.held.clear(); }

  /** Where an anchor of a play is now, or null if it has gone (a shot that landed, a cast that stopped). To be read at once: a fixed one is the anchor itself. */
  private anchor(play: Play, at: At, w: Scene3): Where | null {
    const a = play.anchors[at];
    if (!a) return null;
    if (a.kind === 'fixed') return a;
    if (a.kind === 'mage' || a.kind === 'tip') {
      if (play.cast && !w.mage.casting) return null;
      if (a.kind === 'mage') return { x: w.mage.x, y: w.mage.y, h: 0 };
      // a pixel nearer than he stands, so what plays there is in front of the staff
      return { x: w.mage.x + w.mage.tip.x, y: w.mage.y + 1, h: w.mage.tip.h };
    }
    const p = w.shotAt(a.shot);
    return p ? { x: p.x, y: p.y, h: a.h } : null;
  }

  /** Move everything on by dt seconds. */
  step(dt: number, w: Scene3): void {
    for (let i = this.plays.length - 1; i >= 0; i--) {
      const play = this.plays[i];
      if (!play) continue;
      const t0 = play.time;
      play.time += dt;
      // a cast that stopped takes its emitters with it, and so does a held effect nobody asks for any more
      if (play.cast && !w.mage.casting) play.dead = true;
      if (play.lease !== undefined && (play.lease -= dt) < 0) play.dead = true;
      let live = false;
      for (const em of play.ems) {
        if (em.done) continue;
        live = true;
        if (play.dead) { em.done = true; continue; }
        if (play.time < em.start) continue;
        const e = em.e, o = this.anchor(play, e.at, w);
        if (!o) { em.done = true; continue; }
        const dur = e.dur === 'charge' ? play.charge : (e.dur ?? 0);
        if (!e.rate) { for (let k = 0; k < (e.n ?? 1); k++) this.spawn(play, e, o); em.done = true; continue; }
        const from = Math.max(t0, em.start), to = Math.min(play.time, em.start + dur);
        if (to > from) { em.acc += (to - from) * e.rate; while (em.acc >= 1) { em.acc -= 1; this.spawn(play, e, o); } }
        if (play.time >= em.start + dur) em.done = true;
      }
      if (!live) {
        this.plays.splice(i, 1);
        for (const [k, held] of this.held) if (held === play) this.held.delete(k);
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (!p) continue;
      p.age += dt;
      const held = p.fol ?? p.carry?.at;
      const o = held ? this.anchor(p.play, held, w) : null;
      if (p.age >= p.life || (held && !o) || (p.play.dead && (p.fol || p.carry))) { this.list.splice(i, 1); continue; }
      if (p.carry && o) {
        // ride along: everything it moves about shifts by as much as the anchor did
        const dx = o.x - p.carry.x, dy = o.y - p.carry.y, dh = o.h - p.carry.h;
        p.carry.x = o.x; p.carry.y = o.y; p.carry.h = o.h;
        p.x += dx; p.y += dy; p.h += dh;
        if (p.orb) { p.orb.cx += dx; p.orb.cy += dy; }
        if (p.coil) { p.coil.x += dx; p.coil.y += dy; }
        if (p.hx) { p.hx.x += dx; p.hx.y += dy; p.hx.h += dh; }
        const tr = p.tr;
        if (tr) for (let k = 0; k < tr.n * 3; k += 3) { tr.at[k] = (tr.at[k] ?? 0) + dx; tr.at[k + 1] = (tr.at[k + 1] ?? 0) + dy; tr.at[k + 2] = (tr.at[k + 2] ?? 0) + dh; }
      }
      this.move(p, dt, o);
      if (p.tr) lengthen(p.tr, p.x, p.y, p.h);
      p.rot += p.spin * dt;
    }
  }

  private move(p: Particle, dt: number, o: Where | null): void {
    if (p.fol && o) { p.x = o.x + p.ox; p.y = o.y + p.oy; p.h = o.h + p.oh; return; }
    if (p.coil) {
      const c = p.coil, k = Math.exp(-p.drag * dt);
      c.w *= k; c.ang += c.w * dt;
      p.vh = p.vh * k - p.grav * dt; p.h += p.vh * dt;
      p.x = c.x + Math.cos(c.ang) * c.r; p.y = c.y + Math.sin(c.ang) * c.r;
      p.vx = -Math.sin(c.ang) * c.w * c.r; p.vy = Math.cos(c.ang) * c.w * c.r;
    } else if (p.orb) {
      const b = p.orb;
      b.ang += b.w * dt; b.r = Math.max(0, b.r + b.dr * dt); b.dr *= Math.exp(-p.drag * dt);
      p.x = b.cx + Math.cos(b.ang) * b.r; p.y = b.cy + Math.sin(b.ang) * b.r;
      p.vx = -Math.sin(b.ang) * b.w * b.r; p.vy = Math.cos(b.ang) * b.w * b.r;
      p.vh -= p.grav * dt; p.h += p.vh * dt;
    } else if (p.hx) {
      // along its way at its speed, winding round the line it started on
      const b = p.hx, k = Math.exp(-p.drag * dt), v = Math.hypot(p.vx, p.vy) * k;
      b.d += v * dt; b.ang += b.w * dt;
      const side = Math.cos(b.ang) * b.r;
      p.vx = b.c * v; p.vy = b.s * v;
      p.x = b.x + b.c * b.d - b.s * side; p.y = b.y + b.s * b.d + b.c * side; p.h = b.h + Math.sin(b.ang) * b.r * 0.8;
    } else {
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vy *= k; p.vh = p.vh * k - p.grav * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt;
    }
    if (p.h < 0 && !p.flat) {
      if (p.floor === 'die') p.age = p.life;
      else if (p.floor === 'bounce' && Math.abs(p.vh) > 30) { p.h = 0; p.vh *= -0.35; p.vx *= 0.6; p.vy *= 0.6; }
      else if (p.floor === 'splash') { p.age = p.life; this.splash(p); }
      else { p.h = 0; p.vh = 0; p.vx *= 0.5; p.vy *= 0.5; if (p.orb) p.orb.dr = 0; }
    }
  }

  /** A drop hitting the ground: a ripple and maybe a fleck. */
  private splash(p: Particle): void {
    const s = p.splash ?? 'water', at = { x: p.x, y: p.y, h: 0 };
    this.spawn(p.play, { at: 'hit', kind: 'ring', r: [0.5, 5 * p.splashSize], thick: [1, 1], life: [0.25, 0.35], ramp: s, rampFrom: 1, a: 0.7 }, at, true);
    if (this.rnd() < 0.3) this.spawn(p.play, { at: 'hit', kind: 'spark', spread: 25, up: [25, 45], grav: 300, size: [1, 1], life: [0.15, 0.25], ramp: s, rampFrom: 1, floor: 'die' }, { ...at, h: 0.5 }, true);
  }

  /** Put out one particle of `e` at `o`. `free`: already in the world's frame (a splash), not turned to the play's facing. */
  spawn(play: Play, e: Emitter, o: Where, free = false): void {
    const sh = e.shape ?? {};
    let ox = 0, oy = 0, oh = 0;
    if (sh.disc) { const a = this.rnd() * TAU, r = Math.sqrt(this.rnd()) * sh.disc; ox = Math.cos(a) * r; oy = Math.sin(a) * r; }
    if (sh.ring !== undefined) { const a = this.rnd() * TAU, r = this.pick(sh.ring); ox = Math.cos(a) * r; oy = Math.sin(a) * r; }
    if (sh.sphere) { const s = this.inBall(); ox = s[0] * sh.sphere; oy = s[1] * sh.sphere; oh = s[2] * sh.sphere; }
    if (sh.arc) { const a = this.between(-1, 1) * sh.arc[1] * Math.PI / 180, r = sh.arc[0]; ox = -r * (1 - Math.cos(a)) * 0.9; oy = r * Math.sin(a); oh = r * Math.sin(a) * sh.arc[2]; }
    if (sh.box) { ox = this.between(-1, 1) * sh.box[0]; oy = this.between(-1, 1) * sh.box[1]; oh = this.between(-1, 1) * sh.box[2]; }
    const off = e.off ?? [0, 0, 0];
    ox += off[0]; oy += off[1]; oh += off[2] + this.pick(e.hJ);
    // velocity, in the recipe's own frame (facing east)
    const d = e.dir ?? [0, 0, 0], sp = this.pick(e.speed ?? 1);
    let vx = d[0] * sp, vy = d[1] * sp, vh = d[2] * sp;
    if (e.spread) { const s = this.inBall(); vx += s[0] * e.spread; vy += s[1] * e.spread * (e.spreadY ?? 1); vh += s[2] * e.spread * (e.spreadH ?? 1); }
    if (e.radial !== undefined && !e.swirl) {
      let ux = ox - off[0], uy = oy - off[1];
      const l = Math.hypot(ux, uy);
      if (l > 0.01) { ux /= l; uy /= l; } else { const a = this.rnd() * TAU; ux = Math.cos(a); uy = Math.sin(a); }
      const v = this.pick(e.radial); vx += ux * v; vy += uy * v;
    }
    vh += this.pick(e.up);
    // turned to the way the play faces
    const c = free ? 1 : play.cos, s = free ? 0 : play.sin;
    const wx = ox * c - oy * s, wy = ox * s + oy * c;
    const baseH = e.ground ? 0 : o.h;
    const life = e.life === 'charge' ? play.charge + (e.lifeAdd ?? 0) : this.pick(e.life ?? [0.5, 0.8]);
    const flat = e.kind === 'ring' || e.kind === 'light' || e.kind === 'disc' || e.kind === 'dome';
    const j = 1 + this.between(-1, 1) * (e.sj ?? 0.25), size = e.size ?? [3, 0];
    const ax = this.between(-1, 1), ay = this.between(-1, 1), az = this.between(-1, 1), al = Math.hypot(ax, ay, az) || 1;
    const r = e.r ?? [2, 10], th = e.thick ?? [1, 1];
    const p: Particle = {
      kind: e.kind, play, age: 0, life,
      x: o.x + wx, y: o.y + wy, h: flat ? baseH + off[2] : baseH + oh,
      vx: vx * c - vy * s, vy: vx * s + vy * c, vh,
      drag: e.drag ?? 0, grav: e.grav ?? 0, floor: e.floor ?? 'stop', flat,
      ramp: ramp(e.ramp ?? 'fire', e.rampFrom ?? 0, e.rampTo ?? 0), glow: e.glow ?? 0, a: e.a ?? 1, fade: e.fade ?? 'out',
      s0: size[0] * j, s1: size[1] * j, rot: this.rnd() * TAU, spin: this.pick(e.spin) * (this.rnd() < 0.5 ? -1 : 1), stretch: e.stretch ?? 0,
      grow: e.grow ?? 0, ax: ax / al, ay: ay / al, az: az / al, glyph: Math.floor(this.rnd() * 4),
      splash: e.splash, splashSize: e.splashSize ?? 1,
      r0: this.pick(r[0]), r1: this.pick(r[1]), t0: th[0], t1: th[1], dashed: e.dashed ?? false,
      ox: wx, oy: wy, oh,
    };
    if (e.swirl !== undefined) {
      const cx = o.x + off[0] * c - off[1] * s, cy = o.y + off[0] * s + off[1] * c;
      p.orb = { cx, cy, ang: Math.atan2(p.y - cy, p.x - cx), r: Math.hypot(p.x - cx, p.y - cy), w: this.pick(e.swirl), dr: this.pick(e.radial) };
    }
    if (e.coil) { const cr = this.pick(e.coil.r), a = this.rnd() * TAU; p.coil = { x: p.x - Math.cos(a) * cr, y: p.y - Math.sin(a) * cr, r: cr, ang: a, w: this.pick(e.coil.w) * (this.rnd() < 0.5 ? -1 : 1) }; }
    if (e.helix) {
      const l = Math.hypot(p.vx, p.vy) || 1;
      p.hx = { x: p.x, y: p.y, h: p.h, d: 0, ang: this.rnd() * TAU, r: this.pick(e.helix.r), w: this.pick(e.helix.w) * (e.helix.both && this.rnd() < 0.5 ? -1 : 1), c: p.vx / l, s: p.vy / l };
    }
    if (e.follow) p.fol = e.at;
    else if (e.carry) p.carry = { at: e.at, x: o.x, y: o.y, h: o.h };
    if (e.trail) p.tr = { at: new Float64Array(e.trail * 3), n: 0, width: this.pick(e.width ?? 2) };
    this.list.push(p);
  }

  private inBall(): [number, number, number] {
    for (;;) {
      const x = this.between(-1, 1), y = this.between(-1, 1), z = this.between(-1, 1);
      if (x * x + y * y + z * z <= 1) return [x, y, z];
    }
  }
}

/** A ramp by name, starting `from` colours in and ending `to` colours before its end. */
/** Whether cutting `from` colours off the front of a ramp and `to` off its end leaves any (tests check every recipe). */
export const rampFits = (name: RampName, from = 0, to = 0): boolean => from + to < RGB[name].length;

export function ramp(name: RampName, from = 0, to = 0): Rgb[] {
  const all = RGB[name];
  const out = all.slice(from, all.length - to);
  return out.length ? out : all.slice(-1);
}

/** A look nothing has been written in yet. */
export const noLook = (): Look => ({ f: 0, size: 0, r: 0, g: 0, b: 0, a: 0, radius: 0, thick: 0 });

/** What a particle shows now, written into `out`: drawing hands in the same one for every particle. */
export function look(p: Particle, out: Look = noLook()): Look {
  const f = Math.min(1, p.age / p.life);
  const g = p.grow ? Math.min(1, p.age / p.grow) : f;
  const size = p.s0 + (p.s1 - p.s0) * (p.grow ? ease(g) : f);
  const n = p.ramp.length, x = f * (n - 1), i = Math.max(0, Math.min(n - 2, Math.floor(x))), t = n > 1 ? x - i : 0;
  const c0 = p.ramp[i] ?? WHITE, c1 = p.ramp[Math.min(n - 1, i + 1)] ?? c0;
  let a = p.a;
  if (p.fade === 'out') a *= 1 - Math.max(0, (f - 0.65) / 0.35);
  else if (p.fade === 'inout') a *= Math.min(1, f * 6, (1 - f) * 3);
  out.f = f; out.size = Math.max(0, size);
  out.r = c0[0] + (c1[0] - c0[0]) * t; out.g = c0[1] + (c1[1] - c0[1]) * t; out.b = c0[2] + (c1[2] - c0[2]) * t; out.a = Math.max(0, a);
  out.radius = p.r0 + (p.r1 - p.r0) * ease(g); out.thick = p.t0 + (p.t1 - p.t0) * f;
  return out;
}
