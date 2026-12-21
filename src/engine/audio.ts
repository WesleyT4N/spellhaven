// Sound playback on the Web Audio API. It knows nothing about the game: callers hand it asset paths
// ("audio/sfx/hit.mp3") and it plays them. src/scenes/sound.ts decides which sound goes with what.
//
// A browser will not start audio until the player has pressed a key or touched the screen, so nothing here makes
// a sound before the first such gesture. Sounds asked for earlier are dropped; the music asked for earlier starts
// at the gesture. Short sounds are decoded then, in one go. A music track is fetched and decoded the first time it
// plays, and so is an ambience: a steady noise of a place (a fire crackling) that loops under the music at the short
// sounds' volume. A track's decoded sound is let go once it has faded out (`release`).
//
// In Node (tests) there is no AudioContext: every call still records what was asked for, and nothing plays.
import { assetBytes, assetPaths } from './assets';

export interface SoundOptions {
  /** 0 to 1. Default 1. */
  volume?: number;
  /** Playback speed, which is also pitch. Default 1. */
  rate?: number;
}
export interface MusicOptions {
  volume?: number;
  /** Where the looping part starts and ends, in seconds. Both 0 (the default) loops the whole file. */
  loopStart?: number;
  loopEnd?: number;
  /** Seconds to fade the old track out and the new one in. Default 0.8. */
  fade?: number;
}
/** One thing that was asked for. `heard` is false when audio was not running or the file was not ready. */
export interface AudioLogEntry { kind: 'sfx' | 'music' | 'ambience'; path: string; heard: boolean }

/** Short sounds live under this folder and are all decoded as the page opens. */
const SFX_PREFIX = 'audio/sfx/';
const LOG_SIZE = 64;

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let musicBus: GainNode | null = null;
let sfxBus: GainNode | null = null;
let analyser: AnalyserNode | null = null;
const buffers = new Map<string, AudioBuffer>();
const decoding = new Map<string, Promise<AudioBuffer | null>>();
const log: AudioLogEntry[] = [];
let muted = false;
let duck = 1;
/** The player's volumes, 0 to 1: everything, the music, and the short sounds. */
const volume = { master: 1, music: 1, sfx: 1 };
/** The music that should be playing, whether or not audio has started. */
let wanted: { path: string; options: MusicOptions } | null = null;
/** The music that is playing. */
let current: { path: string; source: AudioBufferSourceNode; gain: GainNode } | null = null;

/** The ambience that should be playing, and the one that is. */
let wantedAmbience: { path: string; volume: number } | null = null;
let ambience: { path: string; source: AudioBufferSourceNode; gain: GainNode } | null = null;

function record(kind: AudioLogEntry['kind'], path: string, heard: boolean): void {
  log.push({ kind, path, heard });
  if (log.length > LOG_SIZE) log.splice(0, log.length - LOG_SIZE);
}

function decode(path: string): Promise<AudioBuffer | null> {
  const known = decoding.get(path);
  if (known) return known;
  const audio = ctx;
  const job = !audio ? Promise.resolve(null) : after.then(() => assetBytes(path))
    .then(async data => { if (!data) return null; const buffer = await audio.decodeAudioData(data); buffers.set(path, buffer); return buffer; })
    .catch(() => { console.warn(`audio ${path} did not decode`); return null; });
  decoding.set(path, job);
  return job;
}

/**
 * Forget a music track's or an ambience's decoded sound once nothing plays it or waits for it: a minute of music is
 * about 20 MB once decoded. It is fetched and decoded again the next time it is asked for (the browser keeps the
 * file, so only the decoding is done again). Short sounds are kept: they are small and wanted at once.
 */
function release(path: string): void {
  if (path === wanted?.path || path === current?.path || path === wantedAmbience?.path || path === ambience?.path) return;
  buffers.delete(path);
  decoding.delete(path);
}

/** Start audio: make the context and decode the sounds, then ask the browser to let it run. Runs as the page opens,
 *  where a browser that allows sound at once plays at once, and again on every key press or touch, because most
 *  browsers keep a page silent until the first one. Safe to call again. */
