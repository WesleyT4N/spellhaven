// Lasting states and reactions (states.ts): what each element leaves on the mage and monsters, the design's
// reaction table cell by cell, Burning hurting over time, Steam's scald, Fanned flames jumping, Muddy and Baked
// holding a monster back, a Wet one sliding farther, every state wearing off, each monster's own reaction (the
// doused Lantern Shade, steam through a crab's shell, imps spreading fire, a muddy Capling unable to spit),
// villagers soaked or muddied but never burned and remarking on it, props that catch fire (hay, brambles), and
// older saves.
import assert from 'node:assert/strict';
import { play } from '../src/dev/script';
import { douseTimes, landEffect, shelled, type Effect, type Tag } from '../src/game/effects';
import { eventsOf, type GameEvent } from '../src/game/events';
import { stateHere } from '../src/game/here';
import { loadSave, saveText } from '../src/game/save';
import { anyHeld, BURN_DAMAGE, BURN_EVERY, FAN_REACH, LONGEST, propStateOf, SPREAD_REACH, STATE_STEPS, STEAM_DAMAGE, stateOf, stepStates, type StateId } from '../src/game/states';
import { areaOf } from '../src/game/areas';
import { spellFor } from '../src/game/data/spells';
import { newWorld, stepWorld, WORLD_VERSION, type World } from '../src/game/world';
import { IDLE } from '../src/game/intent';
import { stepRemarks } from '../src/game/talk';
import { CHAT_POINTS } from '../src/game/villagers';
import { villagerRow } from '../src/game/data/villagers';
import { statesFx } from '../src/scenes/worldFx';
import { must } from '../src/must';
import { obj, parseObj } from './helpers/json';

/** A town world at noon with monsters standing still where the script puts them (dev:1, dev:2 ...). */
function town(monsters: string): World {
  const w = newWorld();
  play(w, `calm; wait 1; area town; tp 20 17; face e; ${monsters}`);
  return w;
}
const monster = (w: World, id: string) => must(stateHere(w).actors.find(a => a.id === id), id);
const MAGE = { id: 'mage', team: 'town' as const }, WILD = { id: 'dev:9', team: 'wild' as const };
/** Land one element on an actor from the mage, as a spell would. */
function land(w: World, id: string, tag: Tag, extra: Partial<Effect> = {}): GameEvent[] {
  const events: GameEvent[] = [], a = id === 'mage' ? w.mage : monster(w, id);
  // (the mage takes states only from the other side: no friendly fire)
  landEffect(w, events, { tag, ...extra }, id === 'mage' ? WILD : MAGE, { kind: 'actor', id }, a.x, a.y);
  return events;
}
const reactions = (events: GameEvent[]): string[] => eventsOf(events, 'reaction').map(e => `${e.actor}:${e.reaction}`);
/** Put an actor in a state by landing the elements that make it. */
const MAKE: Record<StateId, Tag[]> = { wet: ['water'], burning: ['fire'], muddy: ['water', 'earth'], baked: ['water', 'earth', 'fire'] };
function make(w: World, id: string, s: StateId): void {
  for (const tag of MAKE[s]) land(w, id, tag, { damage: 0 });
  assert.equal(stateOf(w, id), s, `${id} made ${s}`);
}

// ---- each element on a plain Bramble Imp (flammable): water wets, fire sets it Burning, earth and wind leave nothing
let w = town('monster bramble-imp 23 17');
assert.deepEqual(reactions(land(w, 'dev:1', 'water')), ['dev:1:wet']);
assert.equal(stateOf(w, 'dev:1'), 'wet');
w = town('monster bramble-imp 23 17');
assert.deepEqual(reactions(land(w, 'dev:1', 'fire', { damage: 1 })), ['dev:1:caught']);
assert.equal(stateOf(w, 'dev:1'), 'burning');
for (const tag of ['earth', 'wind'] as const) {
  w = town('monster bramble-imp 23 17');
  assert.deepEqual(reactions(land(w, 'dev:1', tag)), [], `${tag} on nothing leaves nothing`);
  assert.equal(stateOf(w, 'dev:1'), null);
}
// a Shell Crab does not burn: fire only hurts it
w = town('monster shell-crab 23 17');
land(w, 'dev:1', 'fire', { damage: 1 });
assert.equal(stateOf(w, 'dev:1'), null, 'a crab does not catch');

