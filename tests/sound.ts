// Sound: the tables name real files, every event that should make a sound does, footsteps keep time with the
// walk, the music follows the place and the hour, and choosing sounds never changes the World.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { play } from '../src/dev/script';
import { audioState, clearAudioLog } from '../src/engine/audio';
import type { GameEvent } from '../src/game/events';
import { IDLE } from '../src/game/intent';
import { newWorld, stepWorld } from '../src/game/world';
import { NO_UI } from '../src/scenes/controls';
import { FOOTSTEP_EVERY, MUSIC, SOUNDS, SoundDirector, TITLE_MUSIC, footstepAt, menuSound, musicFor, soundsForEvents, titleSounds, type SoundName } from '../src/scenes/sound';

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
// (the monsters are kept calm: this is about what a fireball sounds like, not a fight)
run('calm; tp 44 8.6; face ne; rune 1; cast; wait 70');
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
  ['rune-select', 'cast-charge', 'spell-water', 'footstep', 'footstep', 'footstep']);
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

console.log('sound ok');

// a cast with no runes fizzles, and the fizzle is heard
assert.deepEqual(soundsForEvents(play(newWorld(3), 'cast')), ['fizzle']);
