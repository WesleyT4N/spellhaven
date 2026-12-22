// Sound: the tables name real files, every event that should make a sound does, footsteps keep time with the
// walk, the music follows the place and the hour, and choosing sounds never changes the World.
import assert from 'node:assert/strict';
import { MONSTERS } from '../src/game/data/monsters';
import { cornerAt, terrainAtPx, TILE } from '../src/game/area';
import { WORKSHOP } from '../src/game/areas/workshop';
import { areaOf } from '../src/game/areas';
import { VILLAGERS } from '../src/game/data/villagers';
import { existsSync } from 'node:fs';
import { play } from '../src/dev/script';
import { audioState, clearAudioLog } from '../src/engine/audio';
import type { GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { newWorld, stepWorld } from '../src/game/world';
import { stateIn } from '../src/game/here';
import { landCell } from '../src/game/land';
import { NO_UI } from '../src/scenes/controls';
import { BUBBLE_EVERY, CATCH_TOP, catchRate, DAZED_AT, HEAR, SCUTTLE_EVERY, WAVE_EVERY, ambientSounds, Babbler, FOOTSTEP_EVERY, MUSIC, SOUNDS, SoundDirector, TITLE_MUSIC, VOICES, babbleAt, footstepAt, footstepSound, menuSound, voiceFor, musicFor, ambienceFor, grassFire, AMBIENCE, soundsForEvents, spellSounds, titleSounds, type SoundName } from '../src/scenes/sound';
import { overHead, say, stepRemarks, type Remark } from '../src/scenes/remarks';
import { must } from '../src/must';

const asset = (path: string): void => assert.ok(existsSync(new URL(`../assets/${path}`, import.meta.url)), `assets/${path} exists`);

// every row names a file that exists, with a sensible volume, and a track's loop sits inside it
for (const [name, row] of Object.entries(SOUNDS)) {
  asset(row.file);
  assert.ok(row.file.startsWith('audio/sfx/'), `${name} is under audio/sfx/, where short sounds are decoded from`);
  assert.ok(row.volume > 0 && row.volume <= 1, `${name} volume`);
}
for (const [name, row] of Object.entries(MUSIC)) {
  asset(row.file);
  assert.ok(row.volume > 0 && row.volume <= 1, `${name} volume`);
  assert.ok(row.loopStart >= 0 && row.loopEnd > row.loopStart + 20, `${name} loops over at least 20 seconds`);
}

// a fireball: the charge as the cast starts, the whoosh as it goes off, then the burst and the hit together
let w = newWorld(5);
const heard: Array<{ step: number; sounds: SoundName[] }> = [];
const run = (script: string): GameEvent[] => {
  const events: GameEvent[] = [];
  for (const op of script.split(';')) {
    // one step at a time, so each step's sounds are known
    const m = /^\s*wait (\d+)\s*$/.exec(op);
    for (let i = 0; i < (m ? Number(m[1]) : 1); i++) {
      const got = play(w, m ? 'wait 1' : op);
      const sounds = soundsForEvents(got);
      if (sounds.length) heard.push({ step: w.step, sounds });
      events.push(...got);
    }
  }
  return events;
};
// (two monsters are put by the east road and kept calm: this is about what a fireball sounds like, not a fight.
// The second is there so the kill below is not the area's last, which would slow the world for a finishing blow)
run('calm; monster capling 45.5 6.8; monster bramble-imp 43 6; tp 44 8.6; face ne; rune 1; cast; wait 70');
// (the first fireball is a spell found, the Capling it hits catches fire, and turns to look)
assert.deepEqual(heard.map(h => h.sounds), [['rune-select'], ['cast-charge'], ['spell-fire', 'shape-bolt', 'discover'], ['impact-fire', 'hit', 'react-catch', 'monster-notice']]);
assert.equal(must(heard[2], 'heard[2]').step - must(heard[1], 'heard[1]').step, 36, 'the whoosh comes a cast time after the charge');

// a cast is heard as its parts: one sound for each element it carries, then its shape's (a wall is heard as it rises instead)
assert.deepEqual(spellSounds('steam'), ['spell-fire', 'spell-water', 'shape-ring']);
assert.deepEqual(spellSounds('steam:bolt'), ['spell-fire', 'spell-water', 'shape-bolt']);
assert.deepEqual(spellSounds('sandstorm:spray'), ['spell-earth', 'spell-wind', 'shape-spray']);
assert.deepEqual(spellSounds('great-fireball'), ['spell-fire', 'shape-bolt'], 'two fire runes are one fire sound');
assert.deepEqual(spellSounds('gust:wall'), ['spell-wind']);

// a second fireball kills the monster: its poof joins the burst. Each sound plays once per step however many events ask
heard.length = 0;
run('cast; wait 70');
// (the first fireball set it burning, so the ticks of its burn are heard on steps of their own until then)
assert.ok(heard.every(h => h.sounds.includes('impact-fire') || h.sounds.join() === 'burn-tick' || h.step < must(heard[2], 'heard[2]').step), 'only burn ticks besides the cast');
assert.deepEqual(must(heard.find(h => h.sounds.includes('impact-fire')), 'the burst').sounds.filter(s => s !== 'pickup'), ['impact-fire', 'hit', 'monster-die'], 'the pickup of a drop may join them: drops are by chance');
assert.deepEqual(soundsForEvents([
  { type: 'actor-hurt', actor: 'a', amount: 1, hp: 1, tag: 'fire', source: 'mage', x: 0, y: 0 },
  { type: 'actor-hurt', actor: 'b', amount: 1, hp: 1, tag: 'fire', source: 'mage', x: 0, y: 0 },
]), ['hit']);

// what the dead monster dropped lands with a soft tok and, if it lay close enough, flies to him with its own sound
heard.length = 0;
run('wait 150; pickup');
assert.ok(heard.every(h => h.sounds.every(s => s === 'drop-land' || s === 'drop-collect')), 'nothing but its drops is heard');
assert.equal(w.drops.list.length, 0);
assert.deepEqual(soundsForEvents([
  { type: 'drop-landed', id: 1, item: 'herb', x: 0, y: 0, bounce: 1 }, { type: 'drop-landed', id: 2, item: 'herb', x: 0, y: 0, bounce: 2 },
]), ['drop-land'], 'only the first touch of the ground is heard');
assert.deepEqual(soundsForEvents([{ type: 'drop-landed', id: 2, item: 'herb', x: 0, y: 0, bounce: 2 }]), [], 'a smaller bounce after it is not');
assert.deepEqual(soundsForEvents([
  { type: 'granted', reward: { items: [{ item: 'herb', count: 1 }] } }, { type: 'drop-collected', id: 1, item: 'herb', count: 1, x: 0, y: 0 },
]), ['drop-collect'], 'a caught piece is its own sound, not the reward chime');
assert.deepEqual(soundsForEvents([{ type: 'dropped', item: 'herb', count: 2, x: 0, y: 0 }, { type: 'drop-pulled', id: 1, item: 'herb', x: 0, y: 0 }]), []);
assert.ok(catchRate(0) === 1 && catchRate(1) > 1 && catchRate(CATCH_TOP + 5) === catchRate(CATCH_TOP), 'a run of catches climbs, then holds');

// a dodge has its own whoosh, and one that cuts a cast short adds nothing else
heard.length = 0;
run('dodge; wait 60; cast; wait 5; dodge; wait 60');
assert.deepEqual(heard.map(h => h.sounds), [['dodge'], ['cast-charge'], ['dodge']]);

// other spells (water, earth, and the two together for a heal), the mage being hurt, interacting, changing area and being paid;
// the fourth discovery's XP fills the first level, which chimes as well
heard.length = 0;
run('rune 2; cast; wait 40; rune 3; cast; wait 40; rune 2; rune 3; cast; wait 60');
assert.deepEqual(heard.map(h => h.sounds), [['rune-select'], ['cast-charge'], ['spell-water', 'shape-spray', 'discover'], ['rune-select'], ['cast-charge'], ['spell-earth', 'shape-spray', 'discover', 'earth-dig'],
  ['rune-select'], ['rune-select'], ['cast-charge'], ['spell-heal', 'shape-ring', 'discover', 'level-up']]);
assert.deepEqual(soundsForEvents([{ type: 'skill-learned', skill: 'sturdy', points: 0 }]), ['skill-learn']);
assert.deepEqual(soundsForEvents([{ type: 'actor-hurt', actor: 'mage', amount: 5, hp: 95, tag: 'force', source: 'imp', x: 0, y: 0 }]), ['mage-hurt']);
// the Shell Crab: its pincers snap as it strikes, and a hit on its shell clinks
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'c', row: 'shell-crab', x: 0, y: 0 }]), ['crab-snap']);
// every monster has an attack sound of its own, heard as it strikes
{
  // (a boss has one for each of its moves instead, and the mage queen's spells sound for themselves: tests/queen.ts)
  const heard = MONSTERS.filter(m => !m.own).flatMap(m => m.boss
    ? m.boss.moves.map(v => soundsForEvents([{ type: 'monster-strike', actor: 'm', row: m.id, x: 0, y: 0, move: v.move }]))
    : [soundsForEvents([{ type: 'monster-strike', actor: 'm', row: m.id, x: 0, y: 0 }])]);
  assert.ok(heard.every(h => h.length === 1), 'one each');
  assert.equal(new Set(heard.map(h => h[0])).size, heard.length, 'no two share one');
}
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'i', row: 'bramble-imp', x: 0, y: 0 }]), ['imp-lunge']);
assert.deepEqual(soundsForEvents([{ type: 'hit-blocked', actor: 'c', tag: 'fire', source: 'mage', x: 0, y: 0 }]), ['shell-block']);
assert.deepEqual(soundsForEvents([{ type: 'interact', target: { kind: 'tile', tx: 0, ty: 0 }, use: 'board' }]), ['interact']);
// the circle closing on him as he steps onto an exit has its own sound, and arriving keeps the area's
assert.deepEqual(soundsForEvents([{ type: 'area-leaving', from: 'town', to: 'forest', x: 0, y: 0 }]), ['iris-close']);
assert.deepEqual(soundsForEvents([{ type: 'area-changed', from: 'town', to: 'forest' }]), ['area-change']);
assert.deepEqual(soundsForEvents([{ type: 'granted', reward: { gold: 5, items: [{ item: 'herb', count: 1 }] } }]), ['coin', 'pickup']);
assert.deepEqual(soundsForEvents([{ type: 'granted', reward: { xp: 5 } }]), []);
assert.deepEqual(soundsForEvents([]), []);

