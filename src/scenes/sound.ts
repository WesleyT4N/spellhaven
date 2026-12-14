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
import { isMuted, playMusic, playSound, setMusicDuck, setMuted, setVolumes } from '../engine/audio';
import { SPELLS } from '../game/data/spells';
import { nightOn } from '../game/defense';
import type { Tag } from '../game/effects';
import type { GameEvent } from '../game/events';
import type { World } from '../game/world';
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

/** The mage puts a foot down on this step. */
export const footstepAt = (world: World): boolean => world.mage.state === 'walk' && world.mage.t % FOOTSTEP_EVERY === 0;

/** Night in town runs from 8 PM to 6 AM. Placeholder hours until the day loop sets them. */
const NIGHT_FROM = 20 * 60, NIGHT_UNTIL = 6 * 60;
/** Areas with a track of their own. Anywhere else plays the town's. */
const AREA_MUSIC: Record<string, MusicName> = { forest: 'forest' };

/** The track for where and when the mage is. */
export function musicFor(world: World): MusicName {
  if (nightOn(world)) return 'defense-night';
  const here = AREA_MUSIC[world.mage.area];
  if (here) return here;
  const m = world.time.minutes;
  return m >= NIGHT_FROM || m < NIGHT_UNTIL ? 'town-night' : 'town-day';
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
    if (footstepAt(world)) this.play('footstep', FOOTSTEP_RATES[this.steps++ % FOOTSTEP_RATES.length]);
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
  }
}
