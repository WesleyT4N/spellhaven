// The day loop and saves: the clock, sleeping, waking, and what a save holds.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../../src/dev/ascii';
import { canStand } from '../../src/game/area';
import { town } from '../../src/game/areas/town';
import { eventsOf, type GameEvent } from '../../src/game/events';
import { IDLE, type Intent } from '../../src/game/intent';
import { loadSave, saveText } from '../../src/game/save';
import { DAY_END, DAY_START, isDefenseDay, LATE_WAKE } from '../../src/game/calendar';
import { HOME_AREA, nearBed, STEPS_PER_MINUTE } from '../../src/game/time';
import { newWorld, stepWorld, WORLD_VERSION, type World } from '../../src/game/world';
import { actorsHere, stateIn } from '../../src/game/here';
import { must } from '../../src/must';
import { RUNS } from '../helpers/depth';
import { axis, check, clock, seed } from './kit';

/** A session that also tries to sleep now and then, sometimes standing at the bed. */
const nights: fc.Arbitrary<Array<{ intent: Intent; toBed: boolean }>> = fc.array(fc.record({
  hold: fc.integer({ min: 1, max: 90 }), x: axis, y: axis, cast: fc.boolean(),
  sleep: fc.constantFrom(false, false, true), toBed: fc.boolean(),
}), { minLength: 1, maxLength: 30 }).map(parts => parts.flatMap(p => {
  const held: Intent = { ...IDLE, x: p.x, y: p.y };
  return [{ intent: { ...held, rune: p.cast ? 0 : null }, toBed: false }, { intent: { ...held, cast: p.cast && !p.sleep, sleep: p.sleep }, toBed: p.sleep && p.toBed }, ...Array.from({ length: p.hold - 1 }, () => ({ intent: held, toBed: false }))];
}));
/** A world at a random time of day, part way through casting and spending. */
const worldAt = (s: number, c: { minutes: number; tick: number }): World => {
  const w = newWorld(s);
  w.time.minutes = c.minutes; w.time.tick = c.tick;
  return w;
};

check('time only runs forward, a day never passes 1 AM, and every morning finds the mage home and whole',
  fc.tuple(seed, clock, nights), ([s, c, steps]) => {
    const w = worldAt(s, c);
    for (const { intent, toBed } of steps) {
      if (isDefenseDay(w.time.day)) break; // that day ends its own way: see the defense night's properties
      if (toBed) { w.mage.area = HOME_AREA; w.mage.x = 5.6 * 32; w.mage.y = 5.4 * 32; w.mage.state = 'idle'; w.mage.casting = null; }
      w.mage.mana = Math.max(0, w.mage.mana - 3); w.mage.hp = Math.max(1, w.mage.hp - 2); // spent before bed
      const before = { ...w.time }, atBed = nearBed(w), held = w.crossing > 0;
      const events = stepWorld(w, intent);
      // on his way through an exit the clock stands still with everything else
      if (held) { assert.deepEqual(w.time, before); continue; }
      const ended = eventsOf(events, 'day-ended'), started = eventsOf(events, 'day-started');
      const t = w.time;
      assert.ok(Number.isInteger(t.minutes) && t.minutes >= DAY_START && t.minutes < DAY_END, `clock out of the day: ${describe(w)}`);
      assert.ok(Number.isInteger(t.tick) && t.tick >= 0 && t.tick < STEPS_PER_MINUTE);
      assert.equal(ended.length, started.length);
      assert.ok(ended.length <= 1);
      if (!ended.length) {
        // an ordinary step: the same day, exactly one step later
        assert.equal(t.day, before.day);
        assert.equal(t.minutes * STEPS_PER_MINUTE + t.tick, before.minutes * STEPS_PER_MINUTE + before.tick + 1);
        continue;
      }
      // a day ended only because he slept at a bed or the clock reached 1 AM, and the next one is set up whole
      const slept = must(ended[0], 'ended[0]').reason === 'slept';
      assert.ok(slept ? !!intent.sleep && atBed : before.minutes === DAY_END - 1 && before.tick === STEPS_PER_MINUTE - 1);
      assert.deepEqual([must(ended[0], 'ended[0]').day, must(started[0], 'started[0]').day, t.day], [before.day, before.day + 1, before.day + 1]);
      assert.deepEqual([t.minutes, t.late, must(started[0], 'started[0]').late], slept ? [DAY_START, false, false] : [LATE_WAKE, true, true]);
      // (the rest of the waking step still runs: a cast pressed on it has already cost its mana, and the slow
      // regeneration may have ticked once)
      const woke = slept ? w.mage.maxMana : Math.floor(w.mage.maxMana / 2);
      assert.equal(w.mage.hp, w.mage.maxHp);
      assert.ok(eventsOf(events, 'cast-start').length ? w.mage.mana <= woke : w.mage.mana >= woke && w.mage.mana <= Math.min(w.mage.maxMana, woke + 1), `mana ${w.mage.mana} on waking`);
      assert.equal(w.mage.area, HOME_AREA);
      assert.ok(canStand(town, w.mage.x, w.mage.y, w.mage.feet, actorsHere(w), w.mage), `woke inside something: ${describe(w)}`);
      assert.equal(w.spells.shots.length, 0);
      assert.equal(w.mage.state === 'cast', w.mage.casting !== null);
    }
  });

check('left alone, a day ends at 1 AM to the step, however far in it began', fc.tuple(seed, clock), ([s, c]) => {
  const w = worldAt(s, c);
  const left = (DAY_END - c.minutes) * STEPS_PER_MINUTE - c.tick;
  for (let i = 1; i < left; i++) assert.equal(stepWorld(w, IDLE).length, 0);
  // the morning's own events may follow (requests opening), but the day turns first and exactly once
  assert.deepEqual(stepWorld(w, IDLE).map(e => e.type).filter(t => t.startsWith('day-')), ['day-ended', 'day-started']);
}, Math.min(RUNS, 30));

check('save text loads back as the same game at any moment, and plays on identically through a night',
  fc.tuple(seed, clock, nights, fc.nat()), ([s, c, steps, cut]) => {
    const at = cut % (steps.length + 1);
    const a = worldAt(s, c);
    const go = (w: World, part: typeof steps): GameEvent[] => part.flatMap(({ intent, toBed }) => {
      if (toBed) { w.mage.area = HOME_AREA; w.mage.x = 5.6 * 32; w.mage.y = 5.4 * 32; w.mage.state = 'idle'; w.mage.casting = null; }
      return stepWorld(w, intent);
    });
    go(a, steps.slice(0, at));
    const b = loadSave(saveText(a));
    assert.ok(b, 'the save loads');
    assert.deepEqual(b, a);
    assert.deepEqual(go(b, steps.slice(at)), go(a, steps.slice(at)));
    assert.deepEqual(b, a);
  });

// (a damaged save that is still well-formed can load with a bad value inside it: loadSave checks the envelope,
// the version and the few fields the game cannot start without, not every field)
check('reading a save never throws, whatever the text, and gives a World of this version or nothing',
  fc.oneof(fc.string(), fc.json(), fc.tuple(seed, fc.nat(), fc.string({ maxLength: 8 })).map(([s, at, junk]) => {
    // a real save with a piece overwritten
    const text = saveText(newWorld(s)), i = at % text.length;
    return text.slice(0, i) + junk + text.slice(i + junk.length);
  })), text => {
    const w = loadSave(text);
    if (w) assert.ok(w.version === WORLD_VERSION && Number.isFinite(w.mage.x) && stateIn(w, w.mage.area).actors.length >= 0 && w.time.day >= 1);
  });
