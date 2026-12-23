// Peace, and supper in the town square: that no raid comes once the queen is gone and what that changes, when the suppers are, the
// invitation, the table carried out, the four lanterns, everybody finding their place and getting home again, that the mage can sit
// down and get out from behind the table, what is said (the first supper, and a month of later ones), and the saves.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { SUPPER_BURSTS, supperLook } from '../src/features/supper/look/look';
import { filmOf } from '../src/features/supper/look/view';
import { isSupperEvent } from '../src/features/supper/rules/events';
import { daysToSupper, guests, hostOf, isSupperDay, newSupper, seatOf } from '../src/features/supper/rules/reading';
import { lampId, TABLE_ID } from '../src/features/supper/rules/stands';
import { firstSupper, laterSupper } from '../src/features/supper/rules/talk';
import { BELL_AT, CHATS, EVERY, FIRST, LAMPS, MAGE_SEAT, PIECES, SEATS, TABLE } from '../src/features/supper/rules/tables';
import { countItem } from '../src/game/bag';
import { canStand, TILE } from '../src/game/area';
import { isDefenseDay } from '../src/game/calendar';
import { VILLAGERS } from '../src/game/data/villagers';
import { placeRefusal, placedHere } from '../src/game/defense';
import { nightAhead, townActors } from '../src/game/defense/state';
import { eventsOf, type GameEvent } from '../src/game/events';
import { areaIn } from '../src/game/here';
import { loadSave, saveText } from '../src/game/save';
import { lines } from '../src/game/script';
import { newGame, newWorld, type World } from '../src/game/world';
import { must } from '../src/must';

const count = (es: readonly GameEvent[], type: GameEvent['type']): number => es.filter(e => e.type === type).length;
/** Day 6, with supper in the square that evening, and the mage in the town at a place and an hour. */
function supperDay(script: string, stage = 'first'): World {
  const w = newWorld(1);
  play(w, `teach; mana 999; day 5; supper ${stage}; area town; ${script}`);
  return w;
}
const pieces = (w: World): string[] => areaIn(w, 'town').props.filter(p => p.id === TABLE_ID || p.id.startsWith('supper-lamp-')).map(p => p.id);
const kill = (w: World, id: string): void => {
  must(w.villagers.byId[id], id).dead = true;
  const town = must(w.areas['town'], 'the town');
  town.actors = town.actors.filter(a => a.id !== id);
};

// ---- the tables hang together
{
  assert.deepEqual(Object.keys(SEATS).sort(), VILLAGERS.map(v => v.id).sort(), 'a seat for everybody');
  const places = [...Object.values(SEATS), MAGE_SEAT].sort((a, b) => a - b);
  for (let i = 1; i < places.length; i++) assert.ok(must(places[i], 'a seat') - must(places[i - 1], 'a seat') >= 24, 'nobody sits in another\'s lap');
  for (const c of CHATS) {
    assert.equal(lines(`supper.chat.${c.id}`).length, c.by.length, `${c.id}: a line for each who speaks`);
    for (const id of c.by) assert.ok(SEATS[id] !== undefined, `${c.id}: ${id} sits there`);
  }
}