// everything that animates makes a sound. Monsters: noticing (a crab shuts itself in instead), winding up, a glob landing
const at = { x: 0, y: 0 };
assert.deepEqual(soundsForEvents([{ type: 'monster-noticed', actor: 'i', row: 'bramble-imp', ...at }]), ['monster-notice']);
assert.deepEqual(soundsForEvents([{ type: 'monster-noticed', actor: 'c', row: 'shell-crab', ...at }]), ['crab-tuck']);
assert.deepEqual(soundsForEvents([{ type: 'monster-windup', actor: 'i', row: 'bramble-imp', ...at, steps: 30 }]), ['monster-windup']);
assert.deepEqual(soundsForEvents([{ type: 'spit-landed', row: 'capling', ...at, hit: false, radius: 18 }]), ['spit-splat']);
// the raiders and the bosses: each attack has its own sound, a boss's by its move; its boulder smashes where a glob splats
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'm', row: 'dusk-moth', ...at }]), ['moth-dive']);
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'm', row: 'bark-ram', ...at }]), ['ram-charge']);
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'm', row: 'balm-toad', ...at }]), ['toad-croak']);
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'b', row: 'briar-mother', ...at, move: 'slam', ax: 0, ay: 0 }]), ['briar-slam']);
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'b', row: 'briar-mother', ...at, move: 'call' }]), ['briar-call']);
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'b', row: 'slag-golem', ...at, move: 'stomp', ax: 0, ay: 0 }]), ['golem-stomp']);
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'b', row: 'slag-golem', ...at, move: 'hurl' }]), ['golem-hurl']);
assert.deepEqual(soundsForEvents([{ type: 'spit-landed', row: 'slag-golem', ...at, hit: true, radius: 30 }]), ['boulder-land']);
assert.deepEqual(soundsForEvents([{ type: 'monster-arrived', actor: 'b:c1', row: 'bramble-imp', gate: 'called', ...at }]), ['call-rise']);
assert.deepEqual(soundsForEvents([{ type: 'boss-arrived', actor: 'b', row: 'slag-golem', gate: 'north', hp: 440, ...at }]), ['boss-arrive']);
assert.deepEqual(soundsForEvents([{ type: 'boss-fell', actor: 'b', day: 7 }]), ['boss-fall']);
// a hit says by its sound whether the element was the one the monster is weak to, or one it resists
const hurt = { type: 'actor-hurt', actor: 'm', amount: 5, hp: 5, tag: 'fire', source: 'mage', ...at } as const;
assert.deepEqual(soundsForEvents([hurt]), ['hit']);
assert.deepEqual(soundsForEvents([{ ...hurt, weak: true }]), ['hit-weak']);
assert.deepEqual(soundsForEvents([{ ...hurt, resisted: true }]), ['hit-resist']);
assert.deepEqual(soundsForEvents([{ type: 'monster-arrived', actor: 'i', row: 'bramble-imp', gate: 'east', ...at }, { type: 'monster-fled', actor: 'i', row: 'bramble-imp', ...at }]), ['gate-puff']);
// the mage: knocked out and waking, locking on and letting go, taking something in hand
assert.deepEqual(soundsForEvents([{ type: 'mage-down', ...at }, { type: 'mage-woke', ...at, from: at }]), ['mage-down', 'mage-woke']);
assert.deepEqual(soundsForEvents([{ type: 'lock-on', target: 'i', ...at }, { type: 'lock-off', target: 'i', reason: 'pressed' }]), ['lock-on', 'lock-off']);
assert.equal(SOUNDS['lock-off'].file, SOUNDS['lock-on'].file, 'letting go is the same latch, played lower');
assert.deepEqual(soundsForEvents([{ type: 'held', slot: 1, item: 'herb' }, { type: 'bar-set', slot: 1, item: 'herb' }]), ['equip', 'ui-select']);
// gathering and the garden
assert.deepEqual(soundsForEvents([{ type: 'gathered', prop: 'p', plant: 'herb-bush', item: 'herb', count: 1, ...at }]), ['gather']);
assert.deepEqual(soundsForEvents([{ type: 'sown', tx: 1, ty: 1, crop: 'herb', ...at }, { type: 'harvested', tx: 1, ty: 1, crop: 'herb', item: 'herb', count: 2, ...at }]), ['sow', 'gather']);
// one soft knock for anything that cannot be done
assert.deepEqual(soundsForEvents([{ type: 'plot-refused', reason: 'dry' }, { type: 'act-refused', act: 'buy', reason: 'gold' }, { type: 'no-staff' }, { type: 'rune-locked', rune: 'wind' }]), ['refuse']);
// finding things out, friends, requests, trade
assert.deepEqual(soundsForEvents([{ type: 'spell-discovered', spell: 'fireball' }, { type: 'rune-unlocked', rune: 'wind' }, { type: 'spell-hinted', spell: 'steam' }]), ['discover', 'page-turn']);
assert.deepEqual(soundsForEvents([{ type: 'friendship', villager: 'maren', gained: 10, points: 10, hearts: 0 }]), ['heart']);
assert.deepEqual(soundsForEvents([{ type: 'friendship', villager: 'maren', gained: -5, points: 5, hearts: 0 }]), []);
assert.deepEqual(soundsForEvents([{ type: 'request-opened', request: 'r', source: 'board' }, { type: 'request-progress', request: 'r', done: 1, of: 3, ...at }]), ['note-pin', 'progress']);
assert.deepEqual(soundsForEvents([{ type: 'request-opened', request: 'r', source: 'talk' }]), []);
assert.deepEqual(soundsForEvents([{ type: 'request-failed', request: 'r', villager: 'maren', reason: 'expired' }]), ['request-spoiled']);
assert.deepEqual(soundsForEvents([{ type: 'sold', item: 'herb', gold: 3 }, { type: 'brew-collected', recipe: 'r', item: 'potion', ...at }]), ['coin', 'pickup']);
// the day: a lullaby into bed, bells in the morning, a page for a story card
assert.deepEqual(soundsForEvents([{ type: 'day-ended', day: 1, reason: 'slept', minutes: 0, gold: 0, xp: 0 }, { type: 'day-started', day: 2, late: false }]), ['sleep', 'day-start']);
assert.deepEqual(soundsForEvents([{ type: 'day-ended', day: 1, reason: 'passed-out', minutes: 0, gold: 0, xp: 0 }]), ['mage-down']);
assert.deepEqual(soundsForEvents([{ type: 'day-ended', day: 7, reason: 'defended', minutes: 0, gold: 0, xp: 0 }]), []);
assert.deepEqual(soundsForEvents([{ type: 'story-card', card: 'c' }]), ['page-turn']);
// the defenses: made, spent, slowing a monster; a villager going indoors
assert.deepEqual(soundsForEvents([{ type: 'defense-made', ward: 'trap' }, { type: 'defense-spent', id: 'ward:1', ward: 'ward', ...at }, { type: 'actor-slowed', actor: 'i', source: 'ward:1', steps: 60, ...at },
  { type: 'villager-sheltered', villager: 'maren', ...at }]), ['craft', 'ward-spent', 'frost-slow', 'door-shut']);

