// Requests: each ends once, pays once, and the map follows.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { alive } from '../../src/game/actors';
import { canStand } from '../../src/game/area';
import { areaIn, stateIn } from '../../src/game/here';
import { town } from '../../src/game/areas/town';
import { addItem, countItem } from '../../src/game/bag';
import { ALL_REQUESTS, requestRow, type Goal } from '../../src/game/data/requests';
import { RUNES } from '../../src/game/data/runes';
import { spellRow } from '../../src/game/data/spells';
import type { GameEvent } from '../../src/game/events';
import { VILLAGERS } from '../../src/game/data/villagers';
import { IDLE, type Intent } from '../../src/game/intent';
import { leaves } from '../../src/game/goals';
import { noteDeed, requestProgress, type RequestStatus } from '../../src/game/requests';
import { propStage } from '../../src/game/stages';
import { DISCOVERY_XP, SHAPE_XP } from '../../src/game/runes';
import { hearts, MAX_HEARTS } from '../../src/game/villagers';
import { newWorld, stepWorld, type World } from '../../src/game/world';
import { must } from '../../src/must';
import { propStateOf } from '../../src/game/states';
import { check, seed, stretch } from './kit';

/** Spots a request is solved from: in front of each thing a request is about and each villager, and by the board. */
const requestSpots = [
  [18, 15.15, 'east'], [6.5, 22.35, 'north'], [5, 22.6, 'north'], [18.6, 12.7, 'north'], [10, 25.1, 'north'], [32.2, 11.5, 'north'], [36, 14.6, 'north'],
  [17.6, 10.4, 'north'], [20.2, 23.7, 'north'], [24.1, 11.9, 'north'], [20.1, 17.1, 'north'], [7.5, 23.1, 'north'], [21.3, 13, 'north'], [25.4, 13.8, 'north'], [34.66, 10.66, 'north'], [26.7, 12.7, 'north'],
] as const;
const requestOp = fc.oneof(
  { weight: 9, arbitrary: fc.record({ kind: fc.constant('cast' as const), spot: fc.nat(requestSpots.length - 1), runes: fc.array(runeIndexOf(), { minLength: 1, maxLength: 2 }) }) },
  { weight: 4, arbitrary: fc.record({ kind: fc.constant('talk' as const), spot: fc.nat(requestSpots.length - 1) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('take' as const), id: fc.constantFrom(...ALL_REQUESTS.map(r => r.id), 'no-such-request') }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('give' as const), item: fc.constantFrom('firewood', 'thorn', 'fish', 'potion-red', 'herb', 'shroom', 'ore'), n: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('night' as const), days: fc.integer({ min: 1, max: 2 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('deed' as const), deed: fc.constantFrom('ward-east-gate', 'ward-south-gate') }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('kill' as const), who: fc.nat(VILLAGERS.length - 1) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('play' as const), part: stretch }) },
);
/**
 * A goal's progress read the plain way, each part making its own answer: 'all' adds its parts up and 'any' takes the
 * part furthest along. The rules keep one tally and make nothing (they ask every step), and must agree with this.
 */
function plainProgress(w: World, area: string, goal: Goal, counts: readonly number[], at = { i: 0 }): { done: number; of: number } {
  if (goal.kind === 'all' || goal.kind === 'any') {
    const parts = goal.of.map(g => plainProgress(w, area, g, counts, at));
    if (goal.kind === 'all') return { done: parts.reduce((n, p) => n + p.done, 0), of: parts.reduce((n, p) => n + p.of, 0) };
    return parts.reduce((best, p) => p.done / p.of > best.done / best.of ? p : best);
  }
  const n = counts[at.i++] ?? 0;
  if (goal.kind === 'quench') return { done: n, of: Math.max(1, n + goal.props.filter(p => propStateOf(w, area, p) === 'burning').length) };
  if (goal.kind === 'stage') return { done: Number(propStage(w, area, goal.prop) === goal.stage), of: 1 };
  if (goal.kind === 'tide') return { done: Math.min(1, n), of: 1 };
  const of = goal.kind === 'tag' ? goal.count ?? 1 : goal.kind === 'items' || goal.kind === 'defeat' ? goal.count : goal.kind === 'push' ? goal.dist : 1;
  const have = goal.kind === 'items' ? countItem(w.bag, goal.item) : goal.kind === 'deed' ? Number(w.requests.deeds.includes(goal.deed)) : n;
  return { done: Math.min(of, Math.floor(have)), of };
}
function runeIndexOf(): fc.Arbitrary<number> { return fc.integer({ min: 0, max: RUNES.length - 1 }); }

