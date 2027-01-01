// The tower: its upgrades and its furniture.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { UPGRADE, UPGRADES } from '../../src/game/data/upgrades';
import { type Face, roomNear } from '../../src/game/area';
import { areaOf } from '../../src/game/areas';
import { ROOM } from '../../src/game/areas/room';
import { GRID, furniture, groundOf, roomFault } from '../../src/game/furniture';
import { areaIn } from '../../src/game/here';
import { town } from '../../src/game/areas/town';
import { addItem } from '../../src/game/bag';
import { BREWING } from '../../src/game/alchemy';
import type { GameEvent } from '../../src/game/events';
import { IDLE } from '../../src/game/intent';
import { MAGE_HP, MAGE_MANA } from '../../src/game/mage';
import { grant, unlocked } from '../../src/game/progress';
import { loadSave, saveText } from '../../src/game/save';
import { newWorld, stepWorld } from '../../src/game/world';
import { must } from '../../src/must';
import { axis, check, dir, seed } from './kit';

check('tower upgrades keep their books: gold is never spent twice, nothing is built twice, and the bars follow what is built',
  fc.tuple(seed, fc.array(fc.oneof(
    fc.record({ kind: fc.constant('order' as const), id: fc.constantFrom(...UPGRADES.map(u => u.id), 'nothing'), near: fc.boolean() }),
    fc.record({ kind: fc.constant('night' as const), days: fc.integer({ min: 1, max: 2 }) }),
    fc.record({ kind: fc.constant('stock' as const), gold: fc.integer({ min: 0, max: 150 }), item: fc.constantFrom('ore', 'firewood', 'thorn', 'shroom'), n: fc.integer({ min: 1, max: 4 }) }),
    fc.record({ kind: fc.constant('clock' as const), hour: fc.integer({ min: 6, max: 23 }) }),
    fc.record({ kind: fc.constant('mend' as const) }),
  ), { minLength: 1, maxLength: 40 })), ([s, ops]) => {
    const w = newWorld(s);
    w.monsters.calm = true;
    const book = must(town.props.find(p => p.use === 'orders'), "town.props.find(p => p.use === 'orders')");
    let spent = 0, given = 0;
    for (const op of ops) {
      const goldBefore = w.progress.gold, orderBefore = w.tower.upgrades.order;
      let events: GameEvent[] = [];
      if (op.kind === 'order') {
        w.mage.area = 'town'; w.mage.x = op.near ? book.x : 20 * 32; w.mage.y = op.near ? book.y + 14 : 16 * 32;
        events = stepWorld(w, { ...IDLE, act: { kind: 'order', upgrade: op.id } });
        const ordered = events.filter(e => e.type === 'upgrade-ordered');
        if (ordered.length) {
          const row = must(UPGRADES.find(u => u.id === op.id), 'UPGRADES.find(u => u.id === op.id)');
          assert.ok(op.near && !orderBefore && !w.tower.upgrades.built.includes(op.id), 'only at the book, one at a time, never twice');
          assert.equal(w.progress.gold, goldBefore - row.gold);
          spent += row.gold;
          assert.deepEqual(w.tower.upgrades.order, { id: op.id, day: w.time.day });
        } else assert.equal(w.progress.gold, goldBefore, 'a refused order costs nothing');
      } else if (op.kind === 'night') { w.time.day += op.days; events = stepWorld(w, IDLE); }
      else if (op.kind === 'stock') { w.progress.gold += op.gold; given += op.gold; addItem(w.bag, op.item, op.n); }
      else if (op.kind === 'clock') w.time.minutes = op.hour * 60;
      else if (!w.progress.unlocks.includes('brewing')) w.progress.unlocks.push('brewing');
      for (const e of events) if (e.type === 'upgrade-built') assert.ok(orderBefore?.id === e.upgrade && w.time.day > orderBefore.day, 'built only after a night');
      const up = w.tower.upgrades;
      assert.equal(new Set(up.built).size, up.built.length, 'nothing is built twice');
      assert.ok(up.built.every(id => UPGRADES.some(u => u.id === id)) && !(up.order && up.built.includes(up.order.id)));
      assert.equal(w.progress.gold, given - spent);
      assert.ok(w.progress.gold >= 0);
      for (const id of Object.keys(w.bag.items)) assert.ok(must(w.bag.items[id], 'w.bag.items[id]') >= 0);
      assert.equal(w.mage.maxMana, MAGE_MANA + (up.built.includes('crystal') ? UPGRADE.mana : 0));
      assert.equal(w.mage.maxHp, MAGE_HP + (up.built.includes('pot') ? UPGRADE.hp : 0));
      assert.ok(w.mage.mana <= w.mage.maxMana && w.mage.hp <= w.mage.maxHp);
      assert.deepEqual(JSON.parse(JSON.stringify(w.tower)), w.tower);
    }
  });