// sounds off the World: the sea on the beach, a shut crab shuffling up, the crab dazed after its pinch, the cauldron while it brews
w = newWorld(5);
assert.deepEqual(ambientSounds(w), [], 'the town is quiet');
run('calm; area beach');
// (sand has a footstep of its own)
const home = { x: w.mage.x, y: w.mage.y };
sand: for (let ty = 1; ty < areaOf('beach').rows; ty++) for (let tx = 1; tx < areaOf('beach').cols; tx++) {
  if (terrainAtPx(areaOf('beach'), tx * TILE, ty * TILE) === 'sand') { w.mage.x = tx * TILE; w.mage.y = ty * TILE; break sand; }
}
assert.equal(footstepSound(w), 'footstep-sand');
Object.assign(w.mage, home);
w.step = WAVE_EVERY;
assert.ok(ambientSounds(w).includes('wave-wash'));
w.step = WAVE_EVERY + 1;
assert.ok(!ambientSounds(w).includes('wave-wash'));
const crab = must(stateIn(w, 'beach').actors.find(a => a.row === 'shell-crab'), "stateIn(w, 'beach').actors.find(a => a.row === 'shell-crab')");
Object.assign(crab, { x: w.mage.x + 60, y: w.mage.y, state: 'approach', t: SCUTTLE_EVERY * 2 });
assert.deepEqual(ambientSounds(w), ['crab-scuttle']);
crab.t++;
assert.deepEqual(ambientSounds(w), []);
Object.assign(crab, { state: 'recover', t: DAZED_AT });
assert.deepEqual(ambientSounds(w), ['dazed']);
Object.assign(crab, { x: w.mage.x + HEAR + 10, state: 'approach', t: 0 });
assert.deepEqual(ambientSounds(w), [], 'too far off to hear');
run('floors 1; area tower');
w.tower.brew = { recipe: 'r', startedAt: 0, readyAt: 9999, ready: false };
w.step = BUBBLE_EVERY;
assert.deepEqual(ambientSounds(w), ['bubble']);
must(w.tower.brew, 'w.tower.brew').ready = true;
assert.deepEqual(ambientSounds(w), [], 'a finished potion sits still');