check('requests keep their books: each ends once and stays ended, pays exactly its reward once, and the map follows',
  fc.tuple(seed, fc.integer({ min: 1, max: 6 }), fc.array(requestOp, { minLength: 1, maxLength: 30 }), fc.boolean()), ([s, day, ops, dailies]) => {
    const w = newWorld(s);
    w.requests.dailyJobs = dailies; // with and without the small daily jobs, which can come round again
    w.time.day = day; // start anywhere in the week, so the later requests are played as often as the first
    w.monsters.calm = true;
    w.progress.xp = 30; // every rune
    const ended: Record<string, RequestStatus> = {};
    let gold = 0, xp = w.progress.xp;
    const mixes = new Set<string>(); // the sets of runes cast so far, in any shape
    const hearts0: Record<string, number> = {};
    const settle = (events: GameEvent[]): void => {
      for (const e of events) {
        // a daily job can be asked again on a later morning: each asking ends once
        if (e.type === 'request-opened' && must(requestRow(e.request), 'requestRow(e.request)').daily) delete ended[e.request];
        if (e.type === 'request-done' || e.type === 'request-failed') {
          assert.equal(ended[e.request], undefined, `${e.request} ends once`);
          ended[e.request] = e.type === 'request-done' ? 'done' : e.reason === 'spoiled' ? 'failed' : e.reason;
        }
        if (e.type === 'request-done') {
          const row = must(requestRow(e.request), 'requestRow(e.request)');
          gold += row.reward.gold ?? 0; xp += row.reward.xp ?? 0;
          hearts0[row.from] = (hearts0[row.from] ?? 0) + row.hearts;
        }
        if (e.type === 'spell-discovered') { const mix = spellRow(e.spell).runes.join(); xp += mixes.has(mix) ? SHAPE_XP : DISCOVERY_XP; mixes.add(mix); }
        if (e.type === 'request-taken') assert.equal(w.requests.byId[e.request]?.taken, true);
      }
      assert.equal(w.progress.gold, gold, 'gold is exactly what finished requests paid');
      assert.equal(w.progress.xp, xp, 'and so is XP, with discoveries');
      for (const row of ALL_REQUESTS) {
        const st = w.requests.byId[row.id];
        if (!st) { assert.equal(ended[row.id], undefined); continue; }
        // (a daily job nobody took comes off the board with nothing reported)
        if (!(row.daily && !st.taken && st.status === 'expired')) assert.equal(st.status, ended[row.id] ?? 'open', `${row.id}: its record agrees with what was reported`);
        assert.equal(st.counts.length, leaves(row.goal).length);
        assert.ok(st.counts.every(n => Number.isFinite(n) && n >= 0));
        const p = requestProgress(w, row.id);
        assert.ok(p.of > 0 && p.done >= 0 && p.done <= p.of);
        assert.deepEqual(p, plainProgress(w, row.area, row.goal, st.counts), `${row.id}: its progress is the plain reading of its goal`);
        if (st.status === 'done') assert.ok(st.taken && st.ended >= st.opened);
        if (st.status === 'open') assert.ok(w.time.day >= st.opened && w.time.day <= st.opened + row.openDays - 1 || w.requests.day !== w.time.day, `${row.id} is open only on its days`);
        // what a request puts on the map is there exactly while the request is open
        if (row.spawn) assert.equal(stateIn(w, row.area).actors.some(a => a.id === must(row.spawn, 'row.spawn').id && alive(a)), st.status === 'open', `${row.id}: its ${row.spawn.id}`);
      }
      // the daily jobs: none unless the world has them, and never more than one on the board and one asked at a time
      const jobs = ALL_REQUESTS.filter(r => r.daily && w.requests.byId[r.id]?.status === 'open');
      if (!dailies) assert.ok(ALL_REQUESTS.every(r => !r.daily || !w.requests.byId[r.id]), 'no daily jobs in a world without them');
      assert.ok(jobs.filter(r => r.source === 'board').length <= 1 && jobs.filter(r => r.source === 'talk').length <= 1, `daily jobs open: ${jobs.map(r => r.id)}`);
      // every prop is in a stage it has a look for, and stages are only set on props that have them
      for (const p of town.props) assert.ok(propStage(w, 'town', p.id) <= (p.stages?.length ?? 0), `${p.id} stage ${propStage(w, 'town', p.id)}`);
      // friendship: a villager has at least the hearts their finished requests paid (talking adds a little more)
      for (const v of VILLAGERS) if (!must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]').dead) assert.ok(hearts(w, v.id) >= Math.min(MAX_HEARTS, Math.floor(hearts0[v.id] ?? 0)));
      assert.deepEqual(JSON.parse(JSON.stringify(w.requests)), w.requests);
    };
    const run = (steps: Intent[]): void => { for (const i of steps) settle(stepWorld(w, i)); };
    const wait = (n: number): Intent[] => Array.from({ length: n }, () => IDLE);
    for (const op of ops) {
      if (op.kind === 'cast' || op.kind === 'talk') {
        const [tx, ty, d] = must(requestSpots[op.spot], 'a request spot');
        if (canStand(areaIn(w, 'town'), tx * 32, ty * 32, w.mage.feet, stateIn(w, 'town').actors)) { w.mage.area = 'town'; w.mage.x = tx * 32; w.mage.y = ty * 32; }
        w.mage.dir = d;
        w.mage.mana = w.mage.maxMana;
        if (op.kind === 'talk') run([{ ...IDLE, interact: true }, ...wait(2)]);
        else run([...op.runes.map(rune => ({ ...IDLE, rune })), { ...IDLE, cast: true }, ...wait(90)]);
      } else if (op.kind === 'take') run([{ ...IDLE, take: op.id }]);
      else if (op.kind === 'give') addItem(w.bag, op.item, op.n);
      else if (op.kind === 'night') { w.time.day += op.days; run(wait(2)); }
      else if (op.kind === 'deed') { noteDeed(w, op.deed); run(wait(1)); }
      else if (op.kind === 'kill') { const a = stateIn(w, 'town').actors.find(o => o.id === must(VILLAGERS[op.who], 'VILLAGERS[op.who]').id); if (a) a.hp = 0; run(wait(2)); }
      else run(Array.from({ length: op.part.hold }, () => ({ ...IDLE, x: op.part.x, y: op.part.y })));
    }
  });