check('however the furniture is floated, turned, set down, sent back and walked around, the room stays whole: every piece on the floor and on no other, the mage never inside one, the door, the bed and the bench never shut off, every piece set down is on the room\'s grid, and the save keeps it',
  fc.tuple(seed, fc.array(fc.oneof(
    fc.record({ kind: fc.constant('move' as const), piece: fc.nat(20), x: fc.integer({ min: 0, max: 288 }), y: fc.integer({ min: 0, max: 288 }), face: fc.constantFrom<Face>('s', 's', 'e', 'n', 'w'), mended: fc.boolean() }),
    fc.record({ kind: fc.constant('walk' as const), x: axis, y: axis, steps: fc.integer({ min: 1, max: 40 }) }),
    fc.record({ kind: fc.constant('tidy' as const) }),
    fc.record({ kind: fc.constant('key' as const), key: fc.constantFrom('interact' as const, 'interact' as const, 'lock' as const, 'cast' as const, 'dodge' as const), face: dir }),
  ), { minLength: 1, maxLength: 40 })),
  ([s, todo]) => {
    const w = newWorld(s);
    w.mage.area = 'tower'; w.mage.x = areaOf('tower').start.x; w.mage.y = areaOf('tower').start.y;
    const ids = furniture(w).map(p => p.id);
    for (const t of todo) {
      // a walk or a dodge may have carried him onto the door: the crossing runs its course first (no menu opens
      // during one, so nothing is asked meanwhile), and he is put back in the room
      if (w.crossing > 0) {
        while (w.crossing > 0) stepWorld(w, { ...IDLE });
        if (w.mage.area !== 'tower') { w.mage.area = 'tower'; const at = roomNear(areaIn(w, 'tower'), areaOf('tower').start.x, areaOf('tower').start.y, w.mage.feet); w.mage.x = at.x; w.mage.y = at.y; }
      }
      const layout = JSON.stringify(w.tower.layout);
      if (t.kind === 'walk') {
        for (let i = 0; i < t.steps && w.mage.area === 'tower'; i++) stepWorld(w, { ...IDLE, x: t.x, y: t.y });
        if (w.mage.area !== 'tower') { w.mage.area = 'tower'; const at = roomNear(areaIn(w, 'tower'), areaOf('tower').start.x, areaOf('tower').start.y, w.mage.feet); w.mage.x = at.x; w.mage.y = at.y; }
        assert.equal(JSON.stringify(w.tower.layout), layout, 'walking moves no furniture');
      } else if (t.kind === 'key') {
        // the floating spell's keys: lift what is in reach, turn it, set it down in front of him, send it back
        w.mage.dir = t.face;
        const was = w.tower.held ? { ...w.tower.held } : null, hp = w.mage.hp, mana = w.mage.mana;
        const events = stepWorld(w, { ...IDLE, [t.key]: true });
        const lifted = events.some(e => e.type === 'furniture-lifted'), down = events.find(e => e.type === 'furniture-moved'), sent = events.some(e => e.type === 'furniture-returned');
        if (was) {
          assert.ok(!lifted && !events.some(e => e.type === 'interact' || e.type === 'cast-start'), 'with a piece in the air the keys do nothing else');
          assert.ok(w.mage.state !== 'dodge' && w.mage.state !== 'cast' && w.mage.mana >= mana && w.mage.hp === hp);
          if (down || sent) assert.equal(w.tower.held, null);
          else assert.equal(w.tower.held?.prop, was.prop, 'it stays in the air until it is set down or sent back');
          if (!down) assert.equal(JSON.stringify(w.tower.layout), layout, 'only setting it down moves it');
        } else {
          assert.ok(!down && !sent);
          assert.equal(lifted, w.tower.held !== null);
          assert.equal(JSON.stringify(w.tower.layout), layout, 'lifting moves nothing yet');
        }
        if (w.tower.held) assert.ok(!areaIn(w, 'tower').props.some(p => p.id === must(w.tower.held, 'w.tower.held').prop), 'the piece in the air is not in the room');
      } else {
        if (w.tower.held && t.kind === 'move') stepWorld(w, { ...IDLE, dodge: true });
        if (w.tower.held && t.kind === 'move') continue; // he stands where it belongs: it stays in the air
        const act = t.kind === 'tidy' ? { kind: 'tidy' as const } : { kind: 'move' as const, prop: must(ids[t.piece % ids.length], 'a piece'), x: t.x, y: t.y, face: t.face };
        if (t.kind === 'move' && t.mended && !unlocked(w, BREWING)) grant(w, [], { unlock: BREWING });
        const events = stepWorld(w, { ...IDLE, act });
        const done = events.some(e => e.type === 'furniture-moved' || e.type === 'furniture-tidied'), refused = events.some(e => e.type === 'act-refused');
        assert.ok(done !== refused, 'a move lands or is refused, never both and never neither');
        if (refused) assert.equal(JSON.stringify(w.tower.layout), layout, 'a refused move changes nothing');
      }
      assert.equal(roomFault(w), null);
      for (const p of furniture(w)) if (w.tower.layout[p.id]) {
        const g = groundOf(p);
        assert.ok((p.x - g.halfW - ROOM.x0) % GRID === 0 || p.x + g.halfW === ROOM.x1, `${p.id} is on the grid across or against the right wall`);
        assert.ok((p.y - g.up - ROOM.y0) % GRID === 0 || p.y + g.down === ROOM.y1, `${p.id} is on the grid down or against the bottom wall`);
      }
    }
    assert.deepEqual(loadSave(saveText(w)), w);
  });
