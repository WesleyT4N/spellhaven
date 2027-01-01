// The dodge: where it ends, what it cannot pass, and what cannot hurt him in it.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../../src/dev/ascii';
import { vecOf, WALKER_FEET } from '../../src/game/actors';
import { canStand } from '../../src/game/area';
import { town } from '../../src/game/areas/town';
import { landEffect, TAGS } from '../../src/game/effects';
import { eventsOf, type GameEvent } from '../../src/game/events';
import { IDLE } from '../../src/game/intent';
import { DODGE_INVULN, DODGE_STEPS, dodgeSpeed } from '../../src/game/mage';
import { newWorld, stepWorld } from '../../src/game/world';
import { actorsHere, areaHere, stateIn } from '../../src/game/here';
import { must } from '../../src/must';
import { axis, check, dir, standable, STEP_DIST } from './kit';

check('a dodge from anywhere, any way, with anything held, never ends a step inside something or goes further than its curve',
  fc.tuple(standable, dir, fc.array(fc.tuple(axis, axis), { minLength: DODGE_STEPS + 12, maxLength: DODGE_STEPS + 12 }), fc.integer({ min: 0, max: 30 })), ([p, d, held, runUp]) => {
    const w = newWorld();
    w.monsters.calm = true; // this is about the dodge alone: a hit would pause it
    fc.pre(canStand(town, p.x, p.y, WALKER_FEET, actorsHere(w), w.mage));
    w.mage.x = p.x; w.mage.y = p.y;
    // a run-up first, so he goes into the dodge at any speed
    const v = vecOf(d);
    for (let i = 0; i < runUp; i++) stepWorld(w, { ...IDLE, x: Math.sign(v.x), y: Math.sign(v.y) });
    fc.pre(w.mage.area === 'town');
    const from = { x: w.mage.x, y: w.mage.y };
    let far = 0, left = false;
    held.forEach(([x, y], i) => {
      if (left) return;
      const before = { x: w.mage.x, y: w.mage.y };
      stepWorld(w, { ...IDLE, x, y, dodge: i === 0 });
      const m = w.mage;
      assert.ok(canStand(areaHere(w), m.x, m.y, m.feet, actorsHere(w), m), `standing in something: ${describe(w)}`);
      // the road out of town may carry him to another area mid-dodge: distances mean nothing across that
      if (m.area !== 'town' || w.crossing > 0) { left = true; return; }
      if (i < DODGE_STEPS) {
        assert.equal(m.state, 'dodge');
        far += dodgeSpeed(i);
        // each step is no longer than the curve allows, and never backwards along the dodge
        assert.ok(Math.hypot(m.x - before.x, m.y - before.y) <= dodgeSpeed(i) + 1e-9);
        if (i > 0) assert.ok((m.x - before.x) * m.vx >= 0 && (m.y - before.y) * m.vy >= 0);
      } else assert.notEqual(m.state, 'dodge');
    });
    if (!left) assert.ok(Math.hypot(w.mage.x - from.x, w.mage.y - from.y) <= far + 12 * STEP_DIST + 1e-6);
  });

check('a dodge cannot be used to get somewhere walking cannot: he stays on the same side of every wall',
  fc.tuple(standable, dir), ([p, d]) => {
    // dodge, then walk straight back the other way for long enough: with nothing in between he passes his start,
    // and a wall he hit on the way out cannot now be behind him
    const w = newWorld();
    stateIn(w, 'town').actors = [];
    w.mage.x = p.x; w.mage.y = p.y; w.mage.dir = d;
    const path: Array<{ x: number; y: number }> = [{ ...p }];
    stepWorld(w, { ...IDLE, dodge: true });
    // the path stops if the road out of town carries him to another area
    if (w.mage.area === 'town') path.push({ x: w.mage.x, y: w.mage.y });
    for (let i = 1; i < DODGE_STEPS && w.mage.area === 'town'; i++) { stepWorld(w, IDLE); if (w.mage.area === 'town') path.push({ x: w.mage.x, y: w.mage.y }); }
    // every point between two steps of the dodge is ground he could have stood on, checked every half pixel
    for (let i = 1; i < path.length; i++) {
      const a = must(path[i - 1], 'path[i - 1]'), b = must(path[i], 'path[i]'), n = Math.ceil(Math.max(Math.abs(b.x - a.x), Math.abs(b.y - a.y)) * 2);
      for (let k = 1; k < n; k++) {
        const x = a.x + (b.x - a.x) * k / n, y = a.y + (b.y - a.y) * k / n;
        // one axis moves first inside a piece, so allow the corner of either order
        assert.ok(canStand(town, x, y, WALKER_FEET) || canStand(town, x, a.y, WALKER_FEET) || canStand(town, a.x, y, WALKER_FEET)
          || canStand(town, x, b.y, WALKER_FEET) || canStand(town, b.x, y, WALKER_FEET), `dodged through something at ${x},${y}`);
      }
    }
  });

check('nothing hurts the mage in the first part of a dodge, whenever it lands',
  fc.tuple(fc.integer({ min: 0, max: DODGE_INVULN - 1 }), fc.integer({ min: 1, max: 500 }), fc.constantFrom(...TAGS)), ([at, damage, tag]) => {
    const w = newWorld();
    w.monsters.calm = true;
    const events: GameEvent[] = [];
    stepWorld(w, { ...IDLE, dodge: true });
    for (let i = 0; i < at; i++) stepWorld(w, IDLE);
    landEffect(w, events, { tag, damage }, { id: 'x', team: 'wild' }, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
    assert.equal(w.mage.hp, w.mage.maxHp);
    assert.equal(eventsOf(events, 'actor-hurt').length, 0);
    // and once the window has passed, the same hit lands
    for (let i = at; i < DODGE_INVULN; i++) stepWorld(w, IDLE);
    landEffect(w, events, { tag, damage }, { id: 'x', team: 'wild' }, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
    assert.ok(w.mage.hp < w.mage.maxHp);
  });