// footsteps: one as the walk begins, then one every FOOTSTEP_EVERY steps, and none standing still or casting
w = newWorld(5);
let feet: number[] = [];
for (let i = 0; i < 60; i++) { stepWorld(w, { ...IDLE, x: 1 }); if (footstepAt(w)) feet.push(i); }
assert.deepEqual(feet, [0, 18, 36, 54]);
assert.equal(FOOTSTEP_EVERY, 18);
feet = [];
for (let i = 0; i < 60; i++) { stepWorld(w, i === 0 ? { ...IDLE, cast: true } : IDLE); if (footstepAt(w)) feet.push(i); }
assert.deepEqual(feet, []);

// music: the town by day and by night, and an area's own track when it has one
w = newWorld(5);
assert.equal(musicFor(w), 'town-day');
w.time.minutes = 20 * 60;
assert.equal(musicFor(w), 'town-night');
w.time.minutes = 5 * 60 + 59;
assert.equal(musicFor(w), 'town-night');
w.time.minutes = 6 * 60;
assert.equal(musicFor(w), 'town-day');
w.mage.area = 'forest';
w.time.minutes = 23 * 60;
assert.equal(musicFor(w), 'forest');
// the tower's home has its own calm theme and the fire's crackle under it, as the workshop has its stove's; nowhere else has the crackle
assert.equal(ambienceFor(w), null);
w.mage.area = 'tower';
assert.equal(musicFor(w), 'home');
assert.equal(ambienceFor(w), 'hearth');
assert.deepEqual([{ ...w, mage: { ...w.mage, area: WORKSHOP } }].map(x => [musicFor(x), ambienceFor(x)]), [['home', 'hearth']]);
asset(AMBIENCE.hearth.file);
{
  const d = new SoundDirector();
  clearAudioLog();
  d.afterStep(w, []); d.afterStep(w, []);
  assert.deepEqual(audioState().log.filter(e => e.kind === 'ambience').map(e => e.path), [AMBIENCE.hearth.file], 'the crackle is asked for once, not every step');
  assert.equal(audioState().ambience, AMBIENCE.hearth.file);
  w.mage.area = 'town';
  d.afterStep(w, []);
  assert.equal(audioState().ambience, null, 'and it stops at the door');
  // tall grass burning within earshot is heard, louder the more of it there is and the nearer, and stops with it
  const burn = (cells: number, off: number): number => {
    const town = areaOf('town');
    w.land.areas['town'] = { fire: Object.fromEntries(Array.from({ length: cells }, (_, i) => [landCell(town, w.mage.x + off, w.mage.y) + i, 60])), ash: {}, ditch: {}, damp: {}, bloom: {} };
    return grassFire(w);
  };
  assert.ok(burn(2, 40) > 0 && burn(8, 40) > burn(2, 40) && burn(8, 40) > burn(8, 200));
  assert.equal(ambienceFor(w), 'grass-fire');
  asset(AMBIENCE['grass-fire'].file);
  d.afterStep(w, []);
  assert.equal(audioState().ambience, AMBIENCE['grass-fire'].file);
  assert.equal(burn(3, HEAR + 20), 0, 'too far off to hear');
  burn(0, 0);
  d.afterStep(w, []);
  assert.equal(audioState().ambience, null, 'and it is quiet once it is out');
  w.mage.area = 'tower';
}
// the ground: each thing that happens to it has its own sound, and what follows by itself has none
for (const [type, name] of [['land-lit', 'grass-catch'], ['land-doused', 'grass-douse'], ['land-bloomed', 'ash-bloom'], ['land-dug', 'earth-dig'], ['land-filled', 'earth-fill'], ['land-flowed', 'water-run']] as const) {
  assert.deepEqual(soundsForEvents([{ type, x: 0, y: 0 }]), [name]);
  assert.deepEqual(soundsForEvents([{ type, x: 0, y: 0, quiet: true }]), []);
}

