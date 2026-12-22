// The duel with the mage queen: how it starts, her guard, a spell of hers broken by the opposite element and the mana that comes back,
// every one of her spells dodged and not dodged, the stages, what a knock-out costs, her end, saves, and that players made of code
// can win it in the time it is meant to take.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { Duelist } from '../src/features/queen/dev/player';
import { isQueenEvent } from '../src/features/queen/rules/events';
import { herself, newDuel } from '../src/features/queen/rules/duel';
import { DOOR, HALL, hallOpen, HER_SPOTS, ROOM } from '../src/features/queen/rules/hall';
import { doorShut, isOpen, stageOf } from '../src/features/queen/rules/reading';
import { cast, stepPerils } from '../src/features/queen/rules/spells';
import { DUEL, FIRE, GUARD, OPPOSITE, QUEEN, SPIKES, STAGES, STONES, WAVE, WINDS, type Element } from '../src/features/queen/rules/tables';
import { queenLook, QUEEN_BURSTS } from '../src/features/queen/look/look';
import type { Actor } from '../src/game/actors';
import { canStand } from '../src/game/area';
import { areaOf } from '../src/game/areas';
import { monsterRow } from '../src/game/data/monsters';
import { landEffect, type Effect } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { loadSave, saveText } from '../src/game/save';
import { newWorld, stepWorld, type World } from '../src/game/world';
import { must } from '../src/must';
import { soundsForEvents } from '../src/scenes/sound';

/** The mage in the hall with every shape, before she has seen him. */
const inHall = (seed = 1): World => { const w = newWorld(seed); play(w, 'teach; area hall; wait 1'); return w; };
const queen = (w: World): Actor => must(herself(w), 'the queen');
/** Step until something is so, and give back the events on the way. */
function until(w: World, so: (w: World) => boolean, most = 2000): GameEvent[] {
  const out: GameEvent[] = [];
  for (let n = 0; !so(w); n++) { assert.ok(n < most, 'it came to that'); out.push(...stepWorld(w, IDLE)); }
  return out;
}
/** In the middle of the duel: the first stone just lit, with this element, he out of the way of everything. */
function warned(element: Element, stage = 0, seed = 1): World {
  const w = inHall(seed);
  w.mage.y = 9 * 32;
  until(w, x => x.duel.act === 'warn');
  w.duel.stage = stage; w.duel.element = element;
  return w;
}
/** A spell of the mage's landing on her, as the rules report it, in the step that is under way. */
function hit(w: World, fx: Effect): GameEvent[] {
  const her = queen(w), events: GameEvent[] = [];
  landEffect(w, events, fx, { id: 'mage', team: w.mage.team }, { kind: 'actor', id: her.id }, her.x, her.y);
  return events;
}
const count = (es: readonly GameEvent[], type: GameEvent['type']): number => es.filter(e => e.type === type).length;

// ---- the tables hang together
{
  assert.equal(monsterRow(QUEEN).weak, null, 'no element is worse for her than another');
  for (const e of STONES) assert.equal(OPPOSITE[OPPOSITE[e]], e, 'opposites are each other\'s');
  STAGES.forEach((s, i) => { assert.equal(s.open.length, s.chain + 1, `stage ${i + 1} says how long she is open for each count broken`); assert.ok(i === 0 || s.under < must(STAGES[i - 1], 'one before').under); });
  assert.ok(Math.min(...STAGES.map(s => s.warn)) >= 90, 'a second and a half to answer, at the least: a phone needs it');
  const hall = areaOf(HALL);
  assert.ok(canStand(hall, hall.start.x, hall.start.y, { halfW: 5, halfD: 3 }));
  for (const s of HER_SPOTS) assert.ok(canStand(hall, s.x, s.y, queen(inHall()).feet), `she fits at ${s.x}, ${s.y}`);
  for (const x of hallOpen.exits) assert.ok(canStand(areaOf(x.to), x.at.x, x.at.y, { halfW: 5, halfD: 3 }), 'the way out leads to open ground');
}

