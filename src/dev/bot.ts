// A player made of code, for playing the game through without a person. It reads the World as a player reads
// the screen and answers only with an Intent a step, the way keys and menus do: it walks (walker.ts), faces, presses
// interact, presses runes and cast, locks on, dodges, eats, and asks the menus' questions (buy, brew, make, take a
// request). It never writes into the World. scripts/week.ts gives it a week to play (`npm run week`), which is how the
// week's numbers are checked. Pure: it runs in Node.
import { dropsIn, PULL, SETTLE } from '../game/drops';
import { alive, dirToward, vecOf, type Actor } from '../game/actors';
import { actorAt, canStand, shotPropAt, type Prop } from '../game/area';
import { countItem, heldItem } from '../game/bag';
import { itemRow, STAFF } from '../game/data/items';
import { attackOf, isBoss, monsterRow, RESIST_DAMAGE, WEAK_DAMAGE } from '../game/data/monsters';
import { RUNES } from '../game/data/runes';
import { spellFor, spellRow, type ShapeId, type SpellRow } from '../game/data/spells';
import { baseDamage, isWeakTo, resists, shelled } from '../game/effects';
import { SHOT_PAD } from '../game/spells';
import type { GameEvent } from '../game/events';
import type { Act } from '../game/intent';
import { lockTarget } from '../game/mage';
import { runeKnown, runeSlots } from '../game/runes';
import { manaCost, nextFree } from '../game/skills';
import type { World } from '../game/world';
import { sightShare } from '../game/sky';
import { areaIn, stateIn } from '../game/here';
import { CELL, dist, Walker, type Point } from './walker';

/** How far a point is from the ground a prop blocks (from its base point if it blocks none). */
const propGap = (p: Prop, at: Point): number => {
  const s = p.solid ?? { halfW: 0, up: 0, down: 0 };
  return Math.hypot(Math.max(p.x - s.halfW - at.x, 0, at.x - (p.x + s.halfW)), Math.max(p.y - s.up - at.y, 0, at.y - (p.y + s.down)));
};

export class Bot extends Walker {
  /**
   * `hands` makes this player a little different from the next one: now and then in a fight they pause for a blink,
   * as a person does, and the number decides when. The world's own dice are never touched. 0 is a player who never pauses.
   */
  constructor(world: World, hands = 0) { super(world); this.dice = hands >>> 0; this.pauses = hands !== 0; }
  private dice: number;
  private readonly pauses: boolean;
  private blink = 0;
  /** The bot's own dice (not the world's): 0 up to 1. */
  private roll(): number { this.dice = (Math.imul(this.dice, 1664525) + 1013904223) >>> 0; return this.dice / 4294967296; }

  // --- hands ----------------------------------------------------------------------------------------------

  /**
   * Pick up what lies on the ground here: walk near each piece that has not come to him yet, nearest first, and wait
   * while it flies over. A piece he cannot get near is left.
   */
  collect(): void {
    const w = this.world, left = new Set<number>();
    for (let n = 0; n < 16; n++) {
      if (this.foes().some(f => dist(this.mage, f) < 190)) return; // not with a monster about: they come first
      const here = dropsIn(w, this.mage.area).filter(d => d.flying === 0 && !left.has(d.id)).sort((a, b) => dist(this.mage, a) - dist(this.mage, b));
      const d = here[0];
      if (!d) { this.wait(40, () => !dropsIn(w, this.mage.area).some(o => o.flying > 0)); return; }
      if (dist(this.mage, d) > PULL - 6 && !this.walk(p => dist(p, d) <= PULL - 14, { maxSteps: 900 })) { left.add(d.id); continue; }
      if (!this.wait(SETTLE + 40, () => !w.drops.list.includes(d))) left.add(d.id);
    }
  }

  /** Turn to face a point (a tap of the direction; he barely moves). */
  face(at: Point): void {
    const m = this.mage, want = dirToward(at.x - m.x, at.y - m.y, m.dir);
    for (let i = 0; i < 3 && m.dir !== want; i++) { const v = vecOf(want); this.step({ x: Math.sign(Math.round(v.x)), y: Math.sign(Math.round(v.y)) }); }
    for (let i = 0; i < 8 && (Math.abs(m.vx) > 0.05 || Math.abs(m.vy) > 0.05); i++) this.step();
  }

