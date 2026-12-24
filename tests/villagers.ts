// Villagers: their routes, where they are through the day, talking, hearts, injury and death.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { canStand, PERSONAL_SPACE, TILE } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { STEP_HZ } from '../src/game/clock';
import { VILLAGERS, villagerRow } from '../src/game/data/villagers';
import { landEffect } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import {
  addFriendship, CHAT_POINTS, EVENING_STARTS, HEART_POINTS, hearts, MAX_HEARTS, MORNING_STARTS, REST_HP, villagerAlive, VILLAGER_SPEED,
} from '../src/game/villagers';
import { told } from '../src/game/story';
import { newWorld, stepWorld, type World } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { must } from '../src/must';

const actor = (w: World, id: string) => stateIn(w, 'town').actors.find(a => a.id === id);
const wait = (w: World, steps: number): GameEvent[] => { const out: GameEvent[] = []; for (let i = 0; i < steps; i++) out.push(...stepWorld(w, IDLE)); return out; };
const routeLength = (id: string): number => must(villagerRow(id), 'villagerRow(id)').route.reduce((n, p, i, r) => i ? n + Math.hypot(p.x - must(r[i - 1], 'r[i - 1]').x, p.y - must(r[i - 1], 'r[i - 1]').y) : 0, 0);
/** Steps that are enough for anyone to walk their whole route. */
const LONG = Math.ceil(Math.max(...VILLAGERS.map(v => routeLength(v.id))) / (VILLAGER_SPEED / STEP_HZ)) + 5;
const wild = { id: 'test-monster', team: 'wild' as const };

// the table: every route has two ends, every leg is clear all the way along, and every line fits the talk box
for (const v of VILLAGERS) {
  assert.ok(v.route.length >= 2, `${v.id} has a day spot and an evening spot`);
  const feet = { halfW: 9, halfD: 4 };
  for (let i = 1; i < v.route.length; i++) {
    const a = must(v.route[i - 1], 'v.route[i - 1]'), b = must(v.route[i], 'v.route[i]'), n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y));
    assert.ok(n > 20, `${v.id}: route points are well apart, so the mage cannot stand on two at once`);
    for (let k = 0; k <= n; k++) {
      const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
      assert.ok(canStand(areaOf(v.area), x, y, feet), `${v.id}: leg ${i} is blocked at tile ${(x / TILE).toFixed(1)}, ${(y / TILE).toFixed(1)}`);
    }
  }
  for (const line of [v.talk.hello, v.talk.evening, v.talk.hurt, ...v.talk.day]) assert.ok(line.length > 0 && line.length <= 150, `${v.id}: "${line}" fits the box`);
  assert.ok(v.talk.day.length > 0 && v.role);
}
// no two villagers share a spot at either end of the day
for (const end of [0, -1]) {
  const spots = VILLAGERS.map(v => must(v.route.at(end), 'v.route.at(end)'));
  spots.forEach((p, i) => spots.forEach((q, j) => { if (i < j) assert.ok(Math.abs(p.x - q.x) >= 18 || Math.abs(p.y - q.y) >= 8, 'spots do not overlap'); }));
}

// by day everyone stands at work and nobody moves
let w = newWorld();
wait(w, 120);
for (const v of VILLAGERS) assert.deepEqual([must(actor(w, v.id), 'actor(w, v.id)').x, must(actor(w, v.id), 'actor(w, v.id)').y, must(actor(w, v.id), 'actor(w, v.id)').state], [must(v.route[0], 'v.route[0]').x, must(v.route[0], 'v.route[0]').y, 'idle']);

// in the evening they walk home along their routes, no faster than a villager walks, and stop there facing south
w.time.minutes = EVENING_STARTS;
let prev = VILLAGERS.map(v => ({ ...v.route[0] }));
let walked = 0;
for (let i = 0; i < LONG; i++) {
  stepWorld(w, IDLE);
  VILLAGERS.forEach((v, k) => {
    const a = must(actor(w, v.id), 'actor(w, v.id)');
    assert.ok(Math.hypot(a.x - must(must(prev[k], 'prev[k]').x, 'prev[k].x'), a.y - must(must(prev[k], 'prev[k]').y, 'prev[k].y')) <= VILLAGER_SPEED / STEP_HZ + 1e-9);
    if (a.state === 'walk') walked++;
    prev[k] = { x: a.x, y: a.y };
  });
}
assert.ok(walked > 0);
for (const v of VILLAGERS) {
  const a = must(actor(w, v.id), 'actor(w, v.id)'), home = must(v.route.at(-1), 'v.route.at(-1)');
  assert.deepEqual([a.x, a.y, a.state, a.dir], [home.x, home.y, 'idle', 'south'], `${v.id} is home`);
}
// and back to work when the morning hour comes round on the same day
w.time.minutes = MORNING_STARTS;
wait(w, LONG);
for (const v of VILLAGERS) assert.deepEqual([must(actor(w, v.id), 'actor(w, v.id)').x, must(actor(w, v.id), 'actor(w, v.id)').y], [must(v.route[0], 'v.route[0]').x, must(v.route[0], 'v.route[0]').y]);