// ---- she waits, asks once he comes up to her, and then they fight: the door is shut and the day stands still for as long
{
  const w = inHall();
  assert.equal(w.duel.phase, 'waits');
  play(w, 'wait 300');
  assert.equal(w.duel.phase, 'waits', 'she lets him look round');
  assert.equal(doorShut(w), false);
  w.mage.y = 9 * 32;
  const es = until(w, x => x.duel.phase === 'fight');
  assert.deepEqual(es.filter(isQueenEvent).map(e => e.type).slice(0, 2), ['queen-asks', 'duel-began']);
  assert.ok(es.some(e => e.type === 'queen-asks' && e.first));
  assert.ok(doorShut(w));
  const at = w.time.minutes;
  play(w, 'wait 120');
  assert.equal(w.time.minutes, at, 'nobody passes out in the middle of it');
  w.mage.x = DOOR.x; w.mage.y = DOOR.y - 20; w.mage.invuln = 9999;
  play(w, 'walk s 60');
  assert.equal(w.mage.area, HALL, 'her barrier holds him in');
  assert.ok(w.mage.y < DOOR.y);
}

// ---- her guard takes half of everything, and nothing once she is open
{
  const w = warned('fire'), her = queen(w);
  for (const tag of [...STONES, 'force'] as const) { const before = her.hp; hit(w, { tag, damage: 20, react: false }); assert.equal(before - her.hp, 20 * GUARD, `${tag} on her guard`); }
  w.duel.act = 'open';
  assert.ok(isOpen(w));
  const before = her.hp;
  hit(w, { tag: 'water', damage: 20, react: false });
  assert.equal(before - her.hp, 20);
}

// ---- the opposite element breaks a spell while its stone is lit, whatever its shape, and gives back what it cost; any other does not
for (const shape of ['bolt', 'spray', 'ring'] as const) for (const element of STONES) {
  const w = warned(element), her = queen(w), rune = STONES.indexOf(OPPOSITE[element]) + 1;
  w.mage.x = her.x; w.mage.y = her.y + 34; w.mage.invuln = 9999;
  play(w, `face n; mana 50; rune ${rune}; shape ${shape}; cast`);
  const es = until(w, x => x.duel.act !== 'warn' && x.duel.act !== 'cast', 400);
  assert.equal(count(es, 'queen-broken'), 1, `${OPPOSITE[element]} ${shape} breaks ${element}`);
  assert.equal(count(es, 'queen-cast'), 0);
  assert.equal(count(es, 'queen-open'), 1, 'one broken spell opens her in the first stages');
  assert.ok(w.mage.mana >= 50, 'the mana came back');
  assert.deepEqual(w.duel.spells, []);
}
for (const element of STONES) {
  const w = warned(element), her = queen(w), wrong = must(STONES.find(e => e !== element && e !== OPPOSITE[element]), 'another');
  w.mage.x = her.x; w.mage.y = her.y + 34; w.mage.invuln = 9999;
  play(w, `face n; mana 50; rune ${STONES.indexOf(wrong) + 1}; shape bolt; cast`);
  const es = until(w, x => x.duel.act === 'cast', 400);
  assert.equal(count(es, 'queen-broken'), 0, `${wrong} does not break ${element}`);
  assert.ok(w.mage.mana < 50);
}
// what two states make of each other is no answer of his
{
  const w = warned('fire'), es = hit(w, { tag: 'water', damage: 1, react: false });
  assert.equal(count(es, 'effect-landed'), 1);
  const after = stepWorld(w, IDLE);
  assert.equal(count(after, 'queen-broken'), 0);
}

// ---- a row left alone: the spell leaves her when its stone has run out, and she is not open for it
{
  const w = warned('water');
  w.mage.invuln = 99999;
  const es = until(w, x => x.duel.act === 'glide' || x.duel.act === 'warn' && x.duel.actT < 2 && x.duel.made > 0, 600);
  assert.equal(count(es, 'queen-cast'), 1);
  assert.equal(count(es, 'queen-open'), 0);
}
// at the last she rests after every row, so somebody who only dodges can finish it
assert.ok(must(must(STAGES[3], 'the last').open[0], 'how long') > 0);

