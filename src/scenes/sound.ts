// Which sound goes with what. The rules never play a sound: they report events, and this file turns a step's
// events (and a little of the World: walking, where and when the mage is) into sound names
// and a music track. src/engine/audio.ts does the playing.
//
// The sounds and tracks are rows of assets/audio/sounds.json and music.json: a file under assets/, a volume,
// and for a sound an optional playback rate. To give a new event a sound, add a case to soundsForEvents.
// The functions that choose are pure, so tests/sound.ts checks them in Node.
import musicTable from '../../assets/audio/music.json';
import { itemRow } from '../game/data/items';
import soundTable from '../../assets/audio/sounds.json';
import ambienceTable from '../../assets/audio/ambience.json';
import voiceTable from '../../assets/audio/voices.json';
import { terrainAtPx, type Terrain } from '../game/area';
import { isMuted, playAmbience, playMusic, playSound, setMusicDuck, setMuted, setVolumes } from '../engine/audio';
import { SPELLS } from '../game/data/spells';
import { nightOn } from '../game/defense';
import type { Tag } from '../game/effects';
import type { GameEvent } from '../game/events';
import { areaHere, type World } from '../game/world';
import type { UiInput } from './controls';
import { feelPress } from './menuFeel';
import { settings } from './settings';

/** Hand the player's volumes (settings.ts) to the audio engine. Called at boot and whenever the options menu changes one. */
export const applyVolumes = (): void => setVolumes(settings().volume);

export type SoundName = keyof typeof soundTable;
export type MusicName = keyof typeof musicTable;
export interface SoundRow { file: string; volume: number; rate?: number }
export interface MusicRow { file: string; volume: number; loopStart: number; loopEnd: number }
export const SOUNDS: Record<SoundName, SoundRow> = soundTable;
export const MUSIC: Record<MusicName, MusicRow> = musicTable;

/** What a spell sounds like as it goes off, by the tag of its first effect. */
const CAST_SOUND: Record<Tag, SoundName> = {
  fire: 'spell-fire', water: 'spell-water', earth: 'spell-earth', wind: 'spell-wind', heal: 'spell-heal', force: 'spell-wind',
};
/** What each monster's attack sounds like as it strikes, by its row in data/monsters.ts. */
const STRIKE_SOUND: Record<string, SoundName> = {
  'bramble-imp': 'imp-lunge', 'capling': 'capling-spit', 'lantern-shade': 'shade-slam', 'shell-crab': 'crab-snap',
};
const tagOf = (spell: string): Tag | undefined => SPELLS.find(s => s.id === spell)?.effects[0]?.tag;

/** The sounds one step's events call for, in order, each at most once. */
export function soundsForEvents(events: readonly GameEvent[]): SoundName[] {
  const out = new Set<SoundName>();
  for (const e of events) {
    switch (e.type) {
      case 'rune-pressed': out.add('rune-select'); break;
      case 'combo-cleared': out.add('ui-move'); break;
      case 'spell-fizzled': out.add('fizzle'); break;
      case 'cast-start': out.add('cast-charge'); break;
      case 'dodge-start': out.add('dodge'); break;
      case 'spell-cast': out.add(CAST_SOUND[tagOf(e.spell) ?? 'wind']); break;
      case 'shot-burst': out.add(tagOf(e.spell) === 'fire' ? 'impact-fire' : 'hit'); break;
      case 'actor-hurt': out.add(e.actor === 'mage' ? 'mage-hurt' : 'hit'); break;
      case 'hit-blocked': out.add('shell-block'); break;
      case 'monster-strike': { const snd = STRIKE_SOUND[e.row]; if (snd) out.add(snd); break; }
      case 'actor-died': if (e.kind === 'monster') out.add('monster-die'); break;
      case 'interact': out.add('interact'); break;
      case 'area-changed': out.add('area-change'); break;
      case 'bought': out.add('coin'); break;
      case 'repaired': out.add('repair'); break;
      case 'brew-started': out.add('brew-start'); break;
      case 'brew-ready': out.add('brew-ready'); break;
      case 'item-used': out.add(itemRow(e.item)?.consume === 'eat' ? 'eat' : 'drink'); break;
      case 'request-taken': out.add('request-new'); break;
      case 'request-done': out.add('request-done'); break;
      case 'request-failed': if (e.reason === 'spoiled') out.add('request-spoiled'); break;
      // the defense night (stream I)
      case 'defense-placed': out.add('ward-set'); break;
      case 'defense-lifted': out.add('pickup'); break;
      case 'defense-fired': out.add(e.ward === 'trap' ? 'impact-fire' : 'ward-pulse'); break;
      case 'bell-rang': out.add('bell'); break;
      case 'night-started': out.add('bell'); break;
      case 'wave-started': out.add('wave-horn'); break;
      case 'barrier-raised': out.add('barrier-rise'); break;
      case 'barrier-broken': out.add('barrier-break'); break;
      case 'night-ended': out.add(e.result === 'won' ? 'night-won' : 'night-lost'); break;
      case 'granted':
        if (e.reward.gold) out.add('coin');
        if (e.reward.items?.length) out.add('pickup');
        break;
    }
  }
  return [...out];
}