// ---- the reaction table, cell by cell: [element, state it lands on, reaction, state after]
const TABLE: Array<[Tag, StateId, string, StateId | null]> = [
  ['fire', 'wet', 'steam', null], ['fire', 'burning', 'longer', 'burning'], ['fire', 'muddy', 'baked', 'baked'],
  ['water', 'wet', 'longer', 'wet'], ['water', 'burning', 'doused', 'wet'], ['water', 'muddy', 'washed', null],
  ['earth', 'wet', 'muddied', 'muddy'], ['earth', 'burning', 'smothered', null], ['earth', 'muddy', 'longer', 'muddy'],
  ['wind', 'wet', 'dried', null], ['wind', 'burning', 'fanned', 'burning'], ['wind', 'muddy', 'dried', null],
];
for (const [tag, from, reaction, to] of TABLE) {
  w = town('monster bramble-imp 23 17');
  make(w, 'dev:1', from);
  const events = land(w, 'dev:1', tag);
  assert.deepEqual(reactions(events).filter(r => r.startsWith('dev:1:')), [`dev:1:${reaction}`], `${tag} on ${from}`);
  assert.equal(stateOf(w, 'dev:1'), to, `${tag} on ${from} leaves ${to}`);
}
// nothing reacts with Baked: it holds until it wears off
for (const tag of ['fire', 'water', 'earth', 'wind'] as const) {
  w = town('monster bramble-imp 23 17');
  make(w, 'dev:1', 'baked');
  assert.deepEqual(reactions(land(w, 'dev:1', tag)), []);
  assert.equal(stateOf(w, 'dev:1'), 'baked');
}

// ---- longer never runs past LONGEST times the first length
w = town('monster bramble-imp 23 17');
for (let i = 0; i < 5; i++) land(w, 'dev:1', 'water');
assert.equal(must(w.states.actors['dev:1'], 'held').left, STATE_STEPS.wet * LONGEST);
// (anyHeld is what a reader for every frame asks first: someone holds a state here, and no prop does)
assert.ok(anyHeld(w.states.actors) && !anyHeld(w.states.props));
assert.ok(!anyHeld(newWorld().states.actors) && !anyHeld(newWorld().states.props), 'a new world holds no state');

// ---- Steam: fire on a Wet monster scalds it and the monsters close by, and leaves nothing
w = town('monster bramble-imp 23 17; monster capling 23.5 17; monster capling 27 17');
for (const id of ['dev:1', 'dev:2', 'dev:3']) monster(w, id).hp = 99;
make(w, 'dev:1', 'wet');
let events = land(w, 'dev:1', 'fire');
assert.deepEqual(reactions(events), ['dev:1:steam']);
const scalded = eventsOf(events, 'actor-hurt').map(e => `${e.actor}:${e.amount}`);
assert.ok(scalded.some(s => s.startsWith('dev:1:')) && scalded.includes(`dev:2:${STEAM_DAMAGE}`), `the puff scalds the one it was on and its neighbour: ${scalded.join(' ')}`);
assert.ok(!scalded.some(s => s.startsWith('dev:3:')), 'and not one further off');
assert.equal(stateOf(w, 'dev:2'), null, 'the scald itself leaves nothing');