  /** Walk up to a prop and press interact on it. Returns that step's events, or null if it could not be reached. */
  use(area: string, propId: string): GameEvent[] | null {
    if (!this.travel(area)) return null;
    const p = areaIn(this.world, area).props.find(q => q.id === propId);
    if (!p) return null;
    const aim = { x: p.x, y: p.solid ? p.y - (p.solid.up - p.solid.down) / 2 : p.y };
    for (let n = 0; n < 4; n++) {
      if (!this.walk(q => propGap(p, q) <= 10 + n * 3 && propGap(p, q) >= (n > 1 ? 4 : 0))) return null;
      this.face(aim);
      const events = this.step({ interact: true });
      if (events.some(e => e.type === 'interact' && e.target.kind === 'prop' && e.target.id === propId)) {
        if (events.some(e => e.type === 'dropped')) this.collect();
        return events;
      }
      this.jiggle();
    }
    return null;
  }

  /** The villager's actor, wherever they are in their area. */
  villager(id: string): Actor | undefined { return stateIn(this.world, 'town').actors.find(a => a.id === id && alive(a)); }

  /** Walk up to a villager and talk. Returns the talk event, or null. */
  talk(id: string): Extract<GameEvent, { type: 'talk' }> | null {
    if (!this.travel('town')) return null;
    for (let n = 0; n < 6; n++) {
      const a = this.villager(id);
      if (!a) return null;
      // in front of them first (straight south, where there is room to stand and nothing else to reach past them), then anywhere near
      if (!this.walk(p => { const d = dist(p, a); return d <= 36 && d >= 12 && (n >= 3 || (p.y > a.y + 8 && Math.abs(p.x - a.x) < 8)); }, { moving: true })) { this.jiggle(); continue; }
      this.face(a);
      const events = this.step({ interact: true });
      const said = events.find((e): e is Extract<GameEvent, { type: 'talk' }> => e.type === 'talk' && e.villager === id);
      if (said) { this.wait(20); return said; }
    }
    return null;
  }

  /** Ask a menu's question. Returns true unless the rules refused. */
  act(act: Act): boolean {
    const events = this.step({ act });
    return !events.some(e => e.type === 'act-refused');
  }

  /** Take the staff (or another hotbar item) in hand. */
  hold(item: string): boolean {
    if (heldItem(this.world) === item) return true;
    const slot = this.world.bag.bar.indexOf(item);
    if (slot < 0) return false;
    this.step({ hold: slot });
    return heldItem(this.world) === item;
  }

  /** Can he cast this combination now, in this shape if one is given (runes known, slots enough, mana enough)? */
  canCast(runes: string[], shape?: ShapeId): boolean {
    const row = spellFor(runes, shape);
    return !!row && this.knows(runes) && (nextFree(this.world) || this.mage.mana >= manaCost(this.world, row.mana));
  }
  /** Does he have the runes and the slots for this combination (mana aside)? */
  private knows(runes: string[]): boolean {
    return runes.length <= runeSlots(this.world) && runes.every(r => { const rune = RUNES.find(x => x.id === r); return !!rune && runeKnown(this.world, rune); });
  }

  /** Press the runes of a spell unless they are already loaded. */
  private load(runes: string[]): void {
    const s = this.world.spells;
    if (s.combo.length === runes.length && [...s.combo].sort().join() === [...runes].sort().join()) return;
    for (const r of runes) { this.step({ rune: RUNES.findIndex(x => x.id === r) }); this.step(); }
  }

  /** Press the runes and cast, the way he faces, and wait for the spell to go off. False if it did not start. */
  cast(shot: Shot): boolean {
    const { runes, shape } = shotOf(shot);
    if (!this.hold(STAFF) || !this.canCast(runes, shape)) return false;
    this.wait(60, () => this.mage.state === 'idle' || this.mage.state === 'walk');
    this.load(runes);
    const events = this.step(shape ? { cast: true, shape } : { cast: true });
    if (!events.some(e => e.type === 'cast-start')) return false;
    this.wait(90, () => this.mage.state !== 'cast');
    this.step();
    return true;
  }