// a defense day: the scouts at the gate have their own sound, the morning page and dusk do not need one, and a rest sounds like bed
assert.deepEqual(soundsForEvents([{ type: 'night-omen', day: 4, night: 1, omen: 'scout' }]), ['omen']);
assert.deepEqual(soundsForEvents([{ type: 'upgrade-ordered', upgrade: 'pot', gold: 60 }]), ['upgrade-ordered']);
assert.deepEqual(soundsForEvents([{ type: 'upgrade-built', upgrade: 'pot' }]), ['upgrade-built']);
assert.deepEqual(soundsForEvents([{ type: 'night-omen', day: 4, night: 1, omen: 'morning' }, { type: 'night-omen', day: 4, night: 1, omen: 'dusk' }]), []);
assert.deepEqual(soundsForEvents([{ type: 'rested', from: 400, minutes: 680 }]), ['sleep']);
// the defense night: the bell at six, the battle track from dusk, a horn for the first wave, and each defense's own sound
w = newWorld(5);
heard.length = 0;
let night = run('calm; day 6; give trap 1; tp 24 17.5; face s; place trap; clock 17:59; wait 63');
assert.ok(heard.some(h => h.sounds.includes('ward-set')) && heard.some(h => h.sounds.includes('bell')));
assert.equal(musicFor(w), 'town-day', 'the evening before is still the town\'s');
night = run('clock 20:59; wait 63; wait 400');
assert.ok(night.some(e => e.type === 'night-started') && night.some(e => e.type === 'wave-started'));
assert.equal(musicFor(w), 'defense-night');
assert.ok(heard.some(h => h.sounds.includes('wave-horn')));
assert.deepEqual(soundsForEvents([{ type: 'defense-fired', id: 'ward:1', ward: 'trap', x: 0, y: 0, left: 2 }, { type: 'defense-fired', id: 'ward:2', ward: 'ward', x: 0, y: 0, left: 2 }]), ['impact-fire', 'ward-pulse']);
assert.deepEqual(soundsForEvents([{ type: 'barrier-raised', id: 'ward:1', x: 0, y: 0 }, { type: 'barrier-broken', id: 'ward:1', x: 0, y: 0 }]), ['barrier-rise', 'barrier-break']);
const NOBODY: string[] = [];
const over = { type: 'night-ended' as const, day: 7, killed: 0, innHp: 0, reward: {}, lostGold: 0, hurt: NOBODY, died: NOBODY };
assert.deepEqual(soundsForEvents([{ ...over, result: 'won' }]), ['night-won']);
assert.deepEqual(soundsForEvents([{ ...over, result: 'lost' }]), ['night-lost']);

