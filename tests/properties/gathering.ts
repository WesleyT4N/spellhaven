// What the land gives: gathering spots, drops on the ground, the garden and wood cutting.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { DIRS, vecOf } from '../../src/game/actors';
import { areaH, areaW, canStand, roomNear, TILE } from '../../src/game/area';
import { AREAS, areaOf } from '../../src/game/areas';
import { areaIn, stateIn } from '../../src/game/here';
import { addItem, countItem, HOME, removeItem } from '../../src/game/bag';
import { ripe } from '../../src/game/gather';
import { ITEMS } from '../../src/game/data/items';
import { plantRow } from '../../src/game/data/plants';
import { eventsOf, type GameEvent } from '../../src/game/events';
import { IDLE, type Intent } from '../../src/game/intent';
import { cropRow } from '../../src/game/data/crops';
import { canPlot, MAX_PLOTS, plotKey } from '../../src/game/garden';
import { treeRow } from '../../src/features/timber/rules/tables';
import { cutsIn, felled, standsOn } from '../../src/features/timber/rules/timber';
import { liveSteps } from '../../src/game/hitFeel';
import { loadSave, saveText } from '../../src/game/save';
import { DAY_END } from '../../src/game/calendar';
import { STEPS_PER_MINUTE } from '../../src/game/time';
import { newWorld, stepWorld } from '../../src/game/world';
import { REACH, REACH_RADIUS } from '../../src/game/reach';
import { useHint } from '../../src/game/useHint';
import { must } from '../../src/must';
import { jsonCopy } from '../helpers/json';
import { dropsIn, PIECE_FEET, PULL, SETTLE, spill } from '../../src/game/drops';
import { check, dir, owned, seed, session } from './kit';

/** Every gathering spot in the game. */
const spots = Object.values(AREAS).flatMap(a => a.props.filter(p => p.plant).map(p => ({ area: a.id, prop: p })));
const gatherOp = fc.oneof(
  { weight: 5, arbitrary: fc.record({ kind: fc.constant('pick' as const), spot: fc.nat(spots.length - 1), face: fc.constantFrom(...DIRS) }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant('night' as const), days: fc.integer({ min: 1, max: 3 }) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('save' as const) }) },
  { weight: 1, arbitrary: fc.record({ kind: fc.constant('sell' as const), item: fc.constantFrom('herb', 'shroom'), n: fc.integer({ min: 1, max: 3 }) }) },
);
check('a gathering spot pays out exactly when it is ripe, whichever way he faces beside it, grows back on its day, and the bag holds what the events say',
  fc.tuple(seed, fc.array(gatherOp, { maxLength: 60 })), ([s, ops]) => {
    let w = newWorld(s);
    for (const a of Object.keys(w.areas)) stateIn(w, a).actors = []; // nobody standing on a spot
    // (the staff is in the bag from the start)
    const pickedDay = new Map<string, number>(), have: Record<string, number> = { staff: 1 };
    for (const op of ops) {
      if (op.kind === 'night') { w.time.day += op.days; continue; }
      if (op.kind === 'save') { w = jsonCopy(w); continue; }
      if (op.kind === 'sell') {
        const inBag = countItem(w.bag, op.item), ok = removeItem(w.bag, op.item, op.n);
        assert.equal(ok, inBag >= op.n);
        if (ok) have[op.item] = must(have[op.item], 'have[op.item]') - op.n;
        continue;
      }
      // stand just south of the spot, facing any way, and press interact: he gets it, and ends up facing it
      const { area, prop } = must(spots[op.spot], 'a plant spot'), row = plantRow(must(prop.plant, 'prop.plant')), id = `${area}:${prop.id}`;
      w.mage.area = area; w.mage.x = prop.x; w.mage.y = prop.y + REACH; w.mage.dir = op.face;
      const last = pickedDay.get(id);
      const shouldBeRipe = last === undefined || w.time.day >= last + row.regrowDays;
      assert.equal(ripe(w, area, prop), shouldBeRipe);
      const events = stepWorld(w, { ...IDLE, interact: true });
      const v = vecOf(w.mage.dir);
      assert.ok(Math.hypot(w.mage.x + v.x * REACH - prop.x, w.mage.y + v.y * REACH - prop.y) < REACH_RADIUS, `he ends up facing the spot, not ${w.mage.dir}`);
      const got = eventsOf(events, 'gathered');
      assert.equal(got.length, shouldBeRipe ? 1 : 0, shouldBeRipe ? 'a ripe spot pays out' : 'a picked spot gives nothing');
      if (shouldBeRipe) {
        assert.ok(must(got[0], 'got[0]').prop === prop.id && must(got[0], 'got[0]').item === row.item && Number.isInteger(must(got[0], 'got[0]').count) && must(got[0], 'got[0]').count >= row.min && must(got[0], 'got[0]').count <= row.max);
        assert.deepEqual(eventsOf(events, 'dropped').map(e => [e.item, e.count, e.x, e.y]), [[row.item, must(got[0], 'got[0]').count, prop.x, prop.y]], 'it spills where it grew');
        have[row.item] = (have[row.item] ?? 0) + must(got[0], 'got[0]').count;
        pickedDay.set(id, w.time.day);
        assert.ok(!ripe(w, area, prop), 'it is picked now');
      } else assert.equal(eventsOf(events, 'dropped').length, 0);
      // (what was spilled lies on the ground until he comes near it, and once he does it is in the bag)
      for (const item of ITEMS) assert.equal(owned(w, item.id), have[item.id] ?? 0, `the bag's and the ground's ${item.id} count`);
      for (const [item, n] of Object.entries(w.bag.trip)) assert.ok(n > 0 && n <= countItem(w.bag, item), 'the trip is part of the bag');
      // picking one spot never changes another
      for (const o of spots) if (o !== spots[op.spot]) {
        const d = pickedDay.get(`${o.area}:${o.prop.id}`);
        assert.equal(ripe(w, o.area, o.prop), d === undefined || w.time.day >= d + plantRow(must(o.prop.plant, 'o.prop.plant')).regrowDays);
      }
    }
    // home again: one step there ends the trip, and the bag and the ground keep everything
    w.mage.area = HOME; w.mage.x = areaOf(HOME).start.x; w.mage.y = areaOf(HOME).start.y;
    stepWorld(w, IDLE);
    assert.deepEqual(w.bag.trip, {});
    for (const item of ITEMS) assert.equal(owned(w, item.id), have[item.id] ?? 0);
  });