// ---- Burning hurts BURN_DAMAGE every BURN_EVERY steps for its length, on the mage's behalf, then wears off
w = town('monster bramble-imp 23 17');
monster(w, 'dev:1').hp = 99;
make(w, 'dev:1', 'burning');
const burns: GameEvent[] = [];
for (let i = 0; i < STATE_STEPS.burning; i++) stepStates(w, burns);
const ticks = eventsOf(burns, 'actor-hurt');
assert.equal(ticks.length, STATE_STEPS.burning / BURN_EVERY);
assert.ok(ticks.every(e => e.amount === BURN_DAMAGE && e.dot === true && e.source === 'mage' && e.tag === 'fire'));
assert.equal(stateOf(w, 'dev:1'), null);
assert.deepEqual(eventsOf(burns, 'state-changed').map(e => e.why), ['wore-off']);
// burning to death counts as the mage's kill, with no hit pause
w = town('monster bramble-imp 23 17');
make(w, 'dev:1', 'burning');
monster(w, 'dev:1').hp = 1;
events = [];
for (let i = 0; i < BURN_EVERY; i++) events.push(...stepWorld(w, IDLE));
assert.deepEqual(eventsOf(events, 'actor-died').map(e => `${e.actor}:${e.source}`), ['dev:1:mage']);
assert.ok(eventsOf(events, 'hit').every(e => e.pause === 0 && e.tier === 0));
assert.equal(w.states.actors['dev:1'], undefined, 'its state goes with it');

// ---- Fanned: wind on a Burning imp lights the flammable monsters close by, not a crab or one far off
w = town(`monster bramble-imp 23 17; monster capling 23.6 17; monster shell-crab 22.4 17; monster capling ${23 + (FAN_REACH + 16) / 32} 17`);
make(w, 'dev:1', 'burning');
events = land(w, 'dev:1', 'wind');
assert.deepEqual(reactions(events), ['dev:1:fanned', 'dev:2:caught']);
assert.equal(stateOf(w, 'dev:2'), 'burning');
assert.equal(stateOf(w, 'dev:3'), null);
assert.equal(stateOf(w, 'dev:4'), null);

// ---- Wet: a shove carries farther. Muddy: half speed. Baked: stuck, its pose held
const shoved = (wet: boolean): number => {
  const v = town('monster shell-crab 23 17');
  const crab = monster(v, 'dev:1');
  crab.state = 'windup'; // open, so the shove lands
  if (wet) make(v, 'dev:1', 'wet');
  const x0 = crab.x;
  land(v, 'dev:1', 'force', { push: 16 });
  return crab.x - x0;
};
assert.ok(shoved(true) > shoved(false) * 1.4, `wet ${shoved(true)} dry ${shoved(false)}`);
const walked = (s: StateId | null): number => {
  const v = newWorld();
  play(v, 'wait 1; area town; tp 20 17; face e; monster bramble-imp 26 17');
  if (s) make(v, 'dev:1', s);
  const imp = monster(v, 'dev:1'), x0 = imp.x;
  for (let i = 0; i < 40; i++) stepWorld(v, IDLE);
  return Math.abs(imp.x - x0);
};
const free = walked(null), muddy = walked('muddy'), baked = walked('baked');
assert.ok(free > 0 && muddy > 0 && muddy < free * 0.7, `muddy ${muddy} free ${free}`);
assert.equal(baked, 0, 'a baked imp does not move');
w = town('monster bramble-imp 23 17');
make(w, 'dev:1', 'baked');
const t0 = monster(w, 'dev:1').t;
play(w, 'calm off; wait 20');
assert.equal(monster(w, 'dev:1').t, t0, 'its pose is held');
// the mage walks at half speed while Muddy
const strode = (muddy: boolean): number => {
  const v = town('');
  if (muddy) make(v, 'mage', 'muddy');
  const x0 = v.mage.x;
  play(v, 'walk e 30');
  return v.mage.x - x0;
};
assert.ok(strode(true) < strode(false) * 0.7, `muddy mage ${strode(true)} vs ${strode(false)}`);

// ---- no friendly fire: an element from his own side leaves no state on him
w = town('');
for (const tag of ['water', 'earth', 'fire', 'wind'] as const) {
  const events: GameEvent[] = [];
  landEffect(w, events, { tag }, MAGE, { kind: 'actor', id: 'mage' }, w.mage.x, w.mage.y);
  assert.deepEqual(eventsOf(events, 'reaction'), [], `his own ${tag} leaves nothing on him`);
}
assert.equal(stateOf(w, 'mage'), null);