/** Steps between footsteps while the mage walks (60 steps are a second). */
export const FOOTSTEP_EVERY = 18;
/** Footsteps cycle through these playback rates so they do not sound like a machine. */
const FOOTSTEP_RATES = [1, 0.92, 1.06, 0.96];

/** What a footstep sounds like on each kind of ground. (He cannot stand on water; it is listed for completeness.) */
const STEP_SOUND: Record<Terrain, SoundName> = {
  grass: 'footstep', dirt: 'footstep-dirt', cobble: 'footstep-cobble', planks: 'footstep-planks', forest: 'footstep-forest', water: 'footstep',
  sand: 'footstep-dirt', // a stand-in: sand has no footstep of its own yet
};
/** The footstep for the ground under the mage's feet. */
export const footstepSound = (world: World): SoundName => STEP_SOUND[terrainAtPx(areaHere(world), world.mage.x, world.mage.y)];

/** The mage puts a foot down on this step. */
export const footstepAt = (world: World): boolean => world.mage.state === 'walk' && world.mage.t % FOOTSTEP_EVERY === 0;

/** Night in town runs from 8 PM to 6 AM. Placeholder hours until the day loop sets them. */
const NIGHT_FROM = 20 * 60, NIGHT_UNTIL = 6 * 60;
/** Areas with a track of their own. Anywhere else plays the town's. */
const AREA_MUSIC: Record<string, MusicName> = { forest: 'forest', tower: 'home' };

/** The track for where and when the mage is. */
export function musicFor(world: World): MusicName {
  if (nightOn(world)) return 'defense-night';
  const here = AREA_MUSIC[world.mage.area];
  if (here) return here;
  const m = world.time.minutes;
  return m >= NIGHT_FROM || m < NIGHT_UNTIL ? 'town-night' : 'town-day';
}

/** The steady noise of a place, a row of assets/audio/ambience.json: a file that loops whole, and how loud. */
export interface AmbienceRow { file: string; volume: number }
export type AmbienceName = keyof typeof ambienceTable;
export const AMBIENCE: Record<AmbienceName, AmbienceRow> = ambienceTable;
/** Areas with a noise of their own: the fire crackling in the tower's room. */
const AREA_AMBIENCE: Record<string, AmbienceName> = { tower: 'hearth' };
/** The noise of where the mage is, or null where there is none. */
export const ambienceFor = (world: World): AmbienceName | null => AREA_AMBIENCE[world.mage.area] ?? null;

/**
 * A babble voice, a row of assets/audio/voices.json: five short syllables (one per vowel, made by
 * scripts/babble.py), how high the speaker's voice is (a playback rate), how far each syllable may stray from
 * that pitch, how loud, and how many steps apart the syllables come. The row named for a villager's id is their
 * voice; anyone without a row speaks with `default`.
 */
export interface VoiceRow { files: string[]; rate: number; spread: number; volume: number; every: number }
export const VOICES: Record<string, VoiceRow> = voiceTable;
export const voiceFor = (speaker: string): VoiceRow => VOICES[speaker] ?? VOICES.default;

const VOWEL_ORDER = 'aeiou';
/**
 * The syllable for one letter of a line: a vowel is its own syllable and any other letter or digit falls on one
 * by its code, so a line always babbles the same way. The pitch strays from the voice's own by up to `spread`,
 * worked out from the letter and where it stands, and a line that ends in a question mark lifts on its last
 * few letters. Returns null for a space or punctuation: nothing is said there.
 */
