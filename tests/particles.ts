// The toon particle effects (src/scenes/particles.ts, spellRecipes.ts, spellBuilder.ts, worldRecipes.ts): every
// spell, named or built from its parts, has a recipe of its own, every colour ramp in them is there, the sim stays finite and runs the same from the same seed, the cast
// circle goes when the cast does, every play ends, and a held effect keeps going while it is held and stops after.
import assert from 'node:assert/strict';
import { SPELLS, everySpell, spellRow } from '../src/game/data/spells';
import { hill } from '../src/game/areas/hill';
import { heightAt } from '../src/game/height';
import { HELD, HOLD_LEASE, Particles, look, noLook, rampFits, type Emitter, type Scene3 } from '../src/scenes/particles';
import { onMage } from '../src/scenes/characterView';
import { recipeFor } from '../src/scenes/spellBuilder';
import { CAST, RECIPES, STAFF } from '../src/scenes/spellRecipes';
import { BURSTS, STEADY } from '../src/scenes/worldRecipes';
import { must } from '../src/must';

// every spell, the 14 named ones and the ones built in another shape, has a recipe, and no two spells share one
const seen = new Set<string>();
for (const s of everySpell()) {
  const r = recipeFor(s.id);
  assert.ok(r, `${s.id} has a particle recipe`);
  if (!r) continue;
  assert.ok(r.fx.length > 0, `${s.id} puts out particles`);
  const key = JSON.stringify(r);
  assert.ok(!seen.has(key), `${s.id}: its recipe is another spell's`);
  seen.add(key);
  // a shot's look rides the shot and it bursts where it lands; the others go off where they are cast
  if (s.shape.kind === 'bolt') assert.ok(r.fx.some(e => e.at === 'shot') && r.hit.length > 0, `${s.id}: a shot has a trail and a hit`);
  else assert.ok(r.fx.every(e => e.at !== 'shot'), `${s.id} is no shot`);
}
assert.equal(RECIPES.size, SPELLS.length, 'no recipe for a spell that is not in the table');
assert.equal(recipeFor('fireball'), RECIPES.get('fireball'), 'a named spell keeps its own recipe');
assert.equal(recipeFor('steam:bolt'), recipeFor('steam:bolt'), 'a built recipe is made once');
// a spray's and a ring's effect is laid out to the reach its spell has, also when the asset lab changes it
for (const [id, at] of [['sprout', 'target'], ['sprinkle:ring', 'feet']] as const) {
  const shape = spellRow(id).shape, ringOf = (): number => { const r = recipeFor(id)?.fx.find(e => e.at === at && e.kind === 'ring')?.r?.[1]; return typeof r === 'number' ? r : 0; };
  if (shape.kind !== 'spray' && shape.kind !== 'ring') throw new Error(`${id} covers a circle`);
  const was = shape.radius, before = ringOf();
  assert.ok(before > was * 0.8 && before <= was + 1e-6, `${id}: its ring on the ground (${before}) is as wide as what it covers (${was})`);
  shape.radius = was * 2;
  assert.ok(Math.abs(ringOf() - before * 2) < 1e-6, `${id}: and follows it`);
  shape.radius = was;
}
assert.equal(recipeFor('nothing:bolt'), undefined, 'no recipe for a spell that is not there');

// every emitter's slice of its colour ramp holds a colour
const all: Array<[string, readonly Emitter[]]> = [['cast', CAST]];
for (const s of everySpell()) { const r = recipeFor(s.id); if (r) all.push([`${s.id} fx`, r.fx], [`${s.id} hit`, r.hit]); }
for (const [id, list] of Object.entries(BURSTS)) all.push([id, list]);
for (const [id, list] of Object.entries(STEADY)) all.push([id, list]);
for (const [id, list] of all) for (const e of list) assert.ok(rampFits(e.ramp ?? 'fire', e.rampFrom, e.rampTo), `${id}: ${e.kind}'s ramp ${e.ramp} ${e.rampFrom ?? 0}/${e.rampTo ?? 0} is empty`);

