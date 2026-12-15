// Sound: the tables name real files, every event that should make a sound does, footsteps keep time with the
// walk, the music follows the place and the hour, and choosing sounds never changes the World.
import assert from 'node:assert/strict';
import { MONSTERS } from '../src/game/data/monsters';
import { cornerAt, TILE } from '../src/game/area';
import { AREAS } from '../src/game/areas';
import { VILLAGERS } from '../src/game/data/villagers';
import { existsSync } from 'node:fs';
import { play } from '../src/dev/script';
import { audioState, clearAudioLog } from '../src/engine/audio';
import type { GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { newWorld, stepWorld } from '../src/game/world';
import { NO_UI } from '../src/scenes/controls';
import { Babbler, FOOTSTEP_EVERY, MUSIC, SOUNDS, SoundDirector, TITLE_MUSIC, VOICES, babbleAt, footstepAt, footstepSound, menuSound, voiceFor, musicFor, ambienceFor, AMBIENCE, soundsForEvents, titleSounds, type SoundName } from '../src/scenes/sound';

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
assert.deepEqual(heard.map(h => h.sounds), [['rune-select'], ['cast-charge'], ['spell-fire'], ['impact-fire', 'hit']]);
assert.equal(heard[2].step - heard[1].step, 36, 'the whoosh comes a cast time after the charge');

// a second fireball kills the monster: its poof joins the burst. Each sound plays once per step however many events ask
heard.length = 0;
run('cast; wait 70');
assert.deepEqual(heard[2].sounds, ['impact-fire', 'hit', 'monster-die']);
assert.deepEqual(soundsForEvents([
  { type: 'actor-hurt', actor: 'a', amount: 1, hp: 1, tag: 'fire', source: 'mage', x: 0, y: 0 },
  { type: 'actor-hurt', actor: 'b', amount: 1, hp: 1, tag: 'fire', source: 'mage', x: 0, y: 0 },
]), ['hit']);

// a dodge has its own whoosh, and one that cuts a cast short adds nothing else
heard.length = 0;
run('dodge; wait 60; cast; wait 5; dodge; wait 60');
assert.deepEqual(heard.map(h => h.sounds), [['dodge'], ['cast-charge'], ['dodge']]);

// other spells (water, earth, and the two together for a heal), the mage being hurt, interacting, changing area and being paid
heard.length = 0;
run('rune 2; cast; wait 40; rune 3; cast; wait 40; rune 2; rune 3; cast; wait 60');
assert.deepEqual(heard.map(h => h.sounds), [['rune-select'], ['cast-charge'], ['spell-water'], ['rune-select'], ['cast-charge'], ['spell-earth'],
  ['rune-select'], ['rune-select'], ['cast-charge'], ['spell-heal']]);
assert.deepEqual(soundsForEvents([{ type: 'actor-hurt', actor: 'mage', amount: 5, hp: 95, tag: 'force', source: 'imp', x: 0, y: 0 }]), ['mage-hurt']);
// the Shell Crab: its pincers snap as it strikes, and a hit on its shell clinks
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'c', row: 'shell-crab', x: 0, y: 0 }]), ['crab-snap']);
// every monster has an attack sound of its own, heard as it strikes
{
  const heard = MONSTERS.map(m => soundsForEvents([{ type: 'monster-strike', actor: 'm', row: m.id, x: 0, y: 0 }]));
  assert.ok(heard.every(h => h.length === 1), 'one each');
  assert.equal(new Set(heard.map(h => h[0])).size, MONSTERS.length, 'no two share one');
}
assert.deepEqual(soundsForEvents([{ type: 'monster-strike', actor: 'i', row: 'bramble-imp', x: 0, y: 0 }]), ['imp-lunge']);
assert.deepEqual(soundsForEvents([{ type: 'hit-blocked', actor: 'c', tag: 'fire', source: 'mage', x: 0, y: 0 }]), ['shell-block']);
assert.deepEqual(soundsForEvents([{ type: 'interact', target: { kind: 'tile', tx: 0, ty: 0 }, use: 'board' }]), ['interact']);
assert.deepEqual(soundsForEvents([{ type: 'area-changed', from: 'town', to: 'forest' }]), ['area-change']);
assert.deepEqual(soundsForEvents([{ type: 'granted', reward: { gold: 5, items: [{ item: 'herb', count: 1 }] } }]), ['coin', 'pickup']);
assert.deepEqual(soundsForEvents([{ type: 'granted', reward: { xp: 5 } }]), []);
assert.deepEqual(soundsForEvents([]), []);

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
// the tower's room has its own calm theme and the fire's crackle under it; nowhere else has the crackle
assert.equal(ambienceFor(w), null);
w.mage.area = 'tower';
assert.equal(musicFor(w), 'home');
assert.equal(ambienceFor(w), 'hearth');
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
  w.mage.area = 'tower';
}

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
const over = { type: 'night-ended' as const, day: 7, killed: 0, innHp: 0, reward: {}, lostGold: 0, hurt: [] as string[], died: [] as string[] };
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
  ['rune-select', 'cast-charge', 'spell-water', 'footstep-cobble', 'footstep-cobble', 'footstep-cobble']);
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
assert.deepEqual(state.log.map(e => e.path), ['ui-open', 'ui-move', 'ui-confirm', 'ui-open', 'ui-close'].map(n => SOUNDS[n as SoundName].file));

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
assert.deepEqual(state.log.map(e => e.path), [MUSIC.title.file, ...['ui-move', 'ui-select', 'ui-open', 'ui-close', 'ui-confirm'].map(n => SOUNDS[n as SoundName].file)]);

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
assert.deepEqual(audioState().log.filter(e => e.kind === 'sfx').map(e => e.path), ['ui-select', 'ui-open'].map(n => SOUNDS[n as SoundName].file));

