// The defense night: placing defenses, the ways to the inn, the night itself, and a town safe by day.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../../src/dev/ascii';
import type { Dir } from '../../src/game/actors';
import { canStand } from '../../src/game/area';
import { DOORS, town } from '../../src/game/areas/town';
import { addItem, countItem } from '../../src/game/bag';
import { ITEMS } from '../../src/game/data/items';
import { eventsOf, type GameEvent } from '../../src/game/events';
import { VILLAGERS } from '../../src/game/data/villagers';
import { IDLE } from '../../src/game/intent';
import { unlocked } from '../../src/game/progress';
import { DAY_END, DAY_START } from '../../src/game/calendar';
import { HOME_AREA, NIGHT_STEPS_PER_MINUTE, STEPS_PER_MINUTE } from '../../src/game/time';
import { DEFENSE, feetOf, DEFENSES_UNLOCK, distToInn, innHealth, nightAhead, nightOn, placeRefusal, wayToInn } from '../../src/game/defense';
import { WARDS, wardRow } from '../../src/game/data/wards';
import { GATES } from '../../src/game/data/waves';
import { newGame, newWorld, stepWorld, type World } from '../../src/game/world';
import { stateIn } from '../../src/game/here';
import { must } from '../../src/must';
import { RUNS } from '../helpers/depth';
import { check, clock, dir, intentsOf, seed, session, standable, stretch, villagerOf } from './kit';

const wardId = fc.constantFrom(...WARDS.map(r => r.id));
const defenseOp = fc.oneof(
  { weight: 6, arbitrary: fc.record({ kind: fc.constant('place' as const), at: standable, dir, ward: wardId }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('lift' as const), at: standable }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('give' as const), item: fc.constantFrom('trap', 'ward', 'barrier'), n: fc.integer({ min: 1, max: 3 }) }) },
);
/** A town on day 5 with the mage's pack as given, nobody about, and the mage set down where an op says. */
const defenseWorld = (s: number): World => {
  const w = newWorld(s);
  w.monsters.calm = true;
  w.time.day = DEFENSE.unlockDay;
  stepWorld(w, IDLE);
  return w;
};
const standAt = (w: World, at: { x: number; y: number }, d: Dir = 'south'): void => {
  const m = w.mage;
  m.area = 'town'; m.x = at.x; m.y = at.y; m.dir = d; m.vx = m.vy = 0; m.state = 'idle'; m.casting = null;
  w.crossing = 0; // put there by hand: he is not on his way through an exit
};

check('placing and taking back defenses keeps the books: the pack moves by exactly the one set down or taken back, and never more than the limit stand',
  fc.tuple(seed, fc.array(defenseOp, { maxLength: 50 })), ([s, ops]) => {
    const w = defenseWorld(s);
    assert.ok(unlocked(w, DEFENSES_UNLOCK));
    for (const item of ['trap', 'ward', 'barrier']) addItem(w.bag, item, 3);
    for (const op of ops) {
      if (op.kind === 'give') { addItem(w.bag, op.item, op.n); continue; }
      standAt(w, op.at, op.kind === 'place' ? op.dir : 'south');
      const bag = Object.fromEntries(ITEMS.map(i => [i.id, countItem(w.bag, i.id)])), stood = w.defense.placed.map(p => p.id);
      const expected = op.kind === 'place' ? placeRefusal(w, op.ward) : null;
      const events = stepWorld(w, { ...IDLE, act: op.kind === 'place' ? { kind: 'place', ward: op.ward } : { kind: 'lift' } });
      const placed = eventsOf(events, 'defense-placed'), lifted = eventsOf(events, 'defense-lifted'), refused = eventsOf(events, 'act-refused');
      assert.equal(placed.length + lifted.length + refused.length, 1, 'every ask gets exactly one answer');
      const moved = (item: string): number => countItem(w.bag, item) - must(bag[item], 'bag[item]');
      if (placed.length) {
        const row = must(wardRow(must(placed[0], 'placed[0]').ward), 'wardRow(placed[0].ward)'), p = w.defense.placed.find(q => q.id === must(placed[0], 'placed[0]').id);
        if (!p) { assert.ok(eventsOf(events, 'defense-spent').some(f => f.id === must(placed[0], 'placed[0]').id)); continue; }
        assert.equal(expected, null);
        for (const i of ITEMS) assert.equal(moved(i.id), i.id === row.id ? -1 : 0, `placing took one ${row.id} from the pack and nothing else`);
        // (a trap set down under a monster's feet goes off at once)
        assert.ok(!stood.includes(p.id) && p.charges === row.charges - eventsOf(events, 'defense-fired').filter(f => f.id === p.id).length);
        // it stands on clear ground in the town, off the inn's doorstep
        assert.ok(canStand(town, p.x, p.y, feetOf(row)), `a defense on bad ground at ${p.x},${p.y}`);
        assert.ok(Math.hypot(p.x - DOORS.inn.x, p.y - DOORS.inn.y) >= DEFENSE.doorClear);
      } else if (lifted.length) {
        const row = must(wardRow(must(lifted[0], 'lifted[0]').ward), 'wardRow(lifted[0].ward)');
        assert.ok(stood.includes(must(lifted[0], 'lifted[0]').id) && !w.defense.placed.some(q => q.id === must(lifted[0], 'lifted[0]').id));
        for (const i of ITEMS) assert.equal(moved(i.id), must(lifted[0], 'lifted[0]').refund && i.id === row.id ? 1 : 0);
      } else {
        if (op.kind === 'place') assert.equal(must(refused[0], 'refused[0]').reason, expected);
        for (const i of ITEMS) assert.equal(moved(i.id), 0, 'a refusal costs nothing');
        assert.deepEqual(w.defense.placed.map(q => q.id), stood);
      }
      assert.ok(w.defense.placed.length <= DEFENSE.maxPlaced);
      assert.equal(new Set(w.defense.placed.map(q => q.id)).size, w.defense.placed.length, 'every defense has its own id');
    }
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
  });