// ---- monsters' own reactions (data/monsters.ts)
// a Wet Lantern Shade has its light out and takes double from every hit until it dries
const hitFor = (wet: boolean): number => {
  const v = town('monster lantern-shade 23 17');
  monster(v, 'dev:1').hp = 99;
  if (wet) make(v, 'dev:1', 'wet');
  return eventsOf(land(v, 'dev:1', 'force', { damage: 5 }), 'actor-hurt').reduce((n, e) => n + e.amount, 0);
};
assert.equal(hitFor(true), hitFor(false) * douseTimes(monster(town('monster lantern-shade 23 17'), 'dev:1')));
assert.equal(hitFor(true), 10);
w = town('monster lantern-shade 23 17');
events = land(w, 'dev:1', 'water', { damage: 0 });
assert.deepEqual(eventsOf(events, 'state-changed').map(e => `${e.row}:${e.to}`), ['lantern-shade:wet'], 'the event names its row, for the doused look and sound');
// fire on a Wet Shell Crab steams inside its shell: it is hurt even tucked in, where a dry one turns the fire away
const tuckedHit = (wet: boolean): GameEvent[] => {
  const v = town('monster shell-crab 23 17');
  monster(v, 'dev:1').hp = 99;
  if (wet) make(v, 'dev:1', 'wet');
  assert.ok(shelled(monster(v, 'dev:1')), 'tucked in');
  return land(v, 'dev:1', 'fire', { damage: 6 });
};
assert.equal(eventsOf(tuckedHit(false), 'actor-hurt').length, 0);
assert.equal(eventsOf(tuckedHit(false), 'hit-blocked').length, 1);
assert.ok(eventsOf(tuckedHit(true), 'actor-hurt').some(e => e.actor === 'dev:1'), 'steam gets through');
assert.equal(eventsOf(tuckedHit(true), 'hit-blocked').length, 0);
// a Burning Bramble Imp lights the flammable monsters beside it, every burn tick; a Capling burns but spreads nothing
w = town(`monster bramble-imp 23 17; monster capling 23.6 17; monster shell-crab 22.4 17; monster capling ${23 + (SPREAD_REACH + 16) / 32} 17`);
make(w, 'dev:1', 'burning');
events = [];
for (let i = 0; i < BURN_EVERY; i++) stepStates(w, events);
assert.deepEqual(reactions(events), ['dev:2:caught']);
assert.equal(stateOf(w, 'dev:2'), 'burning');
assert.equal(stateOf(w, 'dev:3'), null, 'a crab does not catch');
assert.equal(stateOf(w, 'dev:4'), null, 'one further off does not');
w = town('monster capling 23 17; monster bramble-imp 23.6 17');
make(w, 'dev:1', 'burning');
events = [];
for (let i = 0; i < BURN_EVERY * 2; i++) stepStates(w, events);
assert.equal(stateOf(w, 'dev:2'), null, 'a burning Capling does not spread it');
// a Muddy Capling cannot spit: in reach of the mage it waits instead of winding up, and spits again once it dries
const spat = (muddy: boolean, steps: number): number => {
  const v = newWorld();
  play(v, 'wait 1; area town; tp 20 17; face e; monster capling 22.5 17');
  if (muddy) make(v, 'dev:1', 'muddy');
  let n = 0;
  for (let i = 0; i < steps; i++) n += eventsOf(stepWorld(v, IDLE), 'monster-windup').length;
  return n;
};
assert.ok(spat(false, 120) > 0, 'a dry Capling spits');
assert.equal(spat(true, STATE_STEPS.muddy - 2), 0, 'a muddy one never winds up');
assert.ok(spat(true, STATE_STEPS.muddy + 120) > 0, 'and spits again once the mud wears off');

