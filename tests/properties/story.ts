// The story: whatever he does in a new game, it stays whole.
import assert from 'node:assert/strict';
import fc from 'fast-check';
import { describe } from '../../src/dev/ascii';
import { alive } from '../../src/game/actors';
import { canStand } from '../../src/game/area';
import { areaOf } from '../../src/game/areas';
import { RUNES } from '../../src/game/data/runes';
import { eventsOf } from '../../src/game/events';
import { VILLAGERS } from '../../src/game/data/villagers';
import { IDLE, type Act, type Intent } from '../../src/game/intent';
import { runeKnown, runeSlots } from '../../src/game/runes';
import { loadSave, saveText } from '../../src/game/save';
import { leading as storyLeading } from '../../src/game/villagers';
import { beatRow, DEFAULT_TOWN } from '../../src/game/data/story';
import { cleanName, inIntro, objective, wayTo } from '../../src/game/story';
import { newGame, stepWorld } from '../../src/game/world';
import { stateIn } from '../../src/game/here';
import { must } from '../../src/must';
import { RUNS } from '../helpers/depth';
import { check, seed } from './kit';

const nameAct = (name: string): Act => ({ kind: 'name', name });

check('whatever the player does in a new game, the story stays whole: a known beat, a proper name given once, a leader on open ground, runes never lost',
  fc.tuple(seed, fc.array(fc.record({
    x: fc.integer({ min: -1, max: 1 }), y: fc.integer({ min: -1, max: 1 }), n: fc.integer({ min: 1, max: 240 }),
    press: fc.constantFrom('none', 'interact', 'cast', 'rune', 'dodge', 'name', 'sleep', 'hill', 'tower', 'town', 'night', 'meet'),
    name: fc.string({ maxLength: 20 }),
  }), { minLength: 1, maxLength: 30 })),
  ([s, moves]) => {
    const w = newGame(s);
    w.monsters.calm = true;
    let named: string | null = null, runes = RUNES.filter(r => runeKnown(w, r)).length, slots = runeSlots(w);
    assert.deepEqual([runes, slots], [RUNES.length, 1], 'a new game has every rune and one slot');
    for (const mv of moves) {
      // edits a script could make: walking through an exit, a night passing, having met everyone
      if (mv.press === 'hill' || mv.press === 'tower' || mv.press === 'town') { w.mage.area = mv.press; w.mage.x = areaOf(mv.press).start.x; w.mage.y = areaOf(mv.press).start.y; }
      // (the night is put on by hand: it is not spent on the way through an exit, which holds the world until he is across)
      if (mv.press === 'night') { w.time.day++; w.crossing = 0; }
      if (mv.press === 'meet') for (const v of VILLAGERS) must(w.villagers.byId[v.id], 'w.villagers.byId[v.id]').met = true;
      for (let i = 0; i < mv.n; i++) {
        const first = i === 0;
        const intent: Intent = { ...IDLE, x: mv.x, y: mv.y, interact: first && mv.press === 'interact', cast: first && mv.press === 'cast', dodge: first && mv.press === 'dodge',
          rune: first && mv.press === 'rune' ? mv.n % 4 : null,
          ...(first && mv.press === 'name' ? { act: nameAct(mv.name) } : {}), ...(first && mv.press === 'sleep' ? { sleep: true } : {}) };
        const events = stepWorld(w, intent);
        for (const e of eventsOf(events, 'town-named')) { assert.equal(named, null, 'the town is named once'); named = e.name; }
        for (const e of eventsOf(events, 'story-beat')) assert.ok(e.beat === '' || beatRow(e.beat), `"${e.beat}" is a beat`);
      }
      const st = w.story;
      assert.ok(st.beat === '' || beatRow(st.beat));
      assert.equal(cleanName(st.town), st.town, 'the name is one the town can carry');
      if (named !== null) assert.equal(st.town, named);
      else assert.equal(st.town, DEFAULT_TOWN);
      assert.equal(new Set(st.done).size, st.done.length);
      // whoever is leading is alive, in the town and on ground they can stand on
      for (const v of VILLAGERS) {
        if (!storyLeading(w, v.id)) continue;
        const a = stateIn(w, v.area).actors.find(x => x.id === v.id);
        assert.ok(a && alive(a) && canStand(areaOf(v.area), a.x, a.y, a.feet), `${v.id} leads from open ground: ${describe(w)}`);
      }
      if (w.time.day > 1) assert.ok(!inIntro(w) && st.lead === null && st.named, 'a night ends the arrival');
      const known = RUNES.filter(r => runeKnown(w, r)).length;
      assert.ok(known >= runes, 'a rune once known stays known');
      runes = known;
      assert.ok(runeSlots(w) >= slots && w.spells.combo.length <= runeSlots(w), 'a rune slot once open stays open, and holds the combination');
      slots = runeSlots(w);
      // what the screen reads never fails, and every marker has somewhere to be
      const o = objective(w);
      if (o) for (const spot of o.spots) { const at = wayTo(w, spot); if (at) assert.ok(Number.isFinite(at.x) && Number.isFinite(at.y)); }
      assert.deepEqual(JSON.parse(JSON.stringify(w)), w, 'and it all saves');
      assert.deepEqual(loadSave(saveText(w)), w);
    }
  }, Math.max(20, Math.round(RUNS / 3)));