check('drops keep their books: a spilled piece is on the ground or in the bag and never both, never rests inside anything, flies only once it has landed and settled near him, and walking up to every piece gets all of it',
  fc.tuple(seed, fc.constantFrom('forest', 'beach', 'town'),
    fc.array(fc.record({ fx: fc.double({ min: 0, max: 1, noNaN: true }), fy: fc.double({ min: 0, max: 1, noNaN: true }), item: fc.constantFrom('herb', 'wood', 'shell'), count: fc.integer({ min: 1, max: 7 }), lean: fc.boolean() }), { minLength: 1, maxLength: 6 }),
    session), ([s, areaId, spills, steps]) => {
    const w = newWorld(s), area = areaOf(areaId);
    for (const a of Object.keys(w.areas)) stateIn(w, a).actors = [];
    w.monsters.calm = true;
    const at = roomNear(area, area.start.x, area.start.y, w.mage.feet);
    w.mage.area = areaId; w.mage.x = at.x; w.mage.y = at.y;
    for (const sp of spills) {
      const x = sp.fx * areaW(area), y = sp.fy * areaH(area);
      if (!canStand(area, x, y, PIECE_FEET)) continue;
      spill(w, [], sp.item, sp.count, x, y, sp.lean ? w.mage : undefined);
    }
    const items = ['herb', 'wood', 'shell'];
    const ids = new Set<number>();
    for (const d of w.drops.list) { assert.ok(!ids.has(d.id), 'every piece has its own id'); ids.add(d.id); }
    const check1 = (events: GameEvent[], before: Record<string, number>): void => {
      for (const item of items) {
        const spilt = eventsOf(events, 'dropped').filter(e => e.item === item).reduce((n, e) => n + e.count, 0);
        assert.equal(owned(w, item), (before[item] ?? 0) + spilt, `nothing of ${item} is lost or made`);
      }
      for (const e of eventsOf(events, 'drop-collected')) assert.ok(eventsOf(events, 'granted').some(g => g.reward.items?.some(i => i.item === e.item && i.count === e.count)), 'a caught piece is paid out');
      for (const d of w.drops.list) {
        assert.ok(d.count > 0 && Number.isFinite(d.x) && Number.isFinite(d.y) && d.h >= 0);
        if (d.flying > 0) assert.ok(d.bounces > 0 && d.t >= SETTLE, 'only a piece that landed and settled flies');
        else if (d.area === w.mage.area) assert.ok(canStand(area, d.x, d.y, PIECE_FEET), `a piece at ${d.x},${d.y} is inside something`);
      }
      for (const e of eventsOf(events, 'drop-pulled')) assert.ok(Math.hypot(e.x - w.mage.x, e.y - w.mage.y) <= PULL + 0.001, 'pulled only from near him');
    };
    for (const i of steps) {
      const before = Object.fromEntries(items.map(k => [k, owned(w, k)]));
      const events = stepWorld(w, i);
      if (w.mage.area !== areaId || eventsOf(events, 'day-started').length) return; // walked out, or a night went by: the rest is other properties' business
      check1(events, before);
    }
    // now he walks up to every piece left: each one comes to him (and is not on his way out through an exit)
    w.crossing = 0;
    for (let guard = 0; guard < 40 && dropsIn(w, areaId).length; guard++) {
      const d = must(dropsIn(w, areaId)[0], 'a piece');
      const near = roomNear(area, d.x, d.y, w.mage.feet, []);
      w.mage.x = near.x; w.mage.y = near.y; w.mage.state = 'idle';
      for (let k = 0; k < 120 && w.drops.list.includes(d); k++) {
        const before = Object.fromEntries(items.map(it => [it, owned(w, it)]));
        check1(stepWorld(w, IDLE), before);
      }
      assert.ok(!w.drops.list.includes(d), `the piece at ${d.x},${d.y} came to him`);
    }
    assert.equal(dropsIn(w, areaId).length, 0);
    // and a new day sweeps away whatever is left anywhere
    spill(w, [], 'herb', 3, w.mage.x, w.mage.y);
    w.drops.list.forEach(d => { d.area = 'hill'; });
    w.time.minutes = DAY_END - 1; w.time.tick = STEPS_PER_MINUTE - 1; w.mage.area = HOME;
    // (a hit pause left from the session holds the clock for a few steps)
    let started = 0;
    for (let k = 0; k < 60 && !started; k++) started = eventsOf(stepWorld(w, IDLE), 'day-started').length;
    assert.equal(started, 1);
    assert.equal(w.drops.list.length, 0, 'the ground is clear in the morning');
  });