// the director asks the engine for the right files and never touches the World. In Node nothing can play, so
// every request is logged as not heard.
w = newWorld(5);
const twin = newWorld(5);
const director = new SoundDirector();
clearAudioLog();
for (let i = 0; i < 80; i++) {
  const intent = i === 1 ? { ...IDLE, rune: 1 } : i === 2 ? { ...IDLE, cast: true } : i > 40 ? { ...IDLE, x: 1 } : IDLE;
  director.afterStep(w, stepWorld(w, intent));
  stepWorld(twin, intent);
}
assert.deepEqual(w, twin, 'playing sounds leaves the World as it was');
let state = audioState();
assert.equal(state.running, false);
assert.equal(state.wanted, MUSIC['town-day'].file);
assert.deepEqual(state.log.filter(e => e.kind === 'music').map(e => e.path), [MUSIC['town-day'].file], 'the track is asked for once, not every step');
assert.deepEqual(state.log.filter(e => e.kind === 'sfx').map(e => e.path.replace('audio/sfx/', '').replace('.mp3', '')),
  ['rune-select', 'cast-charge', 'spell-water', 'shape-spray', 'discover', 'footstep-cobble', 'footstep-cobble', 'footstep-cobble']);
assert.ok(state.log.every(e => !e.heard));

// menus: opening, moving, confirming and backing out each have a sound, and the music drops while one is open
clearAudioLog();
director.menuOpened(w);
assert.equal(audioState().duck < 1, true);
director.inMenu(w, { ...NO_UI, down: true }, false);
director.inMenu(w, NO_UI, false);
director.inMenu(w, { ...NO_UI, confirm: true }, true);
assert.equal(audioState().duck, 1);
director.menuOpened(w);
director.inMenu(w, { ...NO_UI, cancel: true }, true);
state = audioState();
assert.deepEqual(state.log.map(e => e.path), (['ui-open', 'ui-move', 'ui-confirm', 'ui-open', 'ui-close'] as const).map(n => SOUNDS[n].file));