/** Play one spell from a fresh sim for `secs`, the mage casting for the first `castFor` seconds; returns the sim. */
function run(id: string, seed: number, secs: number, castFor = 0.6): Particles {
  const parts = new Particles(seed), r = recipeFor(id);
  if (!r) throw new Error(`no recipe ${id}`);
  const shot = {}, scene = (t: number): Scene3 => ({ mage: { x: 100, y: 100, casting: t < castFor, tip: { x: 13, y: 1, h: 36 } }, shotAt: s => (s === shot && t < 1 ? { x: 120 + t * 160, y: 100 } : null) });
  parts.start(CAST, { feet: { kind: 'mage' }, staff: { kind: 'tip' } }, 1, 0, castFor, true);
  let t = 0;
  for (; t < castFor; t += 1 / 60) parts.step(1 / 60, scene(t));
  parts.start(r.fx.filter(e => e.at !== 'shot'), { feet: { kind: 'fixed', x: 100, y: 100, h: 0 }, staff: { kind: 'fixed', x: 114, y: 100, h: STAFF.h }, target: { kind: 'fixed', x: 140, y: 100, h: 0 } }, 1, 0, castFor);
  if (r.hit.length) parts.start(r.fx.filter(e => e.at === 'shot'), { shot: { kind: 'shot', shot, h: 20 } }, 1, 0, castFor);
  for (; t < secs; t += 1 / 60) {
    parts.step(1 / 60, scene(t));
    if (r.hit.length && Math.abs(t - 1) < 0.5 / 60) parts.start(r.hit, { hit: { kind: 'fixed', x: 280, y: 100, h: 20 } }, 1, 0, castFor);
    for (const p of parts.list) {
      assert.ok([p.x, p.y, p.h, p.vx, p.vy, p.vh, p.age].every(Number.isFinite), `${id}: a ${p.kind} left the numbers`);
      const l = look(p);
      assert.ok([l.size, l.r, l.g, l.b, l.a, l.radius, l.thick].every(Number.isFinite) && l.a >= 0 && l.a <= 1.0001, `${id}: a ${p.kind} looks wrong`);
    }
  }
  return parts;
}

for (const s of everySpell()) {
  // the same seed plays the same
  const a = run(s.id, 7, 0.8), b = run(s.id, 7, 0.8);
  assert.equal(a.list.length, b.list.length, `${s.id} plays the same twice`);
  assert.deepEqual(a.list.map(p => [p.kind, p.x.toFixed(3), p.y.toFixed(3), p.h.toFixed(3)]), b.list.map(p => [p.kind, p.x.toFixed(3), p.y.toFixed(3), p.h.toFixed(3)]), `${s.id} plays the same twice`);
  assert.ok(a.list.length > 0, `${s.id} is showing something`);
  // and it ends: nothing is left playing after a while
  const end = run(s.id, 3, 12);
  assert.equal(end.list.length, 0, `${s.id}: particles left after 12 s`);
  assert.equal(end.plays.length, 0, `${s.id}: plays left after 12 s`);
}

// the rune circle rides the mage while he charges, and goes as soon as his cast stops (cut short by a dodge)
{
  const parts = new Particles(1);
  let casting = true, x = 100, tip = { x: 13, y: 1, h: 22 };
  const scene = (): Scene3 => ({ mage: { x, y: 100, casting, tip }, shotAt: () => null });
  parts.start(CAST, { feet: { kind: 'mage' }, staff: { kind: 'tip' } }, 1, 0, 2, true);
  for (let i = 0; i < 30; i++) parts.step(1 / 60, scene());
  const ring = parts.list.find(p => p.kind === 'ring');
  assert.ok(ring, 'the circle is drawn');
  const before = ring?.x ?? 0;
  x = 110;
  parts.step(1 / 60, scene());
  assert.ok(Math.abs((ring?.x ?? 0) - before - 10) < 1e-6, 'the circle moves with him');
  tip = { x: -14, y: 1, h: 36 };
  parts.step(1 / 60, scene());
  const glow = parts.list.find(p => p.fol === 'staff');
  assert.deepEqual([glow?.x, glow?.h], [96, 36], 'the glow stays on the tip of his staff as he lifts it');
  casting = false;
  parts.step(1 / 60, scene());
  assert.equal(parts.list.filter(p => p.fol !== undefined || p.carry !== undefined).length, 0, 'the circle and the staff glow go when the cast stops');
  for (let i = 0; i < 60; i++) parts.step(1 / 60, scene());
  assert.equal(parts.list.length, 0, 'and its loose sparks soon after');
}

// the glow stays on his staff on a slope: the stage lifts it by the ground under it, and his picture by the ground at his feet
{
  const m = { x: 25 * 32, y: 13.4 * 32 };
  let sloping = 0;
  for (const x of [-15, 12]) {
    const tip = onMage(hill, m, x, 23), under = heightAt(hill, m.x + tip.x, m.y + tip.y), feet = heightAt(hill, m.x, m.y);
    if (Math.abs(under - feet) > 2) sloping++;
    // how far up the screen it is: its height, less how much nearer it stands
    assert.ok(Math.abs(under + tip.h - tip.y - (feet + 23)) < 1e-9, 'the glow is as high on the screen as the tip of his staff');
    assert.ok(tip.y > 7, 'and nearer than his picture, which raised ground brings forward 7');
  }
  assert.ok(sloping, 'the ground slopes there');
}