function unlock(): void {
  if (typeof AudioContext === 'undefined') return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    musicBus = ctx.createGain();
    sfxBus = ctx.createGain();
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    musicBus.connect(master);
    sfxBus.connect(master);
    master.connect(analyser);
    analyser.connect(ctx.destination);
    master.gain.value = muted ? 0 : volume.master;
    musicBus.gain.value = duck * volume.music;
    sfxBus.gain.value = volume.sfx;
    for (const path of assetPaths(SFX_PREFIX)) void decode(path);
    startWanted();
    startAmbience();
  }
  if (ctx.state === 'suspended' && !document.hidden) void ctx.resume();
}

/** Nothing is fetched before this: the pictures the first screen waits for have the network to themselves. */
let after: Promise<unknown> = Promise.resolve();

/** Call once at boot: audio starts at once where the browser allows it, otherwise at the player's first key press or
 *  touch with everything already decoded, and rests while the tab is hidden. No sound is fetched until `ready` is. */
export function initAudio(ready: Promise<unknown>): void {
  if (typeof window === 'undefined') return;
  after = ready;
  for (const type of ['keydown', 'pointerdown', 'touchend']) window.addEventListener(type, unlock);
  unlock();
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) void ctx.suspend(); else void ctx.resume();
  });
}

const knobs = new Map<number, GainNode>();

/** Play a short sound once. Dropped if audio is not running yet or the file is not decoded yet. */
export function playSound(path: string, o: SoundOptions = {}): void {
  const buffer = buffers.get(path);
  // a context the browser has not let run yet would hold the sound and play it late, with every other one held
  if (!ctx || !sfxBus || !buffer || ctx.state !== 'running') { record('sfx', path, false); return; }
  // turned all the way down, a sound is not started at all
  if (muted || volume.master <= 0 || volume.sfx <= 0) { record('sfx', path, false); return; }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = o.rate ?? 1;
  // one volume knob for each loudness asked for, kept: making and wiring a new one for every sound is work the
  // browser does on its main thread, and on a phone a burst of sounds then holds up the picture
  const loud = o.volume ?? 1;
  let gain = knobs.get(loud);
  if (!gain) { gain = ctx.createGain(); gain.gain.value = loud; gain.connect(sfxBus); knobs.set(loud, gain); }
  source.connect(gain);
  source.start();
  record('sfx', path, ctx.state === 'running');
}

/**
 * Play any audio file once by itself, at a volume and speed of its own and past the player's settings (the asset lab's
 * sound list). It is decoded for this and not kept. Gives what stops it.
 */
export function audition(path: string, o: SoundOptions = {}): () => void {
  unlock();
  const audio = ctx;
  let source: AudioBufferSourceNode | null = null, stopped = false;
  if (audio) void assetBytes(path).then(async data => {
    const buffer = data && await audio.decodeAudioData(data);
    if (!buffer || stopped) return;
    source = audio.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = o.rate ?? 1;
    const gain = audio.createGain();
    gain.gain.value = o.volume ?? 1;
    source.connect(gain).connect(audio.destination);
    source.start();
  }).catch(() => console.warn(`audio ${path} did not play`));
  return () => { stopped = true; source?.stop(); };
}

/** Loop a music track, fading over from whatever was playing. Null fades to silence. Asking again for the track
 *  that is already playing only updates its volume. */
export function playMusic(path: string | null, options: MusicOptions = {}): void {
  if (path === (wanted?.path ?? null)) {
    if (wanted) wanted.options = options;
    if (ctx && current && path === current.path) current.gain.gain.setTargetAtTime(options.volume ?? 1, ctx.currentTime, 0.1);
    return;
  }
  wanted = path === null ? null : { path, options };
  if (path !== null) record('music', path, !!ctx && ctx.state === 'running');
  startWanted();
}

function startWanted(): void {
  if (!ctx || !musicBus) return;
  const audio = ctx, bus = musicBus, want = wanted;
  if (current && current.path !== want?.path) {
    const old = current, fade = want?.options.fade ?? 0.8;
    current = null;
    old.gain.gain.cancelScheduledValues(audio.currentTime);
    old.gain.gain.setTargetAtTime(0, audio.currentTime, fade / 3);
    old.source.onended = () => release(old.path);
    old.source.stop(audio.currentTime + fade * 2);
  }
  if (!want || current) return;
  void decode(want.path).then(buffer => {
    // the wanted track may have changed while this one decoded
    if (!buffer || wanted !== want || current) { release(want.path); return; }
    const o = want.options, fade = o.fade ?? 0.8;
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    if (o.loopEnd !== undefined && o.loopEnd > (o.loopStart ?? 0)) { source.loopStart = o.loopStart ?? 0; source.loopEnd = o.loopEnd; }
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, audio.currentTime);
    gain.gain.linearRampToValueAtTime(o.volume ?? 1, audio.currentTime + fade);
    source.connect(gain);
    gain.connect(bus);
    source.start();
    current = { path: want.path, source, gain };
  });
}

