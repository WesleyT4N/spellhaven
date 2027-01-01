// The living ground and the tide: fire, ditches, the sea and its banks.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { alive, isPillar, type Actor, type Dir, BANKED } from '../../src/game/actors';
import { roomNear, terrainAtPx, TERRAINS, TILE } from '../../src/game/area';
import { areaOf } from '../../src/game/areas';
import { areaIn, areaHere, stateHere, stateIn } from '../../src/game/here';
import { MAX_RUNES, SHAPE_IDS } from '../../src/game/data/spells';
import { LAND } from '../../src/game/data/land';
import { openWater, tallMask } from '../../src/game/land';
import { IDLE } from '../../src/game/intent';
import { loadSave, saveText } from '../../src/game/save';
import { DAY_END, DAY_START } from '../../src/game/calendar';
import { newWorld, stepWorld } from '../../src/game/world';
import { must } from '../../src/must';
import { HIGH_LEVEL, holdsWater, lowestAt, tideFalling, tideLevel } from '../../src/game/tide';
import { beach, CREEK_NECK } from '../../src/game/areas/beach';
import { check, seed, session } from './kit';

check('the tide never leaves anyone in the sea: whatever the hour, however the clock jumps and whatever walls rise, every walker on the beach ends each step on dry ground, the sea covers only sand, and a bank stands only on ground the tide can reach, until it has gone back past',
  fc.tuple(seed, fc.integer({ min: DAY_START, max: DAY_END - 120 }), fc.constantFrom<[number, number]>([CREEK_NECK.x, CREEK_NECK.y - 0.8], [15, 20.4], [22, 9], [30, 21]), session, fc.nat(), fc.integer({ min: 0, max: 300 })),
  ([s, minutes, [tx, ty], steps, at, jump]) => {
    const w = newWorld(s);
    w.mage.area = 'beach';
    w.time.minutes = minutes;
    const p = roomNear(areaIn(w, 'beach'), tx * TILE, ty * TILE, w.mage.feet, stateIn(w, 'beach').actors);
    w.mage.x = p.x; w.mage.y = p.y;
    const sand = TERRAINS.indexOf('sand'), jumpAt = at % steps.length;
    steps.forEach((i, n) => {
      // the clock moved on by hand partway (a jump save, a cheat): the sea may now be far over where anyone stood
      if (n === jumpAt) w.time.minutes = Math.min(DAY_END - 2, w.time.minutes + jump);
      stepWorld(w, i);
      if (w.mage.area !== 'beach') return;
      const area = areaHere(w), here = stateHere(w).actors.filter(a => alive(a) && a.kind !== 'obstacle');
      for (const a of [w.mage, ...here]) assert.notEqual(terrainAtPx(area, a.x, a.y), 'water', `${a.id} stands in the sea at ${a.x}, ${a.y}`);
      for (let c = 0; c < area.corners.length; c++) if (area.corners[c] !== beach.corners[c]) assert.ok(beach.corners[c] === sand && area.corners[c] === TERRAINS.indexOf('water'), 'the tide only ever covers sand');
      const level = tideLevel(w.time.minutes), walls = new Map<string, Actor[]>();
      for (const a of stateHere(w).actors) if (isPillar(a) && alive(a) && a.state === BANKED) { const k = a.id.replace(/-\d+$/, ''); walls.set(k, [...walls.get(k) ?? [], a]); }
      for (const wall of walls.values()) {
        assert.ok(wall.every(holdsWater), 'only an Earth wall banks');
        const low = Math.min(...wall.map(a => lowestAt(beach, a.x, a.y)));
        assert.ok(low < HIGH_LEVEL, 'a bank holds ground the tide can reach');
        assert.ok(!(tideFalling(w.time.minutes) && level < low), 'a bank the sea has gone back past comes down');
      }
    });
  });

check('the ground keeps its books: whatever is cast at it, a cell is never burning and burned or dug at once, fire only stands where tall grass grew, a ditch holds no more than a pond gives and only on ground that can be dug, the mage is never hurt by it, every fire ends, and the save keeps it',
  fc.tuple(seed, fc.constantFrom<[string, number, number]>(['town', 15, 17], ['town', 9.6, 22.6], ['town', 38.4, 14.6], ['forest', 27.6, 12.4], ['forest', 33, 14]),
    fc.array(fc.record({ runes: fc.array(fc.nat(3), { minLength: 1, maxLength: MAX_RUNES }), shape: fc.constantFrom(...SHAPE_IDS), dir: fc.constantFrom<Dir>('north', 'east', 'south', 'west'), wait: fc.integer({ min: 1, max: 120 }) }), { minLength: 1, maxLength: 8 })),
  ([s, [area, tx, ty], casts]) => {
    const w = newWorld(s), a = areaOf(area), tall = must(tallMask(a), area);
    w.mage.area = area;
    stateIn(w, area).actors = [];
    const p = roomNear(a, tx * TILE, ty * TILE, w.mage.feet, []);
    w.mage.x = p.x; w.mage.y = p.y;
    const good = (): void => {
      const land = w.land.areas[area];
      if (!land) return;
      for (const [key, left] of Object.entries(land.fire)) {
        assert.ok(tall[Number(key)] === 1 && left > 0 && left <= LAND.burn, 'fire stands in tall grass and burns down');
        assert.ok(land.ash[key] === undefined && land.ditch[key] === undefined, 'a burning cell is neither ash nor ditch');
      }
      const ditches = Object.entries(land.ditch);
      assert.ok(ditches.length <= LAND.ditches);
      for (const [key, level] of ditches) {
        assert.ok(level >= 0 && level <= LAND.full && !openWater(area, Number(key)));
        assert.equal(land.ash[key], undefined, 'a ditch is not ash');
      }
    };
    for (const c of casts) {
      w.mage.dir = c.dir; w.mage.mana = w.mage.maxMana;
      for (const rune of c.runes) stepWorld(w, { ...IDLE, rune });
      stepWorld(w, { ...IDLE, shape: c.shape, cast: true });
      for (let i = 0; i < c.wait; i++) { stepWorld(w, IDLE); good(); }
    }
    assert.deepEqual(loadSave(saveText(w)), w);
    for (let i = 0; i < 60 * 60 && Object.keys(w.land.areas[area]?.fire ?? {}).length; i++) stepWorld(w, IDLE);
    good();
    assert.equal(Object.keys(w.land.areas[area]?.fire ?? {}).length, 0, 'every fire ends');
    assert.equal(w.mage.hp, w.mage.maxHp);
  });