// a villager who turns round mid-leg walks back the way they came
w = newWorld();
w.time.minutes = EVENING_STARTS;
wait(w, 150);
const wick = must(actor(w, 'wick'), "actor(w, 'wick')");
assert.equal(wick.x, 20.1 * TILE, 'Wick is still on the first leg, heading north');
assert.ok(wick.y < 16.5 * TILE && wick.dir === 'north');
w.time.minutes = 12 * 60;
wait(w, 10);
assert.equal(wick.x, 20.1 * TILE);
assert.equal(wick.dir, 'south');
wait(w, 150);
assert.deepEqual([wick.x, wick.y], [20.1 * TILE, 16.5 * TILE]);

// the mage in the way makes a villager wait, and they carry on once he moves
w = newWorld();
w.time.minutes = EVENING_STARTS;
w.mage.x = 20.1 * TILE; w.mage.y = 13 * TILE;
wait(w, LONG);
const waiting = must(actor(w, 'wick'), "actor(w, 'wick')");
// their feet (4 deep each) and the room a villager keeps from him (PERSONAL_SPACE, 8 more)
const short = w.mage.feet.halfD + waiting.feet.halfD + PERSONAL_SPACE.halfD;
assert.ok(waiting.y > w.mage.y + short - 1 && waiting.y < w.mage.y + short + 4 && waiting.state === 'idle', 'Wick waits just short of the mage');
w.mage.x = 13 * TILE;
wait(w, LONG);
assert.deepEqual([waiting.x, waiting.y], [20.1 * TILE, 11.2 * TILE]);

// a new morning puts everyone at work at once, and a hurt villager gets some HP back
w = newWorld();
w.time.minutes = EVENING_STARTS;
wait(w, 60);
let events: GameEvent[] = [];
landEffect(w, events, { tag: 'force', damage: 25 }, wild, { kind: 'actor', id: 'tobin' }, 0, 0);
assert.equal(must(actor(w, 'tobin'), "actor(w, 'tobin')").hp, 5);
w.time.day = 2; w.time.minutes = MORNING_STARTS;
events = stepWorld(w, IDLE);
assert.deepEqual(eventsOf(events, 'actor-healed').map(e => [e.actor, e.amount, e.source]), [['tobin', REST_HP, 'rest']]);
for (const v of VILLAGERS) {
  const spot = v.id === 'tobin' ? must(v.route.at(-1), 'v.route.at(-1)') : must(v.route[0], `${v.id}'s first stop`);
  assert.deepEqual([must(actor(w, v.id), 'actor(w, v.id)').x, must(actor(w, v.id), 'actor(w, v.id)').y], [spot.x, spot.y], `${v.id} starts the day in the right place`);
}
// a hurt villager stays home until they are whole: two more mornings for Tobin, or a heal from the mage
w.time.day = 3; stepWorld(w, IDLE);
assert.equal(must(actor(w, 'tobin'), "actor(w, 'tobin')").hp, 25);
wait(w, LONG);
assert.equal(must(actor(w, 'tobin'), "actor(w, 'tobin')").y, must(must(villagerRow('tobin'), "villagerRow('tobin')").route.at(-1), "villagerRow('tobin').route.at(-1)").y, 'still home');
play(w, 'tp 15.9 23.6; face n; rune 2; rune 3; cast; wait 60');
assert.equal(must(actor(w, 'tobin'), "actor(w, 'tobin')").hp, 30, 'the heal spell mends him');
w.mage.x = 13 * TILE; w.mage.y = 13 * TILE;
wait(w, LONG);
assert.deepEqual([must(actor(w, 'tobin'), "actor(w, 'tobin')").x, must(actor(w, 'tobin'), "actor(w, 'tobin')").y], [7.5 * TILE, 22.5 * TILE], 'and he goes back to the field');

