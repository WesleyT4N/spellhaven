// The night the queen attacks: when it begins, pauses and ends, that the town is never in danger while it is on and the clock
// waits, the morning after it on the mountain and at the inn, its saves, and the two looks in on the town: that what
// happens in them is what their lines say, and that none of it touches the real World.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { SIEGE_BURSTS, siegeLook } from '../src/features/siege/look/look';
import { breaks, gathers } from '../src/features/siege/look/visions';
import { isSiegeEvent } from '../src/features/siege/rules/events';
import { newSiege, siegeOn } from '../src/features/siege/rules/reading';
import { NEAR, WAITS_UNTIL } from '../src/features/siege/rules/tables';
import { TILE } from '../src/game/area';
import { DOORS } from '../src/game/areas/town';
import { DAY_START } from '../src/game/calendar';
import { VILLAGERS } from '../src/game/data/villagers';
import { DEFENSE, INN_SHIELD, innShield, TOWN, townActors } from '../src/game/defense/state';
import { eventsOf, type GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { loadSave, saveText } from '../src/game/save';
import { newWorld, stepWorld, type World } from '../src/game/world';
import { must } from '../src/must';
import type { Stagehand, Vision } from '../src/scenes/overlays/vision';

const count = (es: readonly GameEvent[], type: GameEvent['type']): number => es.filter(e => e.type === type).length;
const villagersOut = (w: World): number => townActors(w).filter(a => a.kind === 'villager').length;
const monstersIn = (w: World): number => townActors(w).filter(a => a.kind === 'monster').length;
/** The way down is open and he stands before the stair on the mountain, at five in the afternoon of the first raid's day. */
function ready(script = 'wait 1'): World {
  const w = newWorld(1);
  play(w, `teach; mana 999; day 3; way 1; clock 17:00; area mountain; tp 12.1 7.4; face n; ${script}`);
  return w;
}
/** Down the stair, and a step in the camp. */
const DOWN = 'walk n 60; wait 90';
/** Out of the camp again, by its south end. */
const UP = 'walk s 140; wait 90';

// ---- it begins as he goes down, and only then
{
  const w = ready();
  assert.deepEqual(w.siege, newSiege());
  const began = play(w, DOWN);
  assert.equal(w.mage.area, 'camp', 'the stair leads to the camp');
  assert.deepEqual(eventsOf(began, 'siege-began').map(e => e.first), [true], 'it begins once, for the first time');
  assert.ok(siegeOn(w));

  // the clock waits, on the very day of a raid, so no bell and no raid come while he is below
  const at = w.time.minutes;
  const later = play(w, 'wait 4000');
  assert.equal(w.time.minutes, at, 'the clock stands still');
  assert.equal(count(later, 'bell-rang') + count(later, 'night-started') + count(later, 'day-ended'), 0);
  assert.equal(monstersIn(w), 0, 'nothing is really in the town');

  // back up without beating her: they draw back, and are there again the next time
  const up = play(w, UP);
  assert.equal(w.mage.area, 'mountain');
  assert.equal(count(up, 'siege-paused'), 1);
  assert.equal(w.siege.phase, 'before');
  play(w, 'wait 600');
  assert.ok(w.time.minutes > at, 'and the clock goes on');
  assert.deepEqual(eventsOf(play(w, `tp 12.1 7.4; ${DOWN}`), 'siege-began').map(e => e.first), [false]);

  // knocked out down there, he gets up in the room he fell in, and it goes on
  w.mage.hp = 0;
  const fell = play(w, 'wait 900');
  assert.equal(w.mage.area, 'camp');
  assert.ok(siegeOn(w) && count(fell, 'siege-paused') === 0);
}

// ---- a jump by the dev tools starts nothing by itself
{
  const w = ready('area gallery; wait 60');
  assert.equal(w.siege.phase, 'before');
}

// ---- she is gone: the night ends as he leaves her hall
const morning = (): { w: World; events: GameEvent[] } => {
  const w = ready('way 6; area hall; siege won; wait 30');
  assert.ok(siegeOn(w), 'not before he leaves');
  const day = w.time.day, homes = villagersOut(w);
  const events: GameEvent[] = [];
  for (let i = 0; i < 300 && w.siege.phase === 'on'; i++) events.push(...play(w, 'walk s 1'));
  assert.equal(count(events, 'siege-broke'), 1);
  assert.deepEqual(eventsOf(events, 'day-ended').map(e => [e.day, e.reason]), [[day, 'dawn']]);
  assert.equal(count(events, 'day-started'), 1);
  assert.equal(w.time.day, day + 1);
  assert.equal(w.defense.sheltered.length, homes, 'everybody is in the inn');
  return { w, events };
};
{
  const { w } = morning();
  assert.equal(w.mage.area, 'mountain', 'he comes out on the mountain');
  assert.ok(Math.hypot(w.mage.x - 12.1 * TILE, w.mage.y - 6.5 * TILE) < 60, `before the stair (${w.mage.x / TILE}, ${w.mage.y / TILE})`);
  assert.ok(w.time.minutes < DAY_START + 5, 'at first light');
  assert.equal(w.siege.phase, 'dawn');
  assert.equal(villagersOut(w), 0);
  assert.equal(w.descent.below, false);

  // the shield stands until he is near it, and then they come out one by one
  play(w, `area town; tp ${(INN_SHIELD.x + NEAR + 40) / TILE} ${INN_SHIELD.y / TILE}; wait 60`);
  assert.equal(w.siege.phase, 'dawn');
  w.mage.x = DOORS.inn.x; w.mage.y = DOORS.inn.y - 100;
  play(w, 'wait 2');
  assert.equal(w.siege.phase, 'dawn', 'not from behind the inn');
  w.mage.y = INN_SHIELD.y + NEAR - 20;
  const n = w.defense.sheltered.length, first = play(w, 'wait 70');
  assert.equal(count(first, 'siege-ended'), 1);
  assert.ok(count(first, 'villager-out') >= 1 && count(first, 'villager-out') < n, 'not all at once');
  const rest = play(w, `wait ${60 * n}`);
  assert.equal(count(first, 'villager-out') + count(rest, 'villager-out'), n);
  assert.equal(w.siege.phase, 'over');
  assert.equal(w.defense.sheltered.length, 0);
  assert.equal(villagersOut(w), n);
  // and each walks off to where they are by day
  play(w, 'wait 1500');
  for (const v of VILLAGERS) {
    const a = must(townActors(w).find(o => o.id === v.id), v.id), at = must(v.route[0], 'a spot');
    assert.ok(Math.hypot(a.x - at.x, a.y - at.y) < 40, `${v.id} is back at work (${a.x}, ${a.y})`);
  }
  assert.equal(w.memory.visits.length, 0);
}
{
  // he does not come by: it goes down by itself in the morning
  const { w } = morning();
  w.time.minutes = WAITS_UNTIL - 1;
  const es = play(w, 'wait 400');
  assert.equal(count(es, 'siege-ended'), 1);
  assert.equal(w.siege.phase, 'over');
  assert.equal(w.defense.sheltered.length, 0, 'and they are all out');
  // and it does not come again
  play(w, `tp 12.1 7.4; face n; ${DOWN}`);
  assert.equal(w.mage.area, 'camp');
  assert.equal(w.siege.phase, 'over');
}

// ---- saves
{
  const w = ready(DOWN), back = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(back.siege, w.siege);
  assert.equal(back.descent.below, true);
  const old = (change: (o: World) => void): World => {
    const o: World = structuredClone(w);
    change(o);
    const text = saveText(o).replace(/"version":\d+/g, '"version":28').replace(/"siege":\{[^}]*\},?/, '').replace(/"below":(true|false),?/, '');
    return must(loadSave(text), 'the older save');
  };
  assert.deepEqual(old(() => {}).siege, newSiege(), 'before it was built');
  assert.equal(old(() => {}).descent.below, true, 'somebody saved below came by the stair');
  assert.equal(old(o => { o.mage.area = TOWN; }).descent.below, false);
  assert.equal(old(o => { o.duel.phase = 'over'; }).siege.phase, 'over', 'she was beaten before there was a night');
}