/** Check every particle of a sim is finite and looks sane. */
function sane(parts: Particles, id: string): void {
  for (const p of parts.list) {
    assert.ok([p.x, p.y, p.h, p.vx, p.vy, p.vh, p.age].every(Number.isFinite), `${id}: a ${p.kind} left the numbers`);
    const l = look(p);
    assert.ok([l.size, l.r, l.g, l.b, l.a, l.radius, l.thick].every(Number.isFinite) && l.a >= 0 && l.a <= 1.0001, `${id}: a ${p.kind} looks wrong`);
  }
}
const still: Scene3 = { mage: { x: 0, y: 0, casting: false, tip: { x: 0, y: 0, h: 0 } }, shotAt: () => null };

// every world burst shows something, plays only at its own anchor, and is gone a few seconds later
for (const [id, list] of Object.entries(BURSTS)) {
  assert.ok(list.every(e => e.at === 'hit' && e.dur !== HELD), `${id}: a burst plays once, where it happened`);
  const parts = new Particles(5);
  parts.start(list, { hit: { kind: 'fixed', x: 50, y: 50, h: 10 } }, 1, 0, 0);
  parts.step(1 / 60, still);
  assert.ok(parts.list.length > 0, `${id} shows something`);
  for (let t = 0; t < 6; t += 1 / 60) { parts.step(1 / 60, still); sane(parts, id); }
  assert.equal(parts.list.length + parts.plays.length, 0, `${id}: still playing after 6 s`);
}

// a steady effect keeps going for as long as it is held (and follows where it is held), and stops soon after
for (const [id, list] of Object.entries(STEADY)) {
  const parts = new Particles(9);
  for (let t = 0, x = 50; t < 3; t += 1 / 60, x += 0.5) { parts.hold('k', list, { x, y: 50, h: 5 }); parts.step(1 / 60, still); sane(parts, id); }
  assert.ok(parts.list.length > 0, `${id} is still showing after 3 s held`);
  assert.equal(parts.plays.length, 1, `${id}: holding it again keeps the one play`);
  for (const p of parts.list.filter(q => q.fol)) assert.ok(Math.abs(p.x - 50 - 0.5 * 179) < 2, `${id}: what stays on it moved with it`);
  for (let t = 0; t < 4 + HOLD_LEASE; t += 1 / 60) parts.step(1 / 60, still);
  assert.equal(parts.list.length + parts.plays.length, 0, `${id}: still playing 4 s after it was let go`);
  // held again after it stopped, it starts afresh
  parts.hold('k', list, { x: 0, y: 0, h: 0 });
  assert.equal(parts.plays.length, 1, `${id} starts again`);
}

// a trail keeps the points its particle passed, oldest first: no more than it may, the newest of them the particle itself
{
  const parts = new Particles(1), room = 5;
  parts.start([{ at: 'hit', kind: 'streak', trail: room, width: 3, dir: [1, 0, 0], speed: 120, life: 2 }], { hit: { kind: 'fixed', x: 0, y: 0, h: 10 } }, 1, 0, 0);
  const passed: number[] = [];
  for (let i = 0; i < 12; i++) {
    parts.step(1 / 60, still);
    const p = must(parts.list[0], 'the streak'), tr = must(p.tr, 'its trail');
    passed.push(p.x, p.y, p.h);
    assert.equal(tr.width, 3);
    assert.equal(tr.n, Math.min(room, i + 1));
    assert.deepEqual([...tr.at.subarray(0, tr.n * 3)], passed.slice(-room * 3));
  }
  // one that stands still does not fill its trail with the same point
  const p = must(parts.list[0], 'the streak');
  p.vx = 0;
  const before = [...must(p.tr, 'its trail').at];
  for (let i = 0; i < 5; i++) parts.step(1 / 60, still);
  assert.deepEqual([...must(p.tr, 'its trail').at], before);
}

// what a particle shows is the same written into a look that held another's
{
  const used = noLook();
  for (const [id, list] of Object.entries(BURSTS)) {
    const parts = new Particles(2);
    parts.start(list, { hit: { kind: 'fixed', x: 0, y: 0, h: 10 } }, 1, 0, 0);
    for (let i = 0; i < 8; i++) parts.step(1 / 60, still);
    for (const p of parts.list) assert.deepEqual(look(p, used), look(p), `${id}: a ${p.kind}`);
  }
}

console.log('particles ok');