  /** Stand by a point, face it and cast. `reach` is how near to stand. */
  castAt(area: string, at: Point, shot: Shot, reach = 30): boolean {
    if (!this.travel(area)) return false;
    if (!this.walk(p => { const d = dist(p, at); return d <= reach && d >= reach - 14; })) return false;
    this.face(at);
    return this.cast(shot);
  }

  /**
   * Throw a shot at a prop: stand square on to it (shots fly one of eight ways and a prop is not aimed at for
   * him), with nothing in between, and cast. True once an effect of the spell has landed on the prop.
   */
  shootProp(area: string, propId: string, shot: Shot): boolean {
    if (!this.travel(area)) return false;
    const a = areaIn(this.world, area), p = a.props.find(q => q.id === propId), { runes, shape } = shotOf(shot), row = spellFor(runes, shape);
    if (!p || !row || row.shape.kind !== 'bolt') return false;
    const s = p.solid ?? { halfW: 6, up: 6, down: 0 }, mid = { x: p.x, y: p.y - (s.up - s.down) / 2 };
    const clear = (from: Point): boolean => {
      const d = dist(from, mid);
      for (let t = 6; t < d; t += 4) { const q = shotPropAt(a, from.x + (mid.x - from.x) * t / d, from.y + (mid.y - from.y) * t / d); if (q && q !== p) return false; }
      return true;
    };
    const ways: Array<[number, number]> = [[0, 1], [0, -1], [1, 0], [-1, 0]];
    for (const [vx, vy] of ways) for (const far of [56, 72, 88, 40]) {
      if (far > row.shape.range - 24) continue;
      const stand = { x: vx ? Math.round((mid.x + vx * far) / CELL) * CELL : mid.x, y: vy ? Math.round((mid.y + vy * far) / CELL) * CELL : mid.y };
      if (!canStand(a, stand.x, stand.y, this.mage.feet) || !clear(stand)) continue;
      if (!this.walk(q => dist(q, stand) <= 6)) continue;
      if (!this.settle(stand, 2, vx ? 'y' : 'x')) continue;
      this.face(mid);
      if (!this.settle(stand, 2, vx ? 'y' : 'x')) continue;
      this.face(mid);
      if (!this.cast(shot)) return false;
      let hit = false;
      this.wait(80, () => { if (this.last.some(e => e.type === 'effect-landed' && e.target.kind === 'prop' && e.target.id === propId)) hit = true; return hit || (!this.world.spells.shots.length && this.mage.state !== 'cast'); });
      if (hit) return true;
    }
    return false;
  }

  /** Lock onto an actor that is not a monster (something a request put on the map) and throw shots until it is gone. */
  shootActor(area: string, id: string, runes: string[], most = 6): boolean {
    if (!this.travel(area)) return false;
    const who = (): Actor | undefined => stateIn(this.world, area).actors.find(o => o.id === id && alive(o));
    for (let n = 0; n < most; n++) {
      const o = who();
      if (!o) break;
      if (!this.walk(q => { const d = dist(q, o); return d <= 120 && d >= 60; })) return false;
      this.face(o);
      if (lockTarget(this.world)?.id !== id) { if (lockTarget(this.world)) this.step({ lock: true }); this.step({ lock: true }); }
      if (!this.canCast(runes)) this.rest(spellFor(runes)?.mana ?? 0);
      if (!this.cast(runes)) return false;
      this.wait(80, () => !this.world.spells.shots.length);
    }
    if (lockTarget(this.world)) this.step({ lock: true });
    return !who();
  }

  /** Eat or drink something from the bag and wait until it has gone down. */
  eat(item: string): boolean {
    if (countItem(this.world.bag, item) < 1) return false;
    this.wait(60, () => this.mage.state === 'idle' || this.mage.state === 'walk');
    if (!this.act({ kind: 'use', item })) return false;
    this.wait(60, () => this.mage.state !== 'use');
    return true;
  }

  /** Wait for mana to come back to at least this much (eating nothing). */
  rest(mana: number, maxSteps = 3600): void { this.wait(maxSteps, () => this.mage.mana >= Math.min(mana, this.mage.maxMana)); }

  // --- fighting -------------------------------------------------------------------------------------------

  /** The living monsters in the mage's area. */
  foes(): Actor[] { return stateIn(this.world, this.mage.area).actors.filter(a => a.kind === 'monster' && a.team !== this.mage.team && alive(a)); }