const openTiles: Array<{ tx: number; ty: number }> = [];
for (let ty = 0; ty < areaOf('hill').rows; ty++) for (let tx = 0; tx < areaOf('hill').cols; tx++) if (canPlot(areaOf('hill'), tx, ty)) openTiles.push({ tx, ty });
check('the garden keeps its books: plots are only made on open grass by the tower and never too many, a crop never grows past ripe or without water, seeds and harvests add up, and the use hint says what the key does',
  fc.tuple(seed,
    fc.array(fc.record({ tile: fc.nat(), crop: fc.constantFrom(null, 'herb', 'shroom'), growth: fc.nat(3), watered: fc.boolean() }), { maxLength: 6 }),
    fc.array(fc.tuple(session, fc.nat(), fc.integer({ min: -30, max: 30 }), fc.integer({ min: -30, max: 30 }), dir, fc.boolean()), { minLength: 1, maxLength: 8 })), ([s, start, visits]) => {
    const w = newWorld(s);
    w.mage.area = 'hill';
    // some tiles start as plots, at any point of a crop's life, so the short sessions meet every state
    for (const pl of start) {
      const t = must(openTiles[pl.tile % openTiles.length], 'openTiles[pl.tile % openTiles.length]');
      w.garden.plots[plotKey('hill', t.tx, t.ty)] = { area: 'hill', ...t, crop: pl.crop, growth: pl.crop ? Math.min(pl.growth, must(cropRow(pl.crop), 'cropRow(pl.crop)').growDays) : 0, watered: pl.watered };
    }
    addItem(w.bag, 'herb-seed', 3); addItem(w.bag, 'shroom-spore', 3);
    const seeds = (): number => countItem(w.bag, 'herb-seed') + countItem(w.bag, 'shroom-spore');
    const step = (intent: Intent, night = false): void => {
      const before = jsonCopy(w.garden.plots), hadSeeds = seeds(), hint = w.mage.area === 'hill' ? useHint(w) : null, day = w.time.day;
      const live = liveSteps(w), stood = `${w.mage.x},${w.mage.y},${w.mage.dir},${w.mage.state}`;
      if (night) { w.time.day++; w.crossing = 0; } // the night is put on by hand: it is not spent on the way through an exit
      const events = stepWorld(w, intent);
      const sown = eventsOf(events, 'sown'), cut = eventsOf(events, 'harvested');
      // (walking as he presses can carry a plot into or out of his reach: not this property)
      if (intent.interact && liveSteps(w) === live + 1 && w.time.day === day && w.mage.area === 'hill' && stood === `${w.mage.x},${w.mage.y},${w.mage.dir},${w.mage.state}`) {
        assert.equal(sown.length > 0, hint === 'sow', `sow, hint ${hint}`);
        assert.equal(cut.length > 0, hint === 'harvest', `harvest, hint ${hint}`);
      }
      assert.equal(seeds(), hadSeeds - sown.length, 'each sowing takes one seed');
      for (const e of cut) { const row = must(cropRow(e.crop), 'cropRow(e.crop)'); assert.ok(e.count >= row.min && e.count <= row.max && e.item === row.item); }
      assert.ok(Object.keys(w.garden.plots).length <= Math.max(MAX_PLOTS, Object.keys(before).length), 'never more plots than the garden holds');
      for (const [key, pl] of Object.entries(w.garden.plots)) {
        assert.equal(key, plotKey(pl.area, pl.tx, pl.ty));
        assert.ok(canPlot(areaOf(pl.area), pl.tx, pl.ty), `${key} is open grass by the tower`);
        const row = pl.crop ? must(cropRow(pl.crop), 'cropRow(pl.crop)') : null, was = before[key];
        assert.ok(pl.growth >= 0 && pl.growth <= (row?.growDays ?? 0), `${key} growth ${pl.growth}`);
        if (was && was.crop === pl.crop && pl.crop) {
          // it grows at most a day at a time, only over a night if it was watered the day before, or when earth
          // lands on it watered, at most once a day (garden.ts `fed`)
          const fed = eventsOf(events, 'plot-fed').some(e => e.tx === pl.tx && e.ty === pl.ty);
          const overnight = w.time.day > day && was.watered, byEarth = fed && pl.watered && was.fed !== w.time.day && pl.fed === w.time.day;
          assert.ok(pl.growth === was.growth || (pl.growth === was.growth + 1 && (overnight || byEarth)), `${key} grew from ${was.growth} to ${pl.growth}`);
        }
        if (w.time.day > day) assert.ok(!pl.watered || events.some(e => e.type === 'plot-watered' || e.type === 'plot-made'), 'the soil dries overnight');
      }
      for (const key of Object.keys(before)) assert.ok(w.garden.plots[key], 'a plot stays a plot');
    };
    for (const [steps, pick, dx, dy, d, night] of visits) {
      // stand near a plot (or some open grass), facing some way, and play; some visits end with a night going by
      const plots = Object.values(w.garden.plots), t = must(plots.length ? plots[pick % plots.length] : openTiles[pick % openTiles.length], 'a tile to stand by');
      const x = (t.tx + 0.5) * TILE + dx, y = (t.ty + 0.5) * TILE + dy;
      if (w.mage.hp > 0 && canStand(areaOf('hill'), x, y, w.mage.feet, stateIn(w, 'hill').actors)) { w.mage.area = 'hill'; w.mage.x = x; w.mage.y = y; w.mage.dir = d; w.crossing = 0; }
      steps.forEach(i => step(i));
      if (night) step({ ...IDLE }, true);
    }
    assert.deepEqual(loadSave(saveText(w)), w);
  });

