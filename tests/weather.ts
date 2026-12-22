// The weather (src/game/weather.ts, sky.ts, data/skies.ts): the days it comes by itself, the stormglass and what each
// element does in it, what rain, fog and a thunderstorm do to the garden, fire, sight, monsters, the mage and the tide,
// and that a clear world is left exactly as it was.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { areaOf } from '../src/game/areas';
import { TOWER_TOP } from '../src/game/areas/towerTop';
import { WORKSHOP } from '../src/game/areas/workshop';
import { FIRST_DEFENSE_DAY } from '../src/game/calendar';
import { UPGRADES } from '../src/game/data/upgrades';
import { GLASS_ELEMENTS, SKIES, SKY_IDS, skyOf, WEATHER } from '../src/game/data/skies';
import { landEffect } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { areaHere, areaIn } from '../src/game/here';
import { landIn, light, tallMask } from '../src/game/land';
import { loadSave, saveText } from '../src/game/save';
import { fireShare, forecast, outdoors, sightShare, skyHere, windNow } from '../src/game/sky';
import { stateOf } from '../src/game/states';
import { surgeOf } from '../src/game/areas/sea';
import { HIGH_LEVEL, HIGH_TIDE, tideLevel } from '../src/game/tide';
import { STORMGLASS } from '../src/game/weather';
import { newGame, newWorld, type World } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { ambienceFor, soundsForEvents } from '../src/scenes/sound';
import { must } from '../src/must';

const world = (script: string, seed = 5): World => { const w = newWorld(seed); play(w, script); return w; };
/** The nth morning, without playing the days before it. */
const dawn = (w: World): void => { play(w, 'day 1; wait 2'); };

// ---- the table, and what a glass of elements makes
assert.deepEqual(SKIES.map(s => s.id), [...SKY_IDS]);
assert.deepEqual([skyOf([]), skyOf(['water']), skyOf(['water', 'wind']), skyOf(['fire', 'water']), skyOf(['fire']), skyOf(['wind'])], [null, 'rain', 'storm', 'fog', 'clear', 'clear']);
assert.equal(skyOf(['fire', 'water', 'wind']), 'storm');
for (const a of GLASS_ELEMENTS) for (const b of GLASS_ELEMENTS) assert.equal(skyOf([a, b]), skyOf([b, a]), 'the order they go in does not matter');

// ---- by itself: a plain world stays clear; a new game is clear for its opening days, never storms on the first raid, and sees every sky in time
{
  const plain = newWorld(3);
  for (let i = 0; i < 20; i++) { dawn(plain); assert.equal(plain.weather.today, 'clear'); }
  const seen: Record<string, number> = {};
  for (let seed = 1; seed <= 40; seed++) {
    const w = newGame(seed);
    assert.ok(w.weather.natural);
    for (let d = 2; d <= 14; d++) {
      const promised = forecast(w);
      dawn(w);
      assert.equal(w.weather.today, promised, 'the forecast comes true');
      if (d <= WEATHER.calmDays) assert.equal(w.weather.today, 'clear', `day ${d} is clear`);
      else seen[w.weather.today] = (seen[w.weather.today] ?? 0) + 1;
      if (d === FIRST_DEFENSE_DAY) assert.notEqual(w.weather.today, 'storm', 'the first raid is spared');
    }
  }
  for (const id of SKY_IDS) assert.ok((seen[id] ?? 0) > 5, `${id} comes by itself`);
  assert.ok((seen.clear ?? 0) > (seen.rain ?? 0) && (seen.rain ?? 0) > (seen.storm ?? 0), 'mostly clear, sometimes rain, seldom a storm');
}

// the rest of the tower, which opens the top floor
const REST = UPGRADES.filter(u => u.id !== STORMGLASS);
const OPEN = REST.map(u => `upgrade ${u.id}; wait 2`).join('; ');