// ---- each of her spells hits somebody who stands still, and not somebody who gets out of its way as it asks to be
{
  /** Nothing but her spell on its way, at a mage who does as `way` says (a step's walk), until it is all gone. */
  const face = (element: Element, way: (w: World) => { x: number; y: number }, at = { x: 11 * 32, y: 10 * 32 }): number => {
    const w = inHall(4), her = queen(w), m = w.mage;
    w.duel.phase = 'fight'; m.x = at.x; m.y = at.y;
    const hp = m.hp;
    cast(w, her, element);
    for (let n = 0; w.duel.spells.length; n++) {
      assert.ok(n < 900, `${element} runs out`);
      const go = way(w), s = 96 / 60; // (a walk's pace)
      m.x = Math.max(ROOM.x0, Math.min(ROOM.x1, m.x + go.x * s)); m.y = Math.max(ROOM.y0, Math.min(ROOM.y1, m.y + go.y * s));
      m.invuln = Math.max(0, m.invuln - 1);
      stepPerils(w, [], her);
    }
    return hp - m.hp;
  };
  const still = (): { x: number; y: number } => ({ x: 0, y: 0 });
  assert.equal(face('fire', still), FIRE.damage, 'one ball of the fan finds him');
  assert.equal(face('water', still), WAVE.damage);
  assert.equal(face('earth', still), SPIKES.damage * SPIKES.marks);
  assert.ok(face('wind', still) >= WINDS.damage);

  assert.equal(face('fire', w => ({ x: w.mage.x < 11 * 32 + 23 ? 1 : 0, y: 0 })), 0, 'a few steps to the side and he is between two of them');
  assert.equal(face('water', w => { const p = w.duel.spells.find(s => s.kind === 'wave'); return { x: 0, y: p?.kind === 'wave' ? Math.max(-1, Math.min(1, (p.gap - w.mage.y) / 4)) : 0 }; }), 0, 'there is time to walk to the gap');
  assert.equal(face('earth', w => ({ x: w.mage.x < ROOM.x1 - 10 ? 1 : 0, y: 0 }), { x: 6 * 32, y: 10 * 32 }), 0, 'who keeps walking is never where they come up');
  // round the hall at a walk, which is faster than they are
  let turn = 0;
  assert.equal(face('wind', () => { turn += 0.014; return { x: Math.cos(turn), y: -Math.sin(turn) }; }, { x: 11 * 32, y: 12.6 * 32 }), 0, 'the winds can be walked away from');
}

// ---- a dodge carries him through any of them
for (const element of STONES) {
  const w = inHall(2), her = queen(w), m = w.mage;
  w.duel.phase = 'fight';
  cast(w, her, element);
  for (const p of w.duel.spells) if ('y' in p) { p.x = m.x; p.y = m.y; if (p.kind === 'mark') p.t = SPIKES.fuse - 1; } else if (p.kind === 'wave') p.x = m.x;
  m.invuln = 10;
  const hp = m.hp;
  stepPerils(w, [], her);
  assert.equal(m.hp, hp, `through her ${element}`);
}

// ---- a new stage at each quarter of her health, and only once she is done with what she was at
{
  const w = warned('fire'), her = queen(w);
  w.mage.invuln = 99999;
  her.hp = her.maxHp * 0.5;
  assert.equal(w.duel.stage, 0);
  const es = until(w, x => x.duel.stage !== 0, 900);
  assert.deepEqual(eventsOf(es, 'queen-stage').map(e => e.stage), [2], 'straight to the stage her health is at');
  assert.equal(stageOf(w).chain, 2);
}

// ---- a knock-out: she lets him be, has all her health back, and asks again without her speech; he wakes by the door
{
  const w = warned('fire');
  queen(w).hp = 60; w.mage.hp = 1;
  w.duel.spells.push({ kind: 'mark', n: 900, x: w.mage.x, y: w.mage.y, t: SPIKES.fuse - 1 });
  const es: GameEvent[] = [];
  while (count(es, 'mage-woke') === 0) { es.push(...stepWorld(w, IDLE)); assert.ok(es.length < 900, 'he wakes'); }
  assert.equal(count(es, 'mage-down'), 1);
  assert.deepEqual([w.duel.phase, w.duel.spells.length], ['waits', 0]);
  assert.equal(w.mage.area, HALL);
  assert.ok(Math.hypot(w.mage.x - hallOpen.start.x, w.mage.y - hallOpen.start.y) < 40);
  play(w, 'wait 2');
  assert.equal(queen(w).hp, queen(w).maxHp);
  w.mage.y = 9 * 32;
  assert.ok(until(w, x => x.duel.phase === 'asks').some(e => e.type === 'queen-asks' && !e.first), 'she remembers him');
}