export function babbleAt(voice: VoiceRow, line: string, index: number): { file: string; rate: number } | null {
  const ch = line[index]?.toLowerCase() ?? '';
  if (!/[a-z0-9]/.test(ch)) return null;
  const vowel = VOWEL_ORDER.indexOf(ch), code = ch.charCodeAt(0);
  const file = voice.files[(vowel >= 0 ? vowel : code) % voice.files.length];
  const stray = (((code * 7 + index * 13) % 11) / 5 - 1) * voice.spread; // -spread to +spread, in eleven steps
  const asks = line.trimEnd().endsWith('?') && index >= line.length - 6 ? 0.12 : 0;
  return { file, rate: voice.rate * (1 + stray + asks) };
}

/** Speaks a line as it types out: the talk box owns one and tells it, each step, which letters have just appeared. */
export class Babbler {
  private wait = 0;
  constructor(private voice: VoiceRow) {}

  /** Letters `from` (included) to `to` (not included) of `line` appeared on this step. At most one syllable is said. */
  step(line: string, from: number, to: number): void {
    if (this.wait > 0) this.wait--;
    if (this.wait > 0) return;
    for (let i = Math.min(to, line.length) - 1; i >= Math.max(0, from); i--) {
      const said = babbleAt(this.voice, line, i);
      if (!said) continue;
      playSound(said.file, { volume: this.voice.volume, rate: said.rate });
      this.wait = this.voice.every;
      return;
    }
  }
}

/** The title screen's own track: the game is not running there, so no World picks it. */
export const TITLE_MUSIC: MusicName = 'title';

/** What a menu did with a step's input: it closed, it opened another menu on top, or it is still the one open. */
export type MenuChange = 'closed' | 'opened' | 'open';

/**
 * The sound for a step spent in a menu. Leaving has its two sounds and a menu opening on top has its own; in a
 * menu that stays open, choosing something (confirm, or a tap) is the select sound and moving the cursor the tick.
 */
export function menuSound(ui: UiInput, change: MenuChange): SoundName | null {
  if (change === 'closed') return ui.cancel ? 'ui-close' : 'ui-confirm';
  if (change === 'opened') return 'ui-open';
  if (ui.confirm || ui.tap) return 'ui-select';
  return ui.up || ui.down || ui.left || ui.right ? 'ui-move' : null;
}

/** Play a menu step's sound, and dip the highlight when something was chosen (menuFeel.ts). */
function menuStep(ui: UiInput, change: MenuChange): void {
  const name = menuSound(ui, change);
  if (name) playSound(SOUNDS[name].file, { volume: SOUNDS[name].volume, rate: SOUNDS[name].rate ?? 1 });
  if (name === 'ui-select') feelPress();
}

/** One step of the title screen: its music, and the menu sounds for what its menu (or the options over it) did. */
export function titleSounds(ui: UiInput, change: MenuChange): void {
  const row = MUSIC[TITLE_MUSIC];
  playMusic(row.file, { volume: row.volume, loopStart: row.loopStart, loopEnd: row.loopEnd });
  setMusicDuck(1);
  playAmbience(null);
  menuStep(ui, change);
}

/** How far the music drops while a menu is open. */
const MENU_DUCK = 0.45;

/** Plays the game's sounds. The play scene owns one and tells it what happened each step. */
export class SoundDirector {
  private steps = 0;

  play(name: SoundName, rate = 1): void {
    const row = SOUNDS[name];
    playSound(row.file, { volume: row.volume, rate: (row.rate ?? 1) * rate });
  }

  /** After a step of the World: the sounds of its events, footsteps, and the right music. */
  afterStep(world: World, events: readonly GameEvent[]): void {
    for (const name of soundsForEvents(events)) this.play(name);
    if (footstepAt(world)) this.play(footstepSound(world), FOOTSTEP_RATES[this.steps++ % FOOTSTEP_RATES.length]);
    this.music(world, false);
  }

  /** A step spent in a menu: whether the top overlay closed on this input, or opened another on top. */
  inMenu(world: World, ui: UiInput, closed: boolean, opened = false): void {
    menuStep(ui, closed ? 'closed' : opened ? 'opened' : 'open');
    this.music(world, !closed);
  }

  /** A menu opened over the game. */
  menuOpened(world: World): void {
    this.play('ui-open');
    this.music(world, true);
  }

  toggleMute(): void { setMuted(!isMuted()); }

  private music(world: World, menu: boolean): void {
    const row = MUSIC[musicFor(world)];
    playMusic(row.file, { volume: row.volume, loopStart: row.loopStart, loopEnd: row.loopEnd });
    setMusicDuck(menu ? MENU_DUCK : 1);
    const noise = ambienceFor(world);
    playAmbience(noise && AMBIENCE[noise].file, noise ? AMBIENCE[noise].volume : 0);
  }
}