  /** The best thing in the bag for getting health or mana back, or null. */
  private remedy(kind: 'hp' | 'mana'): string | null {
    const order = kind === 'hp' ? ['potion-red', 'stew', 'pie', 'bread', 'turnip', 'fish'] : ['potion-blue', 'pie', 'bread'];
    return order.find(id => countItem(this.world.bag, id) > 0 && itemRow(id)) ?? null;
  }

  /**
   * One step of a fight against `foe`: keep a distance, lock on, throw the shot that takes the most off this foe
   * (its weak element, as a player who reads the mark over its head would), step out of a wind-up, and eat when
   * health or mana runs low. `spells` are the shots to choose from, the one to use when they do the same first.
   */
  fightStep(foe: Actor, spells: Shot[]): void {
    const m = this.mage, w = this.world, d = dist(m, foe);
    const busy = m.state === 'cast' || m.state === 'use' || m.state === 'dodge';
    if (m.hp <= 0) { this.step(); return; }
    // a blink: about one moment in seven of a fight goes by with his hands still
    if (this.blink > 0) { this.blink--; this.step(); return; }
    if (this.pauses && !busy && this.roll() < 0.012) { this.blink = 6 + Math.floor(this.roll() * 20); this.step(); return; }
    // a potion or a bite when it is needed and there is room to take it
    if (!busy && m.hp <= 40 && d > 60) { const item = this.remedy('hp'); if (item && this.act({ kind: 'use', item })) return; }
    if (!busy && m.mana < 10 && d > 60) { const item = this.remedy('mana'); if (item && this.act({ kind: 'use', item })) return; }
    // out of the way of a blow that is coming
    const away = { x: Math.sign(Math.round((m.x - foe.x) / Math.max(1, d) * 1.4)), y: Math.sign(Math.round((m.y - foe.y) / Math.max(1, d) * 1.4)) };
    const side = { x: -away.y || (away.x ? 0 : 1), y: away.x };
    for (const o of this.foes()) {
      // (a boss's blow is the move it is making; a toad's mending or a call for help hurts nobody)
      const r = attackOf(monsterRow(o.row), w.monsters.brains[o.id]?.move);
      if ((o.state === 'windup' || o.state === 'strike') && r.damage > 0 && dist(m, o) < r.range + r.radius + 14 && r.behavior !== 'spitter' && m.dodgeCd <= 0 && m.state !== 'dodge') {
        const off = { x: Math.sign(Math.round((m.x - o.x) / Math.max(1, dist(m, o)) * 1.4)), y: Math.sign(Math.round((m.y - o.y) / Math.max(1, dist(m, o)) * 1.4)) };
        this.step({ ...off, dodge: true });
        return;
      }
    }
    for (const s of w.monsters.spits) if (s.area === m.area && dist(m, { x: s.tx, y: s.ty }) < 30 && s.steps - s.t < 30) { this.step(side); return; }
    if (busy) { this.step(d < 70 ? away : {}); return; }
    if (!this.hold(STAFF)) { this.step(); return; }
    // the lock: on this foe, or on a nearer one he can hit (that one will do); any other lock is let go
    const locked = lockTarget(w);
    // a lock that fell on another foe is kept for a few seconds (a press takes the nearest one in front of him,
    // so letting go at once would only take it again), then let go if that one is far off
    if (locked && locked.id !== foe.id && w.step - this.lockedAt > 240 && dist(m, locked) > 140) { this.step({ lock: true }); return; }
    // (a boss he has turned from to save the door is let go sooner: it takes a long while to fall. So is a shell that is shut)
    if (locked && locked.id !== foe.id && (isBoss(locked.row) || shelled(locked)) && w.step - this.lockedAt > 60) { this.step({ lock: true }); this.lockedAt = w.step; return; }
    if (!locked) {
      if (d > 185 * sightShare(w) || !this.sees(m, foe)) { this.step(this.vantage(foe)); return; }
      this.face(foe);
      this.step({ lock: true });
      this.lockedAt = w.step;
      return;
    }
    const target = locked, td = dist(m, target);
    // something stands between them (a barrier dome of his own, a wall): find a spot with a clear throw
    if (!this.sees(m, target)) { this.step(this.vantage(target)); return; }
    // a shell that is shut turns every spell away: he holds his ground and his mana until it opens to attack
    if (shelled(target)) { this.step(td < 50 ? away : {}); return; }
    // a shot already on its way will finish this one: no second spell after it (a player sees the first one flying)
    const coming = w.spells.shots.filter(o => o.source.id === m.id).reduce((n, o) => n + worth(spellRow(o.spell), target), 0);
    if (coming >= target.hp) { this.step(td < 70 ? away : {}); return; }
    // of the spells that reach: the cheapest one that finishes it, or else the one that takes the most off it.
    // Low on mana, he waits for a spell that suits this foe rather than spend what comes back on one that barely marks it
    const known = spells.map(shotOf).flatMap(shot => {
      const row = this.knows(shot.runes) ? spellFor(shot.runes, shot.shape) : undefined;
      return row && row.shape.kind === 'bolt' ? [{ shot, row, range: row.shape.range, worth: worth(row, target) }] : [];
    });
    const best = Math.max(0, ...known.map(c => c.worth / c.row.mana));
    const reaches = known.filter(c => c.worth > 0 && c.worth / c.row.mana >= best / 2 && this.canCast(c.shot.runes, c.shot.shape) && c.range - 16 >= td);
    const ends = reaches.filter(c => c.worth >= target.hp).sort((a, b) => a.row.mana - b.row.mana)[0];
    const pick = ends ?? [...reaches].sort((a, b) => b.worth - a.worth)[0];
    if (pick) { this.load(pick.shot.runes); this.step(pick.shot.shape ? { cast: true, shape: pick.shot.shape } : { cast: true }); return; }
    // nothing to throw: close in if he is too far, back off if too near, and let the mana come back
    if (td > 150) { this.step(this.vantage(target)); return; }
    this.step(td < 90 ? this.awayFrom(target) : {});
  }

