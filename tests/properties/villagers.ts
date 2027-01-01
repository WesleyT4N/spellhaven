// Villagers: their routes, where the hour sends them, and their hearts.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { PERSONAL_SPACE } from '../../src/game/area';
import { town } from '../../src/game/areas/town';
import { STEP_HZ } from '../../src/game/clock';
import { landEffect } from '../../src/game/effects';
import type { GameEvent } from '../../src/game/events';
import { VILLAGERS } from '../../src/game/data/villagers';
import { IDLE } from '../../src/game/intent';
import { isDefenseDay } from '../../src/game/calendar';
import { nightAhead } from '../../src/game/defense';
import { addFriendship, HEART_POINTS, hearts, injured, isEvening, MAX_HEARTS, VILLAGER_SPEED } from '../../src/game/villagers';
import { newWorld, stepWorld } from '../../src/game/world';
import { must } from '../../src/must';
import { check, intentsOf, playAll, seed, stretch, villagerOf } from './kit';

/** A stretch of play with things happening to the town around it: the clock jumps, a night passes, someone is hit. */
const townStretch = fc.record({
  play: stretch,
  clock: fc.option(fc.integer({ min: 0, max: 24 * 60 - 1 }), { nil: undefined }),
  night: fc.boolean(),
  knock: fc.option(fc.record({ who: fc.nat(VILLAGERS.length - 1), damage: fc.integer({ min: 1, max: 20 }), heal: fc.boolean() }), { nil: undefined }),
});

const segmentGap = (p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number => {
  const len2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len2)) : 0;
  return Math.hypot(p.x - (a.x + t * (b.x - a.x)), p.y - (a.y + t * (b.y - a.y)));
};

check('villagers keep to their routes, never walk into the mage, keep their room from him, never run, and the dead stay dead',
  fc.tuple(seed, fc.array(townStretch, { minLength: 1, maxLength: 25 })), ([s, parts]) => {
    const w = newWorld(s);
    const gone = new Set<string>();
    for (const part of parts) {
      if (part.clock !== undefined) w.time.minutes = part.clock;
      if (part.night) w.time.day++;
      // the defense night takes the villagers off their routes and into the inn: its own properties are further down
      if (isDefenseDay(w.time.day)) w.time.day++;
      if (part.knock) {
        const id = must(VILLAGERS[part.knock.who], 'VILLAGERS[part.knock.who]').id, target = villagerOf(w, id);
        if (target) landEffect(w, [], part.knock.heal ? { tag: 'heal', heal: part.knock.damage } : { tag: 'force', damage: part.knock.damage },
          { id: 'x', team: part.knock.heal ? 'town' : 'wild' }, { kind: 'actor', id }, target.x, target.y);
      }
      let morning = part.night;
      for (const intent of intentsOf(part.play)) {
        const before = new Map(VILLAGERS.map((v): [string, { x: number; y: number } | null] => { const a = villagerOf(w, v.id); return [v.id, a ? { x: a.x, y: a.y } : null]; }));
        const mageWas = { x: w.mage.x, y: w.mage.y, area: w.mage.area };
        stepWorld(w, intent);
        for (const v of VILLAGERS) {
          const rec = must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]'), a = villagerOf(w, v.id);
          assert.equal(rec.dead, !a, 'a record is dead exactly when its actor is gone');
          if (gone.has(v.id)) assert.ok(rec.dead, 'the dead stay dead');
          if (rec.dead) { gone.add(v.id); continue; }
          assert.ok(must(a, 'a').hp > 0 && must(a, 'a').hp <= must(a, 'a').maxHp);
          assert.ok(Math.abs(rec.to - rec.from) <= 1 && rec.from >= 0 && rec.to >= 0 && rec.from < v.route.length && rec.to < v.route.length);
          assert.ok(segmentGap(must(a, 'a'), must(v.route[rec.from], 'v.route[rec.from]'), must(v.route[rec.to], 'v.route[rec.to]')) < 1e-6, 'on the leg of the route they are walking');
          if (rec.from === rec.to) assert.deepEqual({ x: must(a, 'a').x, y: must(a, 'a').y }, v.route[rec.from]);
          // (while the mage is indoors or away, a villager is simply put where the hour says, so neither check applies)
          const away = w.mage.area !== v.area;
          assert.ok(away || Math.abs(must(a, 'a').x - w.mage.x) >= must(a, 'a').feet.halfW + w.mage.feet.halfW || Math.abs(must(a, 'a').y - w.mage.y) >= must(a, 'a').feet.halfD + w.mage.feet.halfD, 'not standing in the mage');
          const was = before.get(v.id);
          // the mage and a villager keep PERSONAL_SPACE between them: neither walks into it (only a jump, a morning or an arrival can put them there)
          const close = (p: { x: number; y: number }, q: { x: number; y: number }): boolean =>
            Math.abs(p.x - q.x) < must(a, 'a').feet.halfW + w.mage.feet.halfW + PERSONAL_SPACE.halfW && Math.abs(p.y - q.y) < must(a, 'a').feet.halfD + w.mage.feet.halfD + PERSONAL_SPACE.halfD;
          if (was && !morning && !away && mageWas.area === w.mage.area && close(must(a, 'a'), w.mage)) {
            assert.ok(close(was, mageWas), 'no step brings them inside the room they keep');
            assert.ok(Math.hypot(must(a, 'a').x - w.mage.x, must(a, 'a').y - w.mage.y) >= Math.hypot(was.x - mageWas.x, was.y - mageWas.y) - VILLAGER_SPEED / STEP_HZ - 1e-9, 'and once inside, the mage only steps away');
          }
          if (was && !morning && !away) assert.ok(Math.hypot(must(a, 'a').x - was.x, must(a, 'a').y - was.y) <= VILLAGER_SPEED / STEP_HZ + 1e-9, 'never faster than a villager walks');
          assert.ok(rec.friendship >= 0 && rec.friendship <= MAX_HEARTS * HEART_POINTS && hearts(w, v.id) === Math.floor(rec.friendship / HEART_POINTS));
        }
        morning = false;
      }
    }
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
  });