// ---- the looks in on the town
const HAND: Stagehand = { sound() {}, burst() {}, hold() {} };
/** Play a line of one for so many steps. */
function show(v: Vision, line: number, steps: number): GameEvent[] {
  const out: GameEvent[] = [];
  for (let t = 0; t < steps; t++) { v.play(v.world, line, t, HAND); out.push(...stepWorld(v.world, IDLE)); }
  return out;
}
for (const day of [0, 5, 20]) {
  const w = ready(`day ${day}; ${DOWN}`), was = JSON.stringify(w), v = gathers(w);
  assert.equal(v.lines.length, v.shots.length, 'a shot for each line');
  assert.ok(v.lines.every(l => !l.includes('{')), 'with the names in them');
  show(v, 0, 200);
  assert.ok(monstersIn(v.world) >= 12, 'a crowd at the gate');
  assert.equal(innShield(v.world), null);
  const opens = show(v, 1, 200);
  assert.equal(count(opens, 'shield-raised'), 1, 'the shield opens with the second line');
  assert.equal(villagersOut(v.world), 0, 'with everybody inside');
  const holds = show(v, 2, 1500), shield = must(innShield(v.world), 'the shield');
  assert.equal(shield.hp, shield.maxHp, 'it holds');
  assert.ok(eventsOf(holds, 'hit').some(e => e.actor === INN_SHIELD.id), 'they do hit it');
  assert.equal(count(holds, 'shield-broken') + count(holds, 'actor-died') + count(holds, 'day-ended'), 0);
  assert.equal(JSON.stringify(w), was, 'none of it is so');
  // a line read at once does not leave the shield out
  const quick = gathers(w);
  show(quick, 0, 3); show(quick, 1, 3); show(quick, 2, 5);
  assert.ok(innShield(quick.world));
}
{
  const { w } = morning(), was = JSON.stringify(w), v = breaks(w);
  assert.equal(v.lines.length, v.shots.length);
  const n = monstersIn(v.world);
  assert.ok(n >= 12);
  show(v, 0, 300);
  assert.equal(monstersIn(v.world), n);
  assert.ok(townActors(v.world).every(a => a.kind !== 'monster' || a.state === 'idle'), 'they stop');
  const far = (): number => { const all = townActors(v.world).filter(a => a.kind === 'monster'); return all.reduce((s, a) => s + Math.hypot(a.x - INN_SHIELD.x, a.y - INN_SHIELD.y), 0) / all.length; };
  const near = far();
  show(v, 1, 420);
  assert.ok(far() > near + 80, 'and go');
  assert.equal(villagersOut(v.world), 0, 'everybody is still in the inn');
  show(v, 1, 3000);
  assert.equal(monstersIn(v.world), 0, 'every one of them');
  assert.equal(JSON.stringify(w), was);
  assert.ok(DEFENSE.shieldRadius < NEAR);
}

// ---- its look
for (const name of Object.keys(SIEGE_BURSTS)) assert.ok(name.startsWith('siege-'));
assert.ok(isSiegeEvent({ type: 'siege-paused' }) && !isSiegeEvent({ type: 'mage-woke' }));
assert.equal(siegeLook.toast?.({ type: 'siege-began', first: true }), null, 'the first time is the cutscene\'s to tell');
console.log('siege: ok');