  /** The way to walk that gets him furthest from a foe without walking into a wall or a corner. */
  private awayFrom(foe: Point): { x?: number; y?: number } {
    const m = this.mage, area = areaIn(this.world, m.area);
    let best: { x: number; y: number } | null = null, bestD = -Infinity;
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      if (!dx && !dy) continue;
      const n = Math.hypot(dx, dy);
      // open ground for a few strides that way, or it is no way out
      if (![14, 28, 56].every(r => canStand(area, m.x + dx / n * r, m.y + dy / n * r, m.feet))) continue;
      const d = dist({ x: m.x + dx / n * 56, y: m.y + dy / n * 56 }, foe);
      if (d > bestD) { bestD = d; best = { x: dx, y: dy }; }
    }
    return best ?? {};
  }

  /**
   * Would a shot thrown from `from` reach `target`: nothing solid, and nobody who is not a monster, on the
   * straight line between them? (His shots fly over his own barriers and the inn's door, so those do not count.)
   */
  sees(from: Point, target: Actor, roomy = false): boolean {
    const area = areaIn(this.world, this.mage.area), d = dist(from, target);
    const inTheWay = stateIn(this.world, this.mage.area).actors.filter(a => a.id !== target.id && a.kind !== 'monster' && !(a.kind === 'obstacle' && a.team === this.mage.team) && alive(a));
    // `roomy` (asked when choosing where to stand) wants a little clear to each side of the line too, short of the
    // target, which may stand hard against a wall: both of them move while the spell is being cast, and a post is thin
    const nx = -(target.y - from.y) / Math.max(1, d) * 5, ny = (target.x - from.x) / Math.max(1, d) * 5;
    for (let t = 6; t < d; t += 2) {
      const x = from.x + (target.x - from.x) * t / d, y = from.y + (target.y - from.y) * t / d;
      if (actorAt([target], x, y, SHOT_PAD)) return true;
      if (shotPropAt(area, x, y) || (roomy && t < d - 30 && (shotPropAt(area, x + nx, y + ny) || shotPropAt(area, x - nx, y - ny))) || actorAt(inTheWay, x, y, SHOT_PAD)) return false;
    }
    return true;
  }

  /** The step he last pressed lock on. */
  private lockedAt = 0;
  private spot: { foe: string; at: number; path: Point[] | null } | null = null;
  /** Places that looked like a clear throw at a foe standing somewhere and were not once he stood there (a corner in the way): remembered a while. */
  private noGood: Array<{ spot: Point; foe: Point; until: number }> = [];
  /** The push toward the nearest place a shot would reach `foe` from: planned afresh every third of a second. */
  private vantage(foe: Actor): { x: number; y: number } {
    const now = this.world.step, here = { x: this.mage.x, y: this.mage.y };
    // (called only while he has no clear throw: a spot he has reached and still has none from is not tried again
    // for a foe standing about there, whichever foe it is)
    const end = this.spot?.foe === foe.id ? this.spot.path?.[this.spot.path.length - 1] : undefined;
    if (end && dist(here, end) < 6) { this.noGood.push({ spot: end, foe: { x: foe.x, y: foe.y }, until: now + 900 }); this.spot = null; }
    this.noGood = this.noGood.filter(b => b.until > now);
    if (!this.spot || this.spot.foe !== foe.id || now - this.spot.at > 20) {
      const near = sightShare(this.world); // in fog he has to come closer
      const fresh = (q: Point): boolean => dist(q, here) > 4 && !this.noGood.some(b => dist(b.spot, q) < 12 && dist(b.foe, foe) < 48);
      // (where no such spot is found, a foe tucked in behind something, he walks round to it: close up there is a clear throw)
      this.spot = { foe: foe.id, at: now, path: this.path(q => { const far = dist(q, foe); return far <= 140 * near && far >= 60 * near && fresh(q) && this.sees(q, foe, true); })
        ?? this.path(q => dist(q, foe) <= 56 && fresh(q) && this.sees(q, foe)) };
    }
    const p = this.spot.path;
    if (!p || !p.length) return this.toward(foe);
    // on from the point of the path he is nearest: heading for its first one again once he is past it had him pacing on the spot
    let i = 0, nearest = Infinity;
    p.forEach((q, n) => { const far = dist(this.mage, q); if (far < nearest) { nearest = far; i = n; } });
    for (let at = p[i]; i < p.length - 1 && at && dist(this.mage, at) < 6; at = p[i]) i++;
    // caught on the edge of something, a pixel or a hair off his line: square up to the path, one way at a time
    this.held = this.stoodAt !== null && dist(this.mage, this.stoodAt) < 0.05 ? this.held + 1 : 0;
    this.stoodAt = here;
    const push = this.toward(p[i] ?? foe, this.held ? 0 : undefined);
    if (this.held > 2 && push.x && push.y) return Math.floor(this.held / 6) % 2 ? { x: push.x, y: 0 } : { x: 0, y: push.y };
    return push;
  }
  /** Where he stood the last time he made for a vantage, and for how many steps he has not moved from it (to notice being caught on something). */
  private stoodAt: Point | null = null;
  private held = 0;

  /** Fight every monster within `reach` of the mage until none is left, he is down, or `until` says stop. */
  fight(spells: Shot[], opts: { reach?: number; until?: () => boolean; maxSteps?: number } = {}): boolean {
    const reach = opts.reach ?? 260;
    for (let n = 0; n < (opts.maxSteps ?? 7200); n++) {
      if (opts.until?.()) return true;
      const near = this.foes().filter(f => dist(this.mage, f) <= reach).sort((a, b) => dist(this.mage, a) - dist(this.mage, b));
      const first = near[0];
      if (!first) { this.collect(); return true; }
      this.fightStep(first, spells);
    }
    return false;
  }
}

/** A spell to throw in a fight: its runes, as the named spell or flicked into a shape. */
export type Shot = string[] | { runes: string[]; shape: ShapeId };
const shotOf = (shot: Shot): { runes: string[]; shape?: ShapeId } => (Array.isArray(shot) ? { runes: shot } : shot);

/** What a spell takes off this foe: each of its effects as the rules count it (double on its weak element, half on one it resists). */
function worth(row: SpellRow, foe: Actor): number {
  return row.effects.reduce((n, fx) => {
    const weak = isWeakTo(foe, fx.tag);
    return n + baseDamage(fx, weak) * (weak ? WEAK_DAMAGE : resists(foe, fx.tag) ? RESIST_DAMAGE : 1);
  }, 0);
}