// footsteps by ground: the sound follows what is under the mage's feet, in whichever area he is
{
  const g = newWorld(5);
  const spot = (area: string, terrain: string): { x: number; y: number } => {
    const a = AREAS[area];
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
  assert.ok(v.volume > 0 && v.volume <= 0.5 && v.rate > 0.5 && v.rate < 2 && v.spread >= 0 && v.spread < 0.3 && v.every >= 2, `${name} numbers`);
}
assert.ok(VOICES.default);
// the women's voices are higher than the men's: Maren and Isolde speak with sets of their own
for (const who of ['maren', 'isolde']) assert.ok(/voice\/(soft|clear)-/.test(voiceFor(who).files[0]), `${who} has a woman's voice`);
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
assert.ok(babbleAt(voice, said, said.length - 2)!.rate > babbleAt(voice, said.replace('?', '.'), said.length - 2)!.rate, 'a question lifts');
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
    if (audioState().log.length > n) out.push({ step, path: audioState().log[audioState().log.length - 1].path });
    if (out.length >= 12) break;
  }
  return out;
};
const marenSays = typed('maren'), wickSays = typed('wick');
assert.ok(marenSays.length >= 8, 'a line is babbled all the way along');
for (let i = 1; i < marenSays.length; i++) assert.ok(marenSays[i].step - marenSays[i - 1].step >= voice.every, 'no faster than her pace');
assert.ok(marenSays.every(e => voice.files.includes(e.path)));
assert.ok(wickSays.every(e => voiceFor('wick').files.includes(e.path)) && !wickSays.some(e => voice.files.includes(e.path)), 'Wick has his own syllables');
clearAudioLog();
new Babbler(voice).step(said, 5, 5);
new Babbler(voice).step(said, 2, 3);
assert.equal(audioState().log.length, 0, 'no new letter, or only a space: nothing said');

console.log('sound ok');

// a cast with no runes fizzles, and the fizzle is heard
assert.deepEqual(soundsForEvents(play(newWorld(3), 'cast')), ['fizzle']);