// ---- peace: no raid comes, on what were raid days, and nobody warns of one
{
  const w = supperDay('clock 10:00');
  for (let day = 6; day < 13; day++) {
    assert.equal(w.time.day, day);
    assert.ok(!nightAhead(w));
    const events = play(w, `clock 17:58; wait 200; clock 21:30; wait 200; day 1`);
    assert.equal(count(events, 'bell-rang') + count(events, 'night-started') + count(events, 'night-omen'), 0, `day ${day}`);
    assert.equal(w.defense.sheltered.length, 0);
  }
  assert.ok(isDefenseDay(10), 'a raid would have come in that time');
  // by day they have something else to say
  must(w.villagers.byId['maren'], 'maren').met = true;
  play(w, 'clock 10:00; wait 2');
  const maren = must(townActors(w).find(a => a.id === 'maren'), 'Maren'); // (or whoever stands with her)
  const said = [1, 2, 3].flatMap(() => eventsOf(play(w, `tp ${maren.x / TILE} ${maren.y / TILE + 1}; face n; interact; wait 5`), 'talk').map(e => e.line));
  assert.ok(said.some(l => VILLAGERS.some(v => lines(`villager.${v.id}.peace`).includes(l))), said.join(' / '));
  assert.ok(!said.some(l => VILLAGERS.some(v => lines(`villager.${v.id}.day`).includes(l))));
}
// ---- and the defenses he had in the town are back in his pack, and are not for the town any more
{
  const w = newWorld(1);
  play(w, 'day 3; wait 2; give trap 2; area town; tp 7.2 16.4; face s; place trap; wait 2');
  assert.equal(placedHere(w).length, 1);
  play(w, 'supper first; wait 2');
  assert.equal(w.defense.placed.length, 0);
  assert.equal(countItem(w.bag, 'trap'), 2);
  assert.equal(placeRefusal(w, 'trap'), 'safe');
}

// ---- when they are: the day everybody is back if there is time to lay a table, else the next, and every third after it
{
  for (const [clock, first] of [['10:00', 6], ['18:30', 7]] as const) {
    const w = newWorld(1);
    play(w, `day 5; area hill; clock ${clock}; siege over; wait 2`);
    assert.equal(w.supper.first, first, clock);
    assert.deepEqual([first, first + 1, first + 2, first + EVERY].map(d => isSupperDay(w, d)), [true, false, false, true]);
    assert.ok(!isSupperDay(w, first - EVERY));
  }
  const w = supperDay('clock 10:00');
  const ahead = [6, 7, 8, 9].map(d => { w.time.day = d; return [daysToSupper(w), supperLook.morning?.(w)]; });
  assert.deepEqual(ahead.map(a => a[0]), [0, 2, 1, 0]);
  assert.equal(new Set(ahead.map(a => a[1])).size, 3, 'the day\'s page says each its own way');
  assert.equal(supperLook.morning?.(newWorld(1)) ?? null, null);
}

// ---- somebody asks him to the first one, once, as he comes near
{
  const w = supperDay('clock 10:00; tp 40 20; wait 20');
  assert.ok(!w.supper.asked, 'not from across the town');
  const maren = must(townActors(w).find(a => a.id === hostOf(w)), 'the host');
  const events = play(w, `tp ${maren.x / TILE} ${maren.y / TILE + 1.6}; wait 200`);
  assert.deepEqual(eventsOf(events, 'supper-asked').map(e => [e.villager, e.lines.length]), [['maren', lines('supper.asks').length]]);
  assert.ok(!must(eventsOf(events, 'supper-asked')[0], 'the invitation').lines.some(l => l.includes('{')), 'every name is filled in');
}

// ---- the table is carried out piece by piece before his eyes, and is simply there if he comes later
{
  const w = supperDay('clock 16:58; tp 27 19.5');
  assert.deepEqual(pieces(w), []);
  const seen = play(w, 'wait 600');
  assert.equal(count(seen, 'supper-laid'), 1);
  assert.equal(count(seen, 'supper-piece'), PIECES);
  assert.deepEqual(pieces(w), [TABLE_ID, ...LAMPS.map((_, i) => lampId(i))]);
  // not on his feet
  const under = supperDay(`clock 16:58; tp ${TABLE.x / TILE} ${TABLE.y / TILE - 0.5}; wait 600`);
  assert.deepEqual(pieces(under), []);
  play(under, 'tp 27 19.5; wait 600');
  assert.equal(pieces(under).length, PIECES);
  // nobody to see it
  const away = supperDay('area hill; clock 17:01');
  assert.equal(count(play(away, 'wait 3'), 'supper-piece'), 0);
  assert.equal(pieces(away).length, PIECES);
  // and it is gone in the morning
  play(away, 'day 1; wait 2');
  assert.deepEqual(pieces(away), []);
}