// a morning never puts a villager on top of the mage: they start from the next point of their route
w = newWorld();
w.mage.x = must(must(villagerRow('maren'), "villagerRow('maren')").route[0], "villagerRow('maren').route[0]").x; w.mage.y = must(must(villagerRow('maren'), "villagerRow('maren')").route[0], "villagerRow('maren').route[0]").y + 3;
must(stateIn(w, 'town').actors.find(a => a.id === 'maren'), "stateIn(w, 'town').actors.find(a => a.id === 'maren')").x += 60;
w.time.day = 2;
stepWorld(w, IDLE);
const maren = must(actor(w, 'maren'), "actor(w, 'maren')");
assert.ok(canStand(areaOf('town'), maren.x, maren.y, maren.feet, [w.mage]), 'Maren is not standing in the mage');

// talking: the first line is a hello, later ones go round the daytime lines, and the villager turns to the mage
w = newWorld();
must(w.requests.byId['maren-washing'], 'her first job').status = 'closed'; // (she would ask that first)
events = play(w, 'tp 20.5 12.4; face e; interact');
const row = must(villagerRow('maren'), "villagerRow('maren')");
assert.deepEqual(eventsOf(events, 'talk'), [{ type: 'talk', villager: 'maren', line: told(w, row.talk.hello) }]);
assert.deepEqual(eventsOf(events, 'friendship'), [{ type: 'friendship', villager: 'maren', gained: CHAT_POINTS, points: CHAT_POINTS, hearts: 0 }]);
assert.equal(must(actor(w, 'maren'), "actor(w, 'maren')").dir, 'west');
const said = [1, 2, 3, 4].map(() => must(eventsOf(play(w, 'interact'), 'talk')[0], "eventsOf(play(w, 'interact'), 'talk')[0]").line);
assert.deepEqual(said, [...row.talk.day, must(row.talk.day[0], 'the first day line')].map(l => told(w, l)));
assert.equal(must(w.villagers.byId.maren, 'w.villagers.byId.maren').friendship, CHAT_POINTS, 'only the first talk of a day counts');
w.time.day = 2;
assert.equal(eventsOf(play(w, 'tp 20.5 12.4; face e; interact'), 'friendship').length, 1, 'and it counts again the next day');
// an evening line at home, and a hurt line when hurt
w.time.minutes = EVENING_STARTS;
wait(w, LONG);
assert.equal(must(eventsOf(play(w, 'tp 22.5 11.9; face n; interact'), 'talk')[0], "eventsOf(play(w, 'tp 22.5 11.9; face n; interact'), 'talk...").line, told(w, row.talk.evening));
landEffect(w, [], { tag: 'force', damage: 1 }, wild, { kind: 'actor', id: 'maren' }, 0, 0);
assert.equal(must(eventsOf(play(w, 'interact'), 'talk')[0], "eventsOf(play(w, 'interact'), 'talk')[0]").line, told(w, row.talk.hurt));
// talking to nobody, or to a monster, says nothing
assert.deepEqual(eventsOf(play(w, 'tp 5 5; interact'), 'talk'), []);

// hearts: 100 points each, never below none or above five
w = newWorld();
events = [];
addFriendship(w, events, 'fen', HEART_POINTS * 2 + 30);
assert.equal(hearts(w, 'fen'), 2);
addFriendship(w, events, 'fen', 100000);
assert.equal(hearts(w, 'fen'), MAX_HEARTS);
addFriendship(w, events, 'fen', 5);
assert.equal(events.length, 2, 'no event when nothing changed');
addFriendship(w, events, 'fen', -100000);
assert.deepEqual([hearts(w, 'fen'), must(w.villagers.byId.fen, 'w.villagers.byId.fen').friendship], [0, 0]);
addFriendship(w, events, 'nobody', 50);

// death: a villager at zero HP is gone for good, cannot be talked to, and makes no more friends
w = newWorld();
events = [];
landEffect(w, events, { tag: 'force', damage: 999 }, wild, { kind: 'actor', id: 'isolde' }, 0, 0);
assert.deepEqual(eventsOf(events, 'actor-died').map(e => [e.actor, e.kind]), [['isolde', 'villager']]);
assert.ok(villagerAlive(w, 'isolde'), 'until the next step');
stepWorld(w, IDLE);
assert.ok(!villagerAlive(w, 'isolde') && !actor(w, 'isolde') && villagerAlive(w, 'fen') && !villagerAlive(w, 'nobody'));
w.time.day = 2; w.time.minutes = EVENING_STARTS;
wait(w, LONG);
assert.ok(!actor(w, 'isolde'), 'she does not come back');
addFriendship(w, events = [], 'isolde', 50);
assert.deepEqual([events, must(w.villagers.byId.isolde, 'w.villagers.byId.isolde').friendship], [[], 0]);
assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and all of it saves');

console.log('villagers ok');