check('left alone, every living villager ends up where the hour and their health say', fc.tuple(seed, fc.array(townStretch, { maxLength: 12 }), fc.integer({ min: 0, max: 24 * 60 - 1 })), ([s, parts, minutes]) => {
  const w = newWorld(s);
  for (const part of parts) {
    if (part.clock !== undefined) w.time.minutes = part.clock;
    if (part.knock && !part.knock.heal) { const a = villagerOf(w, must(VILLAGERS[part.knock.who], 'VILLAGERS[part.knock.who]').id); if (a) a.hp = Math.max(1, a.hp - part.knock.damage); }
    playAll(w, intentsOf(part.play));
  }
  // the mage steps out of everyone's way, to the middle of the square
  w.mage.x = town.start.x; w.mage.y = town.start.y; w.mage.state = 'idle'; w.mage.casting = null;
  w.time.minutes = minutes;
  const longest = Math.max(...VILLAGERS.map(v => v.route.reduce((n, p, i, r) => i ? n + Math.hypot(p.x - must(r[i - 1], 'r[i - 1]').x, p.y - must(r[i - 1], 'r[i - 1]').y) : 0, 0)));
  fc.pre(!nightAhead(w) && w.defense.sheltered.length === 0); // not on the defense night, which has its own properties
  const evening = isEvening(w);
  playAll(w, Array.from({ length: Math.ceil(longest / (VILLAGER_SPEED / STEP_HZ)) + 5 }, () => IDLE));
  fc.pre(isEvening(w) === evening); // the clock runs: a walk that 6 AM or 6 PM cut across is turning round, not done
  for (const v of VILLAGERS) {
    const a = must(villagerOf(w, v.id), 'villagerOf(w, v.id)');
    const spot = injured(a) || isEvening(w) ? v.route[v.route.length - 1] : v.route[0];
    assert.deepEqual({ x: a.x, y: a.y, state: a.state }, { ...spot, state: 'idle' }, `${v.id} at ${minutes} minutes`);
  }
});

check('hearts follow the points, which never leave zero to five hearts', fc.array(fc.tuple(fc.nat(VILLAGERS.length - 1), fc.integer({ min: -300, max: 300 })), { maxLength: 40 }), ops => {
  const w = newWorld(), model: Record<string, number> = {}, events: GameEvent[] = [];
  for (const [who, points] of ops) {
    const id = must(VILLAGERS[who], 'VILLAGERS[who]').id, before = model[id] ?? 0, n = events.length;
    model[id] = Math.max(0, Math.min(MAX_HEARTS * HEART_POINTS, before + points));
    addFriendship(w, events, id, points);
    assert.equal(must(w.villagers.byId[id], 'w.villagers.byId[id]').friendship, model[id]);
    assert.equal(events.length, n + (model[id] === before ? 0 : 1), 'reported exactly when it changed');
    assert.equal(hearts(w, id), Math.floor(model[id] / HEART_POINTS));
  }
});