// ---- the lanterns: each takes a spell of its own element and no other
{
  const w = supperDay('area hill; clock 17:01; wait 3; area town');
  LAMPS.forEach((l, i) => {
    const at = `tp ${l.x / TILE + (i < 2 ? -1.8 : 1.8)} ${l.y / TILE}; face ${i < 2 ? 'e' : 'w'}; clock 17:05`, spell = { fire: 1, water: 2, earth: 3, wind: 4 } as const;
    const wrong = play(w, `${at}; mana 999; clear; rune ${spell[l.element] % 4 + 1}; shape bolt; cast; wait 90`);
    assert.equal(count(wrong, 'supper-lamp'), 0, `${l.element} does not take another`);
    const right = eventsOf(play(w, `${at}; mana 999; clear; rune ${spell[l.element]}; shape bolt; cast; wait 90`), 'supper-lamp');
    assert.deepEqual(right.map(e => [e.lamp, e.element, e.lit]), [[i, l.element, i + 1]]);
  });
  assert.ok(w.supper.lit.every(Boolean));
}

// ---- the bell: everybody walks to their place, he sits down, and they all get home
const evening = (w: World): GameEvent[] => {
  const events = play(w, 'clock 17:59; wait 60');
  assert.equal(w.supper.phase, 'on');
  assert.equal(count(events, 'supper-bell'), 1);
  for (let i = 0; i < 60 && guests(w).some(a => a.x !== seatOf(SEATS[a.id] ?? 0).x); i++) play(w, 'wait 30');
  for (const a of guests(w)) assert.deepEqual([a.id, a.x, a.y, a.dir, a.state], [a.id, seatOf(SEATS[a.id] ?? 0).x, seatOf(0).y, 'south', 'idle']);
  assert.equal(guests(w).length, VILLAGERS.length);
  return play(w, `tp ${TABLE.x / TILE} ${TABLE.y / TILE + 0.9}; face n; interact; wait 1`);
};
{
  const w = supperDay('area hill; clock 17:01; wait 3; area town; tp 27 19.5');
  w.mage.hp = 5;
  const was = VILLAGERS.map(v => must(w.villagers.byId[v.id], v.id).friendship), sat = evening(w);
  const began = must(eventsOf(sat, 'supper-began')[0], 'supper began');
  assert.ok(began.first);
  assert.equal(count(play(w, 'wait 2'), 'supper-ended') + count(sat, 'supper-ended'), 1);
  assert.equal(w.supper.phase, 'done');
  assert.equal(w.mage.hp, w.mage.maxHp, 'well rested');
  VILLAGERS.forEach((v, i) => assert.ok(must(w.villagers.byId[v.id], v.id).friendship > must(was[i], v.id), `${v.id} is a better friend`));
  assert.ok(w.time.minutes >= 21 * 60);
  // out from behind the table, on foot
  assert.ok(canStand(areaIn(w, 'town'), w.mage.x, w.mage.y, w.mage.feet), 'he stands on free ground');
  play(w, 'walk n 40; walk e 160; walk s 90');
  assert.ok(w.mage.y > TABLE.y + 20, `he walks round it (${Math.round(w.mage.x)}, ${Math.round(w.mage.y)})`);
  // and once a night is enough
  assert.equal(count(play(w, `tp ${TABLE.x / TILE} ${TABLE.y / TILE + 0.9}; face n; interact; wait 2`), 'supper-began'), 0);
  // everybody is home, or on the way there
  play(w, 'wait 1500');
  for (const a of townActors(w).filter(o => o.kind === 'villager')) assert.notEqual(a.y, seatOf(0).y, `${a.id} got up`);
  // the next one is not the first
  play(w, `day ${EVERY}; clock 10:00; area hill; clock 17:01; wait 3; area town; tp 27 19.5`);
  assert.equal(must(eventsOf(evening(w), 'supper-began')[0], 'the next supper').first, false);
}
// ---- he does not come: they wait till ten, and the first supper is still to come
{
  const w = supperDay('area hill; clock 17:01; wait 3; clock 18:00; wait 2');
  assert.equal(w.supper.phase, 'on');
  assert.deepEqual(eventsOf(play(w, 'clock 22:00; wait 2'), 'supper-ended').map(e => e.sat), [false]);
  assert.equal(w.supper.been, 0);
}