// ---- the stormglass: on the top floor only once built, charged by spells, emptied by earth, and what it holds is tomorrow
const AT_GLASS = 'area tower-top; tp 4.7 5.6; face n';
{
  const w = world(`${AT_GLASS}; wait 1`);
  const stairs = (): boolean[] => { const room = areaIn(w, WORKSHOP); return [room.exits.some(e => e.to === TOWER_TOP), room.props.some(p => p.id === 'stairs-up')]; };
  const there = (): boolean => areaHere(w).props.some(p => p.id === STORMGLASS);
  assert.deepEqual(stairs(), [false, false], 'no way up until the floor is open');
  play(w, OPEN);
  assert.deepEqual(stairs(), [true, true]);
  assert.ok(!there(), 'not there until it is built');
  play(w, 'upgrade stormglass; wait 2');
  assert.ok(there());
  const cast = (rune: number): GameEvent[] => play(w, `mana 100; rune ${rune}; shape bolt; cast; wait 90; clear; wait 1`);
  const water = cast(2);
  assert.deepEqual(eventsOf(water, 'glass-charged').map(e => [[...e.with], e.was, e.sky]), [[['water'], null, 'rain']]);
  assert.ok(eventsOf(water, 'glass-charged').length === 1 && soundsForEvents(eventsOf(water, 'glass-charged')).includes('glass-turn'));
  assert.equal(forecast(w), 'rain');
  cast(4); assert.equal(forecast(w), 'storm');
  const earth = cast(3);
  assert.equal(eventsOf(earth, 'glass-emptied').length, 1);
  assert.equal(forecast(w), 'clear');
  cast(2); cast(1); assert.equal(forecast(w), 'fog');
  // it rides through a save, and is spent in the morning
  const back = must(loadSave(saveText(w)), 'the save');
  assert.deepEqual(back.weather, w.weather);
  dawn(w);
  assert.equal(w.weather.today, 'fog'); assert.deepEqual(w.weather.glass, []); assert.equal(forecast(w), 'clear');
}
// up the stairs and down again on foot
{
  const w = world(`${OPEN}; area ${WORKSHOP}; tp 1.5 3.8; walk n 40; wait 90`);
  assert.equal(w.mage.area, TOWER_TOP);
  // the stairs come up northward, so the way down is back the way he came
  play(w, 'walk s 40; wait 90');
  assert.equal(w.mage.area, WORKSHOP);
}
// an order for it waits until the floor is open
{
  const w = world('calm; tp 33.7 10.9; face n; gold 900; give ore 20; give crystal 9');
  assert.deepEqual(eventsOf(play(w, 'order stormglass'), 'act-refused').map(e => e.reason), ['locked']);
  for (const u of REST) {
    assert.deepEqual(eventsOf(play(w, 'order stormglass'), 'act-refused').map(e => e.reason), ['locked']);
    play(w, `upgrade ${u.id}; wait 2`);
  }
  assert.equal(eventsOf(play(w, 'order stormglass'), 'upgrade-ordered').length, 1);
}

// ---- rain: everyone out in it is wet, fire bites less and grass fires go out
{
  const w = world('calm; area forest; tp 14 11; monster capling 17 11; wait 1; weather rain; wait 130');
  assert.equal(skyHere(w), 'rain');
  assert.equal(stateOf(w, w.mage.id), 'wet'); assert.equal(stateOf(w, 'dev:1'), 'wet');
  assert.equal(fireShare(w), WEATHER.dampFire);
  play(w, 'area tower; wait 1');
  assert.equal(skyHere(w), 'clear', 'not under a roof'); assert.equal(fireShare(w), 1);
  assert.equal(ambienceFor(w), 'hearth-rain');
  assert.ok(!outdoors('mine') && outdoors('town'));
}
{
  const burning = (sky: string): number => {
    const w = world(`calm; area forest; weather ${sky}; wait 1`), tall = must(tallMask(areaOf('forest')), 'tall grass');
    const cells = [...tall.keys()].filter(i => tall[i]).slice(0, 60);
    for (const i of cells) light(w, [], 'forest', i, true);
    play(w, 'wait 100');
    return Object.keys(must(landIn(w, 'forest'), 'the forest floor').fire).length;
  };
  assert.ok(burning('rain') < burning('clear') / 3, 'rain puts a grass fire out');
}