check('whatever barriers stand, there is a way from every gate to the inn, and following it gets there',
  fc.tuple(seed, fc.array(fc.record({ at: standable, dir }), { maxLength: 12 }), fc.array(standable, { maxLength: 6 })), ([s, walls, starts]) => {
    const w = defenseWorld(s);
    addItem(w.bag, 'barrier', 12);
    for (const wall of walls) { standAt(w, wall.at, wall.dir); stepWorld(w, { ...IDLE, act: { kind: 'place', ward: 'barrier' } }); }
    // dusk on the defense day: the barriers rise
    standAt(w, town.start);
    w.time.day = 7; w.time.minutes = DEFENSE.start - 1; w.time.tick = STEPS_PER_MINUTE - 1;
    stepWorld(w, IDLE);
    assert.ok(nightOn(w));
    assert.equal(stateIn(w, 'town').actors.filter(a => a.row.startsWith('barrier')).length, w.defense.placed.length, 'every barrier rose');
    for (const from of [...Object.values(GATES), ...starts]) {
      assert.ok(Number.isFinite(distToInn(w, from.x, from.y)), `no way to the inn from ${from.x},${from.y}`);
      let at = { x: from.x, y: from.y }, left = distToInn(w, at.x, at.y);
      for (let n = 0; n < 800; n++) {
        const next = wayToInn(w, at.x, at.y);
        if (!next) break;
        const d = distToInn(w, next.x, next.y);
        assert.ok(d < left, 'every step of the way is nearer the inn');
        at = next; left = d;
      }
      assert.ok(Math.hypot(at.x - DOORS.inn.x, at.y - DOORS.inn.y) < 24, `the way from ${from.x},${from.y} ends at ${at.x},${at.y}, not the inn's door`);
    }
  });