// ---- what is said: the first supper, whoever is there
{
  const w = supperDay('clock 10:00'), all = firstSupper(w);
  assert.deepEqual(all.map(l => l.by), FIRST.filter(l => l.id !== 'lost').map(l => (l.by === 'host' ? 'maren' : l.by)));
  assert.ok(!all.some(l => l.text.includes('{')));
  const film = filmOf(all);
  assert.equal(film.shots.length, all.length, 'a shot for every line');
  kill(w, 'maren'); kill(w, 'wick');
  const less = firstSupper(w);
  assert.ok(!less.some(l => l.by === 'maren' || l.by === 'wick'), 'nobody speaks who is gone');
  assert.ok(less.some(l => l.by === 'tobin' && l.text.includes('Maren and Wick')), 'a place is laid for them');
  for (const v of VILLAGERS) if (!must(w.villagers.byId[v.id], v.id).dead) kill(w, v.id);
  assert.equal(hostOf(w), undefined);
  play(w, 'area hill; clock 17:01; wait 3; clock 18:00; wait 5');
  assert.equal(w.supper.phase, 'none', 'nobody is left to lay a table');
}
// ---- a month of later ones: every talk comes up before one comes again, and the story opens and closes each its own way
{
  const w = supperDay('clock 10:00', 'later'), talks: string[] = [];
  for (let n = 0; n < CHATS.length; n++) {
    const said = laterSupper(w), mid = said.filter(l => l.by !== null).map(l => l.text);
    assert.equal(said[0]?.by, null); assert.equal(said[said.length - 1]?.by, null);
    assert.ok(!said.some(l => l.text.includes('{')), said.map(l => l.text).join(' / '));
    talks.push(mid.slice(-3).join('|'));
    w.supper.been++;
  }
  assert.equal(new Set(talks).size, CHATS.length);
}

// ---- how it looks: every event is the supper's own, and every burst it asks for is there
{
  const w = supperDay('clock 16:58; tp 27 19.5'), asked = new Set<string>();
  const events = play(w, 'wait 600').filter(isSupperEvent);
  for (const e of events) {
    supperLook.effects(e, { burst: (name: string) => { asked.add(name); } });
    supperLook.sounds(e); supperLook.toast?.(e);
  }
  assert.ok(asked.has('supper-set') && 'supper-set' in SUPPER_BURSTS);
}

// ---- the saves: one from before this was built is at peace if she was gone, and goes on to its first supper
{
  const old = (phase: 'over' | 'before'): World => {
    const w = newGame(1);
    play(w, 'day 5');
    w.siege.phase = phase;
    const data: unknown = JSON.parse(saveText(w));
    assert.ok(typeof data === 'object' && data !== null && 'world' in data && typeof data.world === 'object' && data.world !== null);
    const world: Record<string, unknown> = { ...data.world, version: 29 };
    delete world['supper'];
    return must(loadSave(JSON.stringify({ ...data, version: 29, world })), 'an old save');
  };
  const w = old('over');
  assert.ok(w.defense.over);
  play(w, 'clock 9:00; wait 2');
  assert.ok(w.supper.first > 0);
  const before = old('before');
  assert.ok(!before.defense.over);
  assert.deepEqual(before.supper, newSupper());
  // and in the middle of one
  const mid = supperDay('area hill; clock 17:01; wait 3; clock 18:00; wait 2');
  assert.deepEqual(must(loadSave(saveText(mid)), 'a save at supper').supper, mid.supper);
}
assert.ok(BELL_AT < 21 * 60);
console.log('supper ok');