// the title screen: its own track, asked for once however many steps pass, and the menu sounds for what its menu did
clearAudioLog();
titleSounds(NO_UI, 'open');
titleSounds({ ...NO_UI, down: true }, 'open');
titleSounds({ ...NO_UI, confirm: true }, 'open'); // the "replace the save?" question
titleSounds({ ...NO_UI, confirm: true }, 'opened'); // Options
titleSounds({ ...NO_UI, cancel: true }, 'closed'); // back out of Options
titleSounds({ ...NO_UI, confirm: true }, 'closed'); // a game starts
state = audioState();
assert.equal(state.wanted, MUSIC[TITLE_MUSIC].file);
assert.equal(state.duck, 1);
assert.deepEqual(state.log.map(e => e.path), [MUSIC.title.file, ...(['ui-move', 'ui-select', 'ui-open', 'ui-close', 'ui-confirm'] as const).map(n => SOUNDS[n].file)]);

// every menu: choosing something in a menu that stays open is the select sound, by key or by tap; moving is the
// tick; a menu opening on top, and the two ways out, keep their own sounds; and no input is no sound
assert.equal(menuSound({ ...NO_UI, confirm: true }, 'open'), 'ui-select');
assert.equal(menuSound({ ...NO_UI, tap: { x: 1, y: 1 } }, 'open'), 'ui-select');
for (const dir of ['up', 'down', 'left', 'right'] as const) assert.equal(menuSound({ ...NO_UI, [dir]: true }, 'open'), 'ui-move');
assert.equal(menuSound({ ...NO_UI, down: true, confirm: true }, 'open'), 'ui-select', 'choosing wins over moving');
assert.equal(menuSound(NO_UI, 'open'), null);
assert.equal(menuSound({ ...NO_UI, confirm: true }, 'opened'), 'ui-open');
assert.equal(menuSound({ ...NO_UI, confirm: true }, 'closed'), 'ui-confirm');
assert.equal(menuSound({ ...NO_UI, cancel: true }, 'closed'), 'ui-close');
// through the director: a buy at the store (confirm, the menu stays) and Options opening over the pause menu
clearAudioLog();
director.inMenu(w, { ...NO_UI, confirm: true }, false);
director.inMenu(w, { ...NO_UI, confirm: true }, false, true);
assert.deepEqual(audioState().log.filter(e => e.kind === 'sfx').map(e => e.path), (['ui-select', 'ui-open'] as const).map(n => SOUNDS[n].file));

// footsteps by ground: the sound follows what is under the mage's feet, in whichever area he is
{
  const g = newWorld(5);
  const spot = (area: string, terrain: string): { x: number; y: number } => {
    const a = areaOf(area);
    for (let ty = 2; ty < a.rows - 2; ty++) for (let tx = 2; tx < a.cols - 2; tx++) if (cornerAt(a, tx, ty) === terrain) return { x: tx * TILE, y: ty * TILE };
    throw new Error(`no ${terrain} in ${area}`);
  };
  const stepOn = (area: string, terrain: string): SoundName => { g.mage.area = area; Object.assign(g.mage, spot(area, terrain)); return footstepSound(g); };
  assert.equal(stepOn('town', 'grass'), 'footstep');
  assert.equal(stepOn('town', 'dirt'), 'footstep-dirt');
  assert.equal(stepOn('town', 'cobble'), 'footstep-cobble');
  assert.equal(stepOn('tower', 'planks'), 'footstep-planks');
  assert.equal(stepOn('forest', 'forest'), 'footstep-forest');
  // through the director: walking on the tower's floor is heard as planks
  g.mage.area = 'tower'; Object.assign(g.mage, spot('tower', 'planks'));
  clearAudioLog();
  const d = new SoundDirector();
  for (let i = 0; i < 3 && !audioState().log.some(e => e.kind === 'sfx'); i++) d.afterStep(g, stepWorld(g, { ...IDLE, x: 1 }));
  assert.ok(audioState().log.some(e => e.path === SOUNDS['footstep-planks'].file), 'a step on planks');
}