// ---- villagers: his water and earth leave them Wet or Muddy (never fire: no friendly fire), and they remark on it
const remarked = (v: World, events: GameEvent[]) => { stepRemarks(v, events); return eventsOf(events, 'villager-remark').map(e => `${e.villager}:${e.state}:${e.feels}`); };
w = town('');
const fondness = (id: string): number => must(w.villagers.byId[id], id).friendship;
const maren = fondness('maren'), hpOf = (id: string): number => monster(w, id).hp, marenHp = hpOf('maren');
events = land(w, 'maren', 'fire', { damage: 9 });
assert.equal(stateOf(w, 'maren'), null, 'fire leaves nothing on a villager');
assert.equal(hpOf('maren'), marenHp, 'nor hurts one');
assert.deepEqual(remarked(w, events), []);
events = land(w, 'maren', 'water');
assert.equal(stateOf(w, 'maren'), 'wet');
assert.deepEqual(remarked(w, events), ['maren:wet:dislikes']);
assert.equal(must(eventsOf(events, 'villager-remark')[0], 'the remark').line, must(villagerRow('maren'), 'maren').talk.wet);
assert.equal(fondness('maren'), maren, 'a soaking she dislikes costs nothing');
assert.deepEqual(remarked(w, land(w, 'maren', 'water')), [], 'wet again while wet says nothing');
events = land(w, 'maren', 'fire');
assert.equal(stateOf(w, 'maren'), 'wet', 'fire on a Wet villager does not steam');
events = land(w, 'maren', 'earth');
assert.deepEqual(remarked(w, events), ['maren:muddy:remarks']);
assert.equal(stateOf(w, 'maren'), 'muddy');
assert.deepEqual(remarked(w, land(w, 'maren', 'fire')), [], 'and fire on a Muddy one does not bake it');
assert.equal(stateOf(w, 'maren'), 'muddy');
// a state they like adds a little friendship, once a day
const tobin = fondness('tobin');
assert.deepEqual(remarked(w, land(w, 'tobin', 'water')), ['tobin:wet:likes']);
assert.equal(fondness('tobin'), tobin + CHAT_POINTS);
land(w, 'tobin', 'wind');
assert.equal(stateOf(w, 'tobin'), null, 'wind dries him');
assert.deepEqual(remarked(w, land(w, 'tobin', 'water')), ['tobin:wet:likes'], 'he remarks again');
assert.equal(fondness('tobin'), tobin + CHAT_POINTS, 'but the friendship came once today');
// a Muddy villager walks home at half speed
const homeward = (muddy: boolean): number => {
  const v = newWorld();
  play(v, 'calm; wait 1; area town; tp 30 20; clock 18:00; wait 1');
  if (muddy) { for (const tag of MAKE.muddy) landEffect(v, [], { tag }, MAGE, { kind: 'actor', id: 'wick' }, 0, 0); }
  const a = monster(v, 'wick'), x0 = a.x, y0 = a.y;
  for (let i = 0; i < 40; i++) stepWorld(v, IDLE);
  return Math.hypot(a.x - x0, a.y - y0);
};
assert.ok(homeward(true) > 0 && homeward(true) < homeward(false) * 0.7, `muddy ${homeward(true)} vs ${homeward(false)}`);

// ---- in play: Sprinkle wets an imp, then a Fireball on it steams
w = newWorld();
play(w, 'wait 1; area town; tp 20 17; face e; monster bramble-imp 21 17; calm; mana 99');
monster(w, 'dev:1').hp = 99;
events = play(w, 'rune 2; cast; wait 50');
assert.equal(stateOf(w, 'dev:1'), 'wet', 'Sprinkle wets it');
events = play(w, 'rune 1; cast; wait 70');
assert.ok(reactions(events).includes('dev:1:steam'), `the Fireball steams it: ${reactions(events).join(' ')}`);

// ---- spells that already are a reaction, or would undo their own state, leave none
for (const [runes, why] of [[['fire', 'water'], 'Steam'], [['water', 'wind'], 'Mist leaves Wet']] as const) {
  const row = must(spellFor(runes), why);
  w = town('monster bramble-imp 23 17');
  for (const fx of row.effects) land(w, 'dev:1', fx.tag, { ...fx, damage: 0 });
  assert.equal(stateOf(w, 'dev:1'), runes[1] === 'wind' ? 'wet' : null, why);
}