// ---- her end: the stones crack one after another, she is gone, and she stays gone
{
  const w = warned('wind'), her = queen(w);
  her.hp = 1; w.duel.act = 'open'; w.duel.actT = 0; w.duel.openFor = 600; her.state = 'open'; w.mage.invuln = 99999;
  w.mage.x = her.x; w.mage.y = her.y + 34;
  play(w, 'face n; mana 99; rune 1; shape bolt; cast');
  const end = until(w, x => x.duel.phase === 'over' && x.duel.t >= DUEL.gone, 900);
  assert.deepEqual(eventsOf(end, 'stone-cracked').map(e => e.element), [...STONES]);
  assert.equal(count(end, 'queen-gone'), 1);
  assert.equal(doorShut(w), false, 'the way home is open');
  play(w, 'wait 200; area town; wait 5');
  w.mage.area = HALL; w.mage.x = hallOpen.start.x; w.mage.y = 9 * 32; // (the dev tools' own way in starts the duel over)
  play(w, 'wait 300');
  assert.equal(herself(w), undefined);
  assert.equal(w.duel.phase, 'over');
  const back = loadSave(saveText(w));
  assert.equal(back?.duel.phase, 'over', 'a save keeps it');
}

// ---- a save in the middle of it goes on as it was, and one from before it has a hall nobody has been in
{
  const w = warned('fire', 1);
  play(w, 'wait 260');
  const twin = must(loadSave(saveText(w)), 'the save');
  for (let n = 0; n < 400; n++) assert.deepEqual(stepWorld(twin, IDLE), stepWorld(w, IDLE));
  assert.deepEqual(newWorld(1).duel, newDuel());
}

// ---- it all sounds: every one of her events but the start, which the music marks, and each element has its own
{
  const at = { x: 0, y: 0 };
  const all: GameEvent[] = [{ type: 'queen-asks', first: true, ...at }, ...STONES.flatMap((element): GameEvent[] => [{ type: 'queen-warns', element, steps: 90, ...at }, { type: 'queen-cast', element, ...at }]), { type: 'queen-broken', element: 'fire', ...at },
    { type: 'queen-open', steps: 90, ...at }, { type: 'queen-rose', ...at }, { type: 'queen-glides', ...at }, { type: 'queen-stage', stage: 1, ...at }, { type: 'queen-ball-burst', ...at }, { type: 'queen-spikes', ...at }, { type: 'queen-whirl-gone', ...at },
    { type: 'duel-won', ...at }, { type: 'stone-cracked', element: 'fire', ...at }, { type: 'queen-gone', ...at }];
  const heard = all.map(e => soundsForEvents([e]));
  assert.ok(heard.every(h => h.length === 1), 'one each');
  assert.equal(new Set(heard.map(h => h[0])).size, all.length, 'no two share one');
  for (const e of STONES) for (const k of ['loose', 'broken']) assert.ok(`queen-${k}-${e}` in QUEEN_BURSTS);
  const w = inHall();
  assert.equal(queenLook.track?.(w), 'quiet');
  w.duel.phase = 'fight';
  assert.equal(queenLook.track?.(w), 'duel');
  w.mage.area = 'town';
  assert.equal(queenLook.track?.(w), null, 'the town keeps its own');
}

// ---- players made of code: one who answers her spells after a little over half a second wins in two to three minutes, unharmed enough to go on
{
  const took: number[] = [];
  for (let seed = 1; seed <= 3; seed++) {
    const w = inHall(seed), p = new Duelist(w, { react: 35, answers: true, dodges: true });
    let n = 0, downs = 0;
    for (; w.duel.phase !== 'over' && n < 60 * 300; n++) downs += count(p.step(), 'mage-down');
    assert.equal(w.duel.phase, 'over', `seed ${seed}: she can be beaten`);
    assert.equal(downs, 0);
    took.push(Math.round(n / 60));
  }
  assert.ok(took.every(s => s >= 90 && s <= 200), `it takes as long as it is meant to: ${took.join(', ')} seconds`);
}
console.log('queen ok');