// babble voices: every voice has five real syllables under audio/sfx/, there is a default, every villager has a
// voice of their own and no two villagers sound alike
for (const [name, v] of Object.entries(VOICES)) {
  assert.equal(v.files.length, 5, `${name} has a syllable per vowel`);
  for (const f of v.files) { asset(f); assert.ok(f.startsWith('audio/sfx/'), `${f} is decoded with the short sounds`); }
  assert.ok(v.volume > 0 && v.volume <= 1 && v.rate > 0.5 && v.rate < 2 && v.spread >= 0 && v.spread < 0.3 && v.every >= 2, `${name} numbers`);
}
assert.ok(VOICES.default);
// the women's voices are higher than the men's: Maren and Isolde speak with sets of their own
for (const who of ['maren', 'isolde']) assert.ok(/voice\/(soft|clear)-/.test(must(voiceFor(who).files[0], 'voiceFor(who).files[0]')), `${who} has a woman's voice`);
assert.equal(voiceFor('nobody'), VOICES.default);
for (const v of VILLAGERS) assert.ok(VOICES[v.id], `${v.name} has a voice`);
assert.equal(new Set(VILLAGERS.map(v => `${voiceFor(v.id).files[0]} ${voiceFor(v.id).rate}`)).size, VILLAGERS.length, 'no two villagers sound alike');
// a letter is a syllable and a space or a full stop is not; a vowel is its own syllable; the same line babbles
// the same way every time; the pitch stays within the voice's spread; a question lifts at its end
const voice = voiceFor('maren'), said = 'So you are the new mage. Are you?';
assert.equal(babbleAt(voice, said, 2), null);
assert.equal(babbleAt(voice, said, said.indexOf('.')), null);
assert.equal(babbleAt(voice, said, 99), null);
assert.equal(babbleAt(voice, said, 1)?.file, voice.files[3], 'o');
assert.equal(babbleAt(voice, 'A', 0)?.file, voice.files[0], 'capitals too');
assert.deepEqual(babbleAt(voice, said, 5), babbleAt(voice, said, 5));
for (let i = 0; i < 20; i++) {
  const b = babbleAt(voice, said, i);
  if (b) assert.ok(Math.abs(b.rate / voice.rate - 1) <= voice.spread + 1e-9, 'within the spread');
}
assert.ok(new Set(Array.from(said, (_, i) => babbleAt(voice, said, i)?.rate).filter(r => r !== undefined)).size > 3, 'the pitch moves about');
assert.ok(must(babbleAt(voice, said, said.length - 2), 'babbleAt(voice, said, said.length - 2)').rate > must(babbleAt(voice, said.replace('?', '.'), said.length - 2), "babbleAt(voice, said.replace('?', '.'), said.length - 2)").rate, 'a question lifts');
// typed out by the talk box: syllables come no closer than the voice's pace, none on a step with no new letter,
// and a different villager says the same line with different sounds
const typed = (who: string): Array<{ step: number; path: string }> => {
  clearAudioLog();
  const out: Array<{ step: number; path: string }> = [], b = new Babbler(voiceFor(who));
  let shown = 0;
  for (let step = 0; shown < said.length; step++) {
    const before = Math.floor(shown), n = audioState().log.length;
    shown = Math.min(said.length, shown + 0.75);
    b.step(said, before, Math.floor(shown));
    if (audioState().log.length > n) out.push({ step, path: must(audioState().log[audioState().log.length - 1], 'audioState().log[audioState().log.length - 1]').path });
    if (out.length >= 12) break;
  }
  return out;
};
const marenSays = typed('maren'), wickSays = typed('wick');
assert.ok(marenSays.length >= 8, 'a line is babbled all the way along');
for (let i = 1; i < marenSays.length; i++) assert.ok(must(marenSays[i], 'marenSays[i]').step - must(marenSays[i - 1], 'marenSays[i - 1]').step >= voice.every, 'no faster than her pace');
assert.ok(marenSays.every(e => voice.files.includes(e.path)));
assert.ok(wickSays.every(e => voiceFor('wick').files.includes(e.path)) && !wickSays.some(e => voice.files.includes(e.path)), 'Wick has his own syllables');
clearAudioLog();
new Babbler(voice).step(said, 5, 5);
new Babbler(voice).step(said, 2, 3);
assert.equal(audioState().log.length, 0, 'no new letter, or only a space: nothing said');

// a remark over a villager's head is heard only while they are on the screen, and goes on typing either way
{
  const list: Remark[] = [], cam = { x: 100, y: 100 };
  say(list, 'maren', said);
  for (let i = 0; i < 40; i++) stepRemarks(list, () => false);
  assert.deepEqual([audioState().log.length, must(list[0], 'the remark').t], [0, 40], 'nobody off the screen is heard');
  for (let i = 0; i < 40; i++) stepRemarks(list, who => who === 'maren');
  assert.ok(audioState().log.length > 3, 'and she is once she comes into view');
  clearAudioLog();
  assert.deepEqual([[120, 200], [90, 200], [120, 90], [120 + 640, 200]].map(([x = 0, y = 0]) => overHead({ x, y }, cam).seen), [true, false, false, false]);
}

console.log('sound ok');

// a cast with no runes fizzles, and the fizzle is heard
assert.deepEqual(soundsForEvents(play(newWorld(3), 'cast')), ['fizzle']);