check('a defense night always ends: by 1 AM it is the next morning, the mage is home and whole, and everyone is accounted for',
  fc.tuple(seed, fc.array(defenseOp, { maxLength: 12 }), fc.array(stretch, { minLength: 1, maxLength: 30 }), fc.integer({ min: 1, max: 100 })), ([s, ops, parts, hp]) => {
    const w = defenseWorld(s);
    for (const item of ['trap', 'ward', 'barrier']) addItem(w.bag, item, 8);
    for (const op of ops) {
      if (op.kind === 'give') continue;
      standAt(w, op.at, op.kind === 'place' ? op.dir : 'south');
      stepWorld(w, { ...IDLE, act: op.kind === 'place' ? { kind: 'place', ward: op.ward } : { kind: 'lift' } });
    }
    w.monsters.calm = false;
    standAt(w, town.start);
    w.mage.hp = hp;
    w.time.day = 7; w.time.minutes = DEFENSE.start - 1; w.time.tick = 0;
    const lives = new Set(VILLAGERS.filter(v => !must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]').dead).map(v => v.id));
    // the same few seconds of play over and over, until the morning
    const loop = parts.flatMap(intentsOf);
    let ended: Extract<GameEvent, { type: 'night-ended' }> | null = null, morning = false, sawDoor = false;
    const limit = (DAY_END - DEFENSE.start + 2) * NIGHT_STEPS_PER_MINUTE * 3; // (hit pauses stop the clock, so allow plenty)
    for (let n = 0; n < limit && !morning; n++) {
      const events = stepWorld(w, must(loop[n % loop.length], 'loop[n % loop.length]'));
      const inn = innHealth(w);
      if (inn) { sawDoor = true; assert.ok(inn.hp >= 0 && inn.hp <= inn.max); }
      if (nightOn(w)) assert.equal(w.mage.area, 'town', 'nobody leaves the town on the night');
      else assert.ok(!stateIn(w, 'town').actors.some(a => a.kind === 'monster'), 'outside the night, no monster is in the town');
      for (const e of eventsOf(events, 'night-ended')) { assert.equal(ended, null, 'the night is decided once'); ended = e; }
      for (const e of eventsOf(events, 'day-ended')) {
        morning = true;
        assert.ok(ended, 'the day ends after the night is decided');
        assert.equal(e.reason, must(ended, 'ended').result === 'won' ? 'defended' : 'overrun');
        assert.ok(e.minutes < DAY_END);
      }
    }
    assert.ok(morning && sawDoor, `the night never ended: ${describe(w)}`);
    assert.deepEqual([w.time.day, w.time.minutes, w.mage.area, w.mage.hp], [8, DAY_START, HOME_AREA, w.mage.maxHp]);
    assert.ok(!nightOn(w) && !nightAhead(w) && w.defense.sheltered.length === 0);
    assert.ok(!stateIn(w, 'town').actors.some(a => a.id.startsWith('night:') || (a.kind === 'obstacle' && a.team === 'town')), 'the night leaves nothing behind on the map');
    assert.ok(Object.keys(w.monsters.brains).every(id => !id.startsWith('night:')));
    // every villager who went in is back on the map or was lost when the inn fell
    for (const id of lives) {
      const a = villagerOf(w, id), rec = must(w.villagers.byId[id], 'w.villagers.byId[id]');
      assert.equal(!!a, !must(ended, 'ended').died.includes(id), `${id} is home again unless the night took them`);
      if (a) assert.ok(a.hp > 0 && !rec.dead);
    }
    if (must(ended, 'ended').result === 'won') assert.deepEqual([must(ended, 'ended').died, must(ended, 'ended').hurt, must(ended, 'ended').lostGold], [[], [], 0]);
    assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
  }, Math.max(8, Math.round(RUNS / 10)));

// the town is safe by day: whatever the day, the hour and the presses, a monster is in the town only while a defense
// night is on, and those are the night's own. A new game and a plain world alike, through the morning after.
check('no monster is ever in the town outside a defense night, and on one only the night\'s own',
  fc.tuple(seed, fc.boolean(), fc.integer({ min: 1, max: 9 }), clock, session), ([s, guided, day, c, steps]) => {
    const w = guided ? newGame(s) : newWorld(s);
    const sound = (): void => {
      const monsters = stateIn(w, 'town').actors.filter(a => a.kind === 'monster');
      if (!nightOn(w)) assert.deepEqual(monsters.map(a => a.id), [], `day ${w.time.day}, ${w.time.minutes} minutes`);
      else assert.ok(monsters.every(a => a.id.startsWith('night:')));
      assert.ok(Object.values(w.monsters.brains).every(b => b.area !== 'town' || nightOn(w)));
    };
    sound();
    w.time.day = day; w.time.minutes = c.minutes; w.time.tick = c.tick;
    for (const i of steps) { stepWorld(w, i); sound(); }
    // then on, pressing nothing, past the next morning (through the night, if this is a defense day)
    const from = w.time.day;
    for (let n = 0; n < (DAY_END - DAY_START + 2) * STEPS_PER_MINUTE * 3 && w.time.day === from; n++) { stepWorld(w, IDLE); sound(); }
    assert.ok(w.time.day > from);
    for (let n = 0; n < 200; n++) { stepWorld(w, IDLE); sound(); }
  }, Math.max(8, Math.round(RUNS / 10)));