/** Loop the noise of a place, fading in over whatever was there. Null fades to silence. Asking again for the one
 *  that is playing only updates its volume. The whole file loops, so it must be built to (scripts/audio.py). */
export function playAmbience(path: string | null, volume = 1): void {
  if (path === (wantedAmbience?.path ?? null)) {
    if (wantedAmbience) wantedAmbience.volume = volume;
    if (ctx && ambience && path === ambience.path) ambience.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.1);
    return;
  }
  wantedAmbience = path === null ? null : { path, volume };
  if (path !== null) record('ambience', path, !!ctx && ctx.state === 'running');
  startAmbience();
}

const AMBIENCE_FADE = 0.6;
function startAmbience(): void {
  if (!ctx || !sfxBus) return;
  const audio = ctx, bus = sfxBus, want = wantedAmbience;
  if (ambience && ambience.path !== want?.path) {
    const old = ambience;
    ambience = null;
    old.gain.gain.cancelScheduledValues(audio.currentTime);
    old.gain.gain.setTargetAtTime(0, audio.currentTime, AMBIENCE_FADE / 3);
    old.source.onended = () => release(old.path);
    old.source.stop(audio.currentTime + AMBIENCE_FADE * 2);
  }
  if (!want || ambience) return;
  void decode(want.path).then(buffer => {
    if (!buffer || wantedAmbience !== want || ambience) { release(want.path); return; }
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0, audio.currentTime);
    gain.gain.linearRampToValueAtTime(want.volume, audio.currentTime + AMBIENCE_FADE);
    source.connect(gain);
    gain.connect(bus);
    source.start();
    ambience = { path: want.path, source, gain };
  });
}

/** Turn the music down (0 to 1) without changing the track, for menus. 1 is full. */
export function setMusicDuck(level: number): void {
  if (level === duck) return;
  duck = level;
  if (ctx && musicBus) musicBus.gain.setTargetAtTime(level * volume.music, ctx.currentTime, 0.08);
}

export function setMuted(on: boolean): void {
  muted = on;
  if (ctx && master) master.gain.setTargetAtTime(on ? 0 : volume.master, ctx.currentTime, 0.02);
}

/** Set the player's volumes (0 to 1 each). Safe before audio has started: they apply when it does. */
export function setVolumes(v: { master: number; music: number; sfx: number }): void {
  Object.assign(volume, v);
  if (!ctx || !master || !musicBus || !sfxBus) return;
  master.gain.setTargetAtTime(muted ? 0 : volume.master, ctx.currentTime, 0.02);
  musicBus.gain.setTargetAtTime(duck * volume.music, ctx.currentTime, 0.02);
  sfxBus.gain.setTargetAtTime(volume.sfx, ctx.currentTime, 0.02);
}
export const volumes = (): Readonly<{ master: number; music: number; sfx: number }> => volume;
export const isMuted = (): boolean => muted;

/** How loud the output is right now: the peak of the last few milliseconds, 0 to 1. 0 when audio is not running. */
export function audioLevel(): number {
  if (!analyser) return 0;
  const data = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(data);
  let peak = 0;
  for (const v of data) peak = Math.max(peak, Math.abs(v));
  return peak;
}

/** Where audio stands, for the dev hook and tests. */
export function audioState(): { running: boolean; muted: boolean; duck: number; volume: { master: number; music: number; sfx: number }; wanted: string | null; music: string | null; ambience: string | null; decoded: number; level: number; log: AudioLogEntry[] } {
  return {
    running: ctx?.state === 'running', muted, duck, volume: { ...volume },
    wanted: wanted?.path ?? null, music: current?.path ?? null, ambience: wantedAmbience?.path ?? null,
    decoded: buffers.size, level: audioLevel(), log: [...log],
  };
}

/** Forget what was asked for so far (tests and the dev hook's reset). */
export function clearAudioLog(): void { log.length = 0; }