// ---- a version 17 save loads with no states
w = newWorld();
const old = parseObj(saveText(w));
const world = obj(old.world);
world.version = 17;
old.version = 17;
delete world.states;
const loaded = must(loadSave(JSON.stringify(old)), 'the v17 save loads');
assert.equal(loaded.version, WORLD_VERSION);
assert.deepEqual(loaded.states, { actors: {}, props: {} });
// and a version 18 one, with states on actors only, gets the props' table
w = town('monster bramble-imp 23 17');
make(w, 'dev:1', 'wet');
const v18 = parseObj(saveText(w)), w18 = obj(v18.world);
w18.version = v18.version = 18;
delete obj(w18, 'states').props;
const back = must(loadSave(JSON.stringify(v18)), 'the v18 save loads');
assert.equal(stateOf(back, 'dev:1'), 'wet');
assert.deepEqual(back.states.props, {});

// ---- props that catch fire (areas: the hay, the forest's brambles) hold Wet or Burning; other props hold nothing
{
  const t = town('');
  const onProp = (id: string, tag: Tag): string[] => {
    const p = must(areaOf('town').props.find(o => o.id === id), id), events: GameEvent[] = [];
    landEffect(t, events, { tag }, MAGE, { kind: 'prop', id }, p.x, p.y);
    return eventsOf(events, 'reaction').map(e => `${e.prop ?? ''}:${e.reaction}`);
  };
  assert.deepEqual(onProp('well', 'fire'), [], 'a prop that does not catch takes nothing');
  assert.deepEqual(onProp('hay-1', 'water'), ['hay-1:wet']);
  assert.deepEqual(onProp('hay-1', 'earth'), [], 'no mud on a prop: earth on Wet hay leaves it be');
  assert.deepEqual(onProp('hay-1', 'fire'), ['hay-1:steam'], 'fire on Wet hay only steams');
  assert.equal(propStateOf(t, 'town', 'hay-1'), null);
  assert.deepEqual(onProp('hay-1', 'fire'), ['hay-1:caught']);
  play(t, `wait ${STATE_STEPS.burning * 3}`);
  assert.equal(propStateOf(t, 'town', 'hay-1'), 'burning', 'hay feeds its fire');
  assert.deepEqual(onProp('hay-1', 'wind'), ['hay-1:fanned', 'hay-2:caught'], 'fanned onto the bale beside it');
  assert.deepEqual(onProp('hay-2', 'water'), ['hay-2:doused']);
  assert.deepEqual(onProp('hay-2', 'wind'), ['hay-2:dried']);
  assert.deepEqual(onProp('hay-1', 'earth'), ['hay-1:smothered']);
  // spells that are already a reaction leave nothing on a prop either
  const p = must(areaOf('town').props.find(o => o.id === 'hay-3'), 'hay-3'), events: GameEvent[] = [];
  landEffect(t, events, { tag: 'fire', react: false }, MAGE, { kind: 'prop', id: 'hay-3' }, p.x, p.y);
  assert.equal(propStateOf(t, 'town', 'hay-3'), null);
}

// ---- the look of each state is held on whoever, and whatever prop, has one (scenes/worldFx.ts), and on nothing else
{
  const looks = (t: World): string[] => {
    const held: string[] = [];
    statesFx({ hold: (key, name, x, y, h = 0) => { held.push(`${key} ${name} ${x},${y},${h}`); } }, t);
    return held;
  };
  const t = town('monster bramble-imp 23 17; monster capling 27 17');
  assert.deepEqual(looks(t), [], 'nothing holds a state: nothing is shown');
  land(t, 'dev:2', 'water');
  const imp = monster(t, 'dev:2');
  assert.deepEqual(looks(t), [`state:dev:2:wet state-wet ${imp.x},${imp.y},0`]);
  const hay = must(areaOf('town').props.find(o => o.id === 'hay-1'), 'hay-1'), events: GameEvent[] = [];
  landEffect(t, events, { tag: 'fire' }, MAGE, { kind: 'prop', id: 'hay-1' }, hay.x, hay.y);
  assert.deepEqual(looks(t), [`state:dev:2:wet state-wet ${imp.x},${imp.y},0`, `state:prop:hay-1:burning prop-burning ${hay.x},${hay.y + 8},${hay.foot.y * 0.7}`], 'a burning bale has a blaze of its own, held part way up it');
  delete t.states.actors['dev:2'];
  assert.equal(looks(t).length, 1, 'a prop alone still shows');
}

console.log('states ok');