// ---- the garden: rain waters every plot, fog only the redcaps
{
  const w = world('area hill; tp 14 13; wait 1');
  for (const [id, crop] of [['hill:1', 'herb'], ['hill:2', 'shroom']] as const) w.garden.plots[id] = { area: 'hill', tx: 14, ty: 13, crop, growth: 0, watered: false };
  const wet = (): Array<string | null> => Object.values(w.garden.plots).filter(p => p.watered).map(p => p.crop);
  w.garden.day = w.time.day;
  play(w, 'weather fog; wait 125');
  assert.ok(wet().every(c => c === 'shroom') && wet().length > 0);
  play(w, 'weather rain; wait 125');
  assert.equal(wet().length, Object.keys(w.garden.plots).length);
}

// ---- fog: half the sight, and a spell from out of it hits a monster that has not seen the mage harder
{
  const hurt = (sky: string, seen: boolean): number => {
    const w = world(`calm; area forest; tp 14 11; monster capling 17 11; wait 1; weather ${sky}; wait 1`);
    const c = must(stateIn(w, 'forest').actors.find(a => a.id === 'dev:1'), 'the Capling'), was = c.hp;
    if (seen) must(w.monsters.brains['dev:1'], 'its brain').target = w.mage.id;
    landEffect(w, [], { tag: 'force', damage: 10 }, { id: w.mage.id, team: w.mage.team }, { kind: 'actor', id: c.id }, c.x, c.y);
    return was - c.hp;
  };
  assert.equal(hurt('fog', false), hurt('clear', false) * WEATHER.ambush);
  assert.equal(hurt('fog', true), hurt('clear', true));
  const w = world('area forest; weather fog');
  assert.equal(sightShare(w), WEATHER.fogSight);
}

// ---- a thunderstorm: a bolt is marked first, then strikes whoever is still there, monster or mage, and never a villager
{
  const w = world('calm; area forest; tp 14 11; monster capling 15 11; wait 1; weather storm');
  const events = play(w, `wait ${WEATHER.boltMax * 8}`), marks = eventsOf(events, 'bolt-marked'), struck = eventsOf(events, 'bolt-struck');
  assert.ok(marks.length >= 6 && Math.abs(marks.length - struck.length) <= 1);
  for (const [i, s] of struck.entries()) assert.deepEqual([s.x, s.y], [marks[i]?.x, marks[i]?.y], 'it lands where it was marked');
  assert.ok(windNow(w).x < 0, 'the wind blows');
  assert.ok(ambienceFor(w) === 'storm');
  const hit = (who: 'mage' | 'monster'): number => {
    const v = world('calm; area forest; tp 14 11; monster capling 24 11; wait 1; weather storm; wait 1');
    const a = who === 'mage' ? v.mage : must(stateIn(v, 'forest').actors.find(x => x.id === 'dev:1'), 'the Capling'), was = a.hp;
    v.weather.bolts = [{ x: a.x, y: a.y, t: 2 }];
    play(v, 'wait 3');
    return was - a.hp;
  };
  assert.equal(hit('mage'), WEATHER.boltMage);
  assert.ok(hit('monster') >= Math.min(WEATHER.boltMonster, 20));
  const town = world('calm; wait 1; weather storm; wait 1'), v = must(stateIn(town, 'town').actors.find(a => a.kind === 'villager'), 'a villager'), hp = v.hp;
  town.weather.bolts = [{ x: v.x, y: v.y, t: 1 }];
  play(town, 'wait 3');
  assert.equal(v.hp, hp, 'no villager is ever struck');
}

// ---- and the tide: a storm lifts it, the road into the beach stays dry, and by morning there are things on the sand
{
  const w = world('calm; area beach; wait 1; weather storm');
  assert.equal(surgeOf(w), WEATHER.surge);
  assert.equal(tideLevel(HIGH_TIDE, WEATHER.surge), HIGH_LEVEL + WEATHER.surge);
  play(w, 'clock 19:00; wait 2');
  const start = areaOf('beach').start, now = areaHere(w), at = Math.round(start.y / 32) * (now.cols + 1) + Math.round(start.x / 32);
  assert.notEqual(now.corners[at], 'water');
  assert.equal(now.corners[at], areaOf('beach').corners[at], 'the way in stays dry');
  dawn(w); play(w, 'wait 2');
  const left = w.drops.list.filter(d => d.area === 'beach').length;
  assert.equal(left, WEATHER.washed.reduce((n, r) => n + r.count, 0));
}
console.log('weather ok');