const forestTrees = areaOf('forest').props.filter(p => p.tree);
check('wood cutting keeps its books: cuts only ever go up to a tree\'s toughness, only a felled tree gives wood and gives it once, a stump stays down until its days are up, and no tree outside the forest is touched',
  fc.tuple(seed,
    fc.array(fc.tuple(session, fc.nat(), fc.integer({ min: -40, max: 40 }), fc.integer({ min: -40, max: 40 }), dir, fc.constantFrom('forest', 'forest', 'forest', 'town', 'hill'), fc.boolean()), { minLength: 1, maxLength: 8 })), ([s, visits]) => {
    const w = newWorld(s);
    w.progress.xp = 99; // the wind rune is awake
    const step = (intent: Intent, night = false): void => {
      const here = w.mage.area, wood = owned(w, 'wood'), day = w.time.day;
      const was = new Map(areaOf(here).props.filter(p => p.tree).map(p => [p.id, { cuts: cutsIn(w, here, p), down: felled(w, here, p) }]));
      if (night) w.time.day++;
      w.mage.mana = w.mage.maxMana;
      const events = stepWorld(w, intent);
      const cut = eventsOf(events, 'tree-cut'), fell = eventsOf(events, 'tree-felled');
      if (w.mage.area !== 'forest' && here !== 'forest') {
        assert.deepEqual([...cut, ...fell], [], 'nothing is cut outside the forest');
        assert.ok(!areaOf(here).props.some(p => p.tree && (felled(w, here, p) || cutsIn(w, here, p) > 0)), 'every tree there is whole');
      }
      let gained = 0;
      for (const e of fell) {
        const row = treeRow(e.tree), before = was.get(e.prop);
        assert.ok(before && !before.down, `${e.prop} was standing`);
        assert.ok(e.count >= row.min && e.count <= row.max && e.item === row.item);
        assert.equal(fell.filter(o => o.prop === e.prop).length, 1, 'a tree falls once');
        gained += e.count;
      }
      assert.ok(owned(w, 'wood') >= wood + gained, 'the wood of every felled tree is spilled or in the bag');
      if (!fell.length && w.time.day === day) assert.ok(owned(w, 'wood') <= wood, 'no wood without a tree coming down');
      for (const e of cut) assert.ok(e.cuts >= 1 && e.cuts < e.of && e.of === treeRow(e.tree).toughness && (e.away === 1 || e.away === -1));
      if (w.mage.area !== here) return;
      for (const p of areaOf(here).props) {
        if (!p.tree) continue;
        const before = must(was.get(p.id), 'was.get(p.id)'), cuts = cutsIn(w, here, p), down = felled(w, here, p);
        assert.ok(cuts >= 0 && cuts < treeRow(p.tree).toughness, `${p.id} cuts ${cuts}`);
        if (down) assert.equal(cuts, 0);
        if (down && !before.down) assert.ok(fell.some(e => e.prop === p.id), `${p.id} came down with an event`);
        if (before.down && !down) assert.ok(w.time.day > day, 'a stump only grows back overnight');
        if (!before.down && !down && w.time.day === day) assert.ok(cuts >= before.cuts, 'a cut does not heal in a day');
        if (cuts > before.cuts) assert.ok(cut.some(e => e.prop === p.id));
        if (down) assert.ok(must(standsOn(w, here, p), 'standsOn(w, here, p)') > w.time.day);
      }
    };
    for (const [steps, pick, dx, dy, d, area, night] of visits) {
      // stand near a tree, facing some way, and play; some visits end with a night going by
      const trees = area === 'forest' ? forestTrees : areaOf(area).props.filter(p => p.tree), t = must(trees[pick % trees.length], 'trees[pick % trees.length]');
      const x = t.x + dx, y = t.y + dy;
      if (w.mage.hp > 0 && w.mage.state !== 'cast' && canStand(areaIn(w, area), x, y, w.mage.feet, stateIn(w, area).actors)) { w.mage.area = area; w.mage.x = x; w.mage.y = y; w.mage.dir = d; w.spells.shots = []; }
      steps.forEach(i => step(i));
      if (night) step({ ...IDLE }, true);
    }
    assert.deepEqual(loadSave(saveText(w)), w);
  });
