// Which sound goes with what. The rules never play a sound: they report events, and this file turns a step's
// events (and a little of the World: walking, where and when the mage is) into sound names
// and a music track. src/engine/audio.ts does the playing.
//
// The sounds and tracks are rows of assets/audio/sounds.json and music.json: a file under assets/, a volume,
// and for a sound an optional playback rate. To give a new event a sound, add a case to soundsForEvents
// (a feature's event: to the feature's look.ts).
// The functions that choose are pure, so tests/sound.ts checks them in Node.
import { isFeatureEvent } from '../features/events';
import { FEATURE_AMBIENCE, FEATURE_MUSIC, FEATURE_STRIKES, featureSounds, featureTrack } from '../features/looks';
import musicTable from '../../assets/audio/music.json';
import { itemRow } from '../game/data/items';
import { dousable, monsterRow } from '../game/data/monsters';
import soundTable from '../../assets/audio/sounds.json';
import { TOWER_TOP } from '../game/areas/towerTop';
import { WORKSHOP } from '../game/areas/workshop';
import { floorOpen } from '../game/areas/floors';
import ambienceTable from '../../assets/audio/ambience.json';
import voiceTable from '../../assets/audio/voices.json';
import { terrainAtPx, type Terrain } from '../game/area';
import { isMuted, playAmbience, playMusic, playSound, setMusicDuck, setMuted, setVolumes } from '../engine/audio';
import { findSpell, type SpellRow } from '../game/data/spells';
import { BENCH_USE } from '../game/alchemy';
import { INN_SHIELD, nightOn } from '../game/defense';
import type { Tag } from '../game/effects';
import type { GameEvent } from '../game/events';
import { cellMiddle, landIn } from '../game/land';
import type { SkyId } from '../game/data/skies';
import { onStairs } from '../game/crossing';
import { liveSteps } from '../game/hitFeel';
import type { Reaction } from '../game/states';
import { skyHere, weatherNow } from '../game/sky';
import type { World } from '../game/world';
import { areaHere, stateHere } from '../game/here';
import type { UiInput } from './controls';
import { feelPress } from './menuFeel';
import { settings } from './settings';
import { must } from '../must';

/** Hand the player's volumes (settings.ts) to the audio engine. Called at boot and whenever the options menu changes one. */
export const applyVolumes = (): void => setVolumes(settings().volume);

export type SoundName = keyof typeof soundTable;
export type MusicName = keyof typeof musicTable;
export interface SoundRow { file: string; volume: number; rate?: number }
export interface MusicRow { file: string; volume: number; loopStart: number; loopEnd: number }
export const SOUNDS: Record<SoundName, SoundRow> = soundTable;
export const MUSIC: Record<MusicName, MusicRow> = musicTable;

/** What each element of a spell sounds like as it goes off, by its effects' tags. */
const CAST_SOUND: Record<Tag, SoundName> = {
  fire: 'spell-fire', water: 'spell-water', earth: 'spell-earth', wind: 'spell-wind', heal: 'spell-heal', force: 'spell-wind',
};
/** What each monster's attack sounds like as it strikes, by its row in data/monsters.ts. */
const STRIKE_SOUND: Record<string, SoundName> = {
  'bramble-imp': 'imp-lunge', 'capling': 'capling-spit', 'lantern-shade': 'shade-slam', 'shell-crab': 'crab-snap',
  'dusk-moth': 'moth-dive', 'bark-ram': 'ram-charge', 'balm-toad': 'toad-croak', ...FEATURE_STRIKES,
};
/** What each of a boss's moves sounds like as it strikes, by the move's name in its row. */
const MOVE_SOUND: Record<string, SoundName> = { slam: 'briar-slam', call: 'briar-call', stomp: 'golem-stomp', hurl: 'golem-hurl' };
/** What each reaction between a spell and a lasting state sounds like. Longer (the same element again) has none of its own. */
const REACTION_SOUND: Record<Reaction, SoundName | null> = {
  wet: 'state-soak', caught: 'react-catch', muddied: 'react-mud', baked: 'react-bake', steam: 'react-steam',
  doused: 'react-douse', smothered: 'react-smother', dried: 'react-dry', washed: 'react-wash', fanned: 'react-fan', longer: null,
};
const tagOf = (spell: string): Tag | undefined => findSpell(spell)?.effects[0]?.tag;
/** A spell's shape layer, heard over its elements': the throw of a bolt, the sweep of a spray, the pulse of a ring. A wall is heard as it rises (`wall-raised`). */
const SHAPE_SOUND: Record<SpellRow['shape']['kind'], SoundName | null> = { bolt: 'shape-bolt', spray: 'shape-spray', ring: 'shape-ring', wall: null };

/**
 * A spell going off, built from its parts as its look is (the design's "spell sound is layered the same way"):
 * one sound for each element it is made of (Steam is fire and water) and then its shape's. A reaction it makes
 * adds its own sound through its `reaction` event.
 */
export function spellSounds(spell: string): SoundName[] {
  const row = findSpell(spell);
  if (!row) return [CAST_SOUND.wind];
  const shape = SHAPE_SOUND[row.shape.kind];
  return [...new Set(row.effects.map(e => CAST_SOUND[e.tag])), ...(shape ? [shape] : [])];
}

/** The sounds one step's events call for, in order, each at most once. */
export function soundsForEvents(events: readonly GameEvent[]): SoundName[] {
  const out = new Set<SoundName>();
  for (const e of events) {
    if (isFeatureEvent(e)) { for (const s of featureSounds(e)) out.add(s); continue; } // each feature chooses its own (src/features/)
    switch (e.type) {
      case 'rune-pressed': case 'shape-pressed': out.add('rune-select'); break;
      case 'combo-cleared': out.add('ui-move'); break;
      case 'spell-fizzled': out.add('fizzle'); break;
      case 'cast-start': out.add('cast-charge'); break;
      case 'dodge-start': out.add('dodge'); break;
      case 'spell-cast': for (const s of spellSounds(e.spell)) out.add(s); break;
      case 'shot-burst': out.add(tagOf(e.spell) === 'fire' ? 'impact-fire' : 'hit'); break;
      case 'wall-raised': if (e.pillars.length) out.add('wall-rise'); break;
      case 'wall-fell': out.add('wall-fall'); break;
      // an Earth wall setting as a bank against the tide (tide.ts); the tide turning is not heard, only seen
      case 'wall-banked': out.add('wall-bank'); break;
      // a hit of the element a monster is weak to cracks; one of an element it resists only thuds
      case 'actor-hurt': out.add(e.actor === INN_SHIELD.id ? 'shield-hit' : e.dot ? 'burn-tick' : e.actor === 'mage' ? 'mage-hurt' : e.weak ? 'hit-weak' : e.resisted ? 'hit-resist' : 'hit'); break;
      // lasting states (states.ts): each reaction has its own sound; a spell only making its state longer is heard as the spell
      case 'reaction': { const snd = REACTION_SOUND[e.reaction]; if (snd) out.add(snd); break; }
      case 'state-changed':
        if (e.why === 'wore-off' && e.from === 'burning') out.add('burn-out');
        else if (e.why === 'wore-off' && e.from === 'baked') out.add('bake-break');
        // a Lantern Shade's light: snuffed as it is soaked, back as it dries
        if (dousable(e.row) && e.to === 'wet') out.add('lantern-out');
        else if (dousable(e.row) && e.from === 'wet') out.add('lantern-relit');
        break;
      // a prop's fire burning out by itself (brambles that burn away are heard as that instead)
      case 'prop-state-changed': if (e.why === 'wore-off' && e.from === 'burning' && !e.gone) out.add('burn-out'); break;
      case 'plot-fed': out.add('crop-grow'); break;
      // the living ground (land.ts); the fire itself, as it burns on, is an ambience (`ambienceFor`)
      case 'land-lit': if (!e.quiet) out.add('grass-catch'); break;
      case 'land-doused': if (!e.quiet) out.add('grass-douse'); break;
      case 'land-bloomed': if (!e.quiet) out.add('ash-bloom'); break;
      case 'land-dug': if (!e.quiet) out.add('earth-dig'); break;
      case 'land-filled': if (!e.quiet) out.add('earth-fill'); break;
      case 'land-flowed': if (!e.quiet) out.add('water-run'); break;
      case 'hit-blocked': out.add('shell-block'); break;
      case 'monster-strike': { const snd = (e.move === undefined ? undefined : MOVE_SOUND[e.move]) ?? STRIKE_SOUND[e.row]; if (snd) out.add(snd); break; }
      case 'actor-died': if (e.kind === 'monster' && !monsterRow(e.row).own) out.add('monster-die'); break;
      case 'monster-noticed': out.add(monsterRow(e.row)?.shell ? 'crab-tuck' : 'monster-notice'); break; // a shelled monster shuts itself in as it notices
      case 'monster-windup': out.add('monster-windup'); break;
      case 'spit-landed': out.add(e.radius > 22 ? 'boulder-land' : 'spit-splat'); break; // a boss's boulder smashes
      case 'mage-down': out.add('mage-down'); break;
      case 'mage-woke': out.add('mage-woke'); break;
      case 'lock-on': out.add('lock-on'); break;
      case 'lock-off': out.add('lock-off'); break;
      case 'interact': out.add('interact'); break;
      case 'gathered': case 'harvested': out.add('gather'); break;
      // drops: a piece's first touch of the ground, and its reaching the mage (the swish of its flight is the start of that sound)
      case 'drop-landed': if (e.bounce === 1) out.add('drop-land'); break;
      case 'drop-collected': out.add('drop-collect'); break;
      case 'sown': out.add('sow'); break;
      case 'furniture-lifted': out.add('furniture-lift'); break;
      // (a piece turned in the air makes no sound: Wes's call)
      case 'furniture-moved': case 'furniture-returned': case 'furniture-tidied': out.add('furniture-set'); break;
      // something asked for that cannot be done: one soft knock for all of them
      case 'plot-refused': case 'act-refused': case 'no-staff': case 'rune-locked': case 'shape-refused': out.add('refuse'); break;
      case 'spell-discovered': case 'rune-unlocked': case 'defenses-unlocked': case 'town-named': out.add('discover'); break;
      case 'spell-hinted': case 'story-card': out.add('page-turn'); break;
      case 'friendship': if (e.gained > 0) out.add('heart'); break;
      case 'held': out.add('equip'); break;
      case 'bar-set': out.add('ui-select'); break;
      case 'day-started': out.add('day-start'); break;
      case 'day-ended': if (e.reason === 'slept') out.add('sleep'); else if (e.reason === 'passed-out') out.add('mage-down'); break; // a defense night ends with its own fanfare
      case 'area-leaving': out.add('iris-close'); break;
      case 'area-changed': out.add('area-change'); break;
      case 'bought': case 'sold': out.add('coin'); break;
      case 'brew-collected': out.add('pickup'); break;
      case 'repaired': out.add('repair'); break;
      case 'brew-started': out.add('brew-start'); break;
      case 'brew-ready': out.add('brew-ready'); break;
      case 'item-used': out.add(itemRow(e.item)?.consume === 'eat' ? 'eat' : 'drink'); break;
      case 'request-opened': if (e.source === 'board') out.add('note-pin'); break;
      case 'request-progress': out.add('progress'); break;
      case 'request-taken': out.add('request-new'); break;
      case 'request-done': out.add('request-done'); break;
      case 'request-failed': if (e.reason !== 'closed') out.add('request-spoiled'); break;
      // the defense night (stream I)
      case 'defense-placed': out.add('ward-set'); break;
      case 'defense-lifted': out.add('pickup'); break;
      case 'defense-made': out.add('craft'); break;
      case 'defense-spent': out.add('ward-spent'); break;
      case 'actor-slowed': out.add('frost-slow'); break;
      case 'villager-sheltered': out.add('door-shut'); break;
      // a monster a boss called bursts out of the ground beside it; the rest walk in at a gate
      case 'monster-arrived': out.add(e.gate === 'called' ? 'call-rise' : 'gate-puff'); break;
      case 'monster-fled': out.add('gate-puff'); break;
      case 'boss-arrived': out.add('boss-arrive'); break;
      case 'boss-fell': out.add('boss-fall'); break;
      case 'defense-fired': out.add(e.ward === 'trap' ? 'impact-fire' : 'ward-pulse'); break;
      // the scouts at the east gate on a defense day (dusk has the bell); lying down until the bell sounds like going to bed
      case 'night-omen': if (e.omen === 'scout') out.add('omen'); break;
      case 'rested': out.add('sleep'); break;
      case 'upgrade-ordered': out.add('upgrade-ordered'); break;
      case 'upgrade-built': out.add('upgrade-built'); break;
      case 'bell-rang': out.add('bell'); break;
      case 'night-started': out.add('bell'); break;
      case 'wave-started': out.add('wave-horn'); break;
      case 'barrier-raised': out.add('barrier-rise'); break;
      case 'shield-raised': out.add('shield-rise'); break;
      case 'shield-broken': out.add('shield-break'); break;
      case 'moat-made': out.add('moat-churn'); break;
      case 'moat-dried': out.add('moat-dry'); break;
      case 'barrier-broken': out.add('barrier-break'); break;
      case 'night-ended': out.add(e.result === 'won' ? 'night-won' : 'night-lost'); break;
      // wood cutting: the cut, and the trunk giving way (the crash comes when the crown lands: the play scene plays it)
      case 'tree-cut': out.add('tree-chop'); break;
      case 'tree-felled': out.add('tree-chop'); out.add('tree-crack'); break;
      // the skill tree: the bar filling to a new level, and a point spent on a skill
      case 'level-up': out.add('level-up'); break;
      case 'second-breath': out.add('second-breath'); break;
      case 'skill-learned': case 'shape-learned': out.add('skill-learn'); break;
      case 'brambles-burned': out.add('brambles-burn'); break;
      // the weather: lightning gathering over its mark and landing; a spell going into the stormglass, the glass
      // settling on another sky, and earth emptying it
      case 'bolt-marked': out.add('bolt-gather'); break;
      case 'bolt-struck': out.add('bolt-strike'); break;
      case 'glass-charged': out.add('glass-charge'); if (e.sky !== e.was) out.add('glass-turn'); break;
      case 'glass-emptied': out.add('glass-empty'); break;
      case 'granted':
        if (e.reward.gold) out.add('coin');
        if (e.reward.items?.length) out.add('pickup');
        break;
      // no sound of their own: another event of the same moment makes it, or nothing is seen happening (following a
      // quest is chosen in the quest log, which makes the menu's own sound; a story goal done is the play scene's, see questView.ts)
      // (a Balm Toad's croak and a boss's call are heard as their strike, above)
      case 'monster-mended': case 'monster-called':
      case 'actor-healed': case 'actor-pushed': case 'cast-cancelled': case 'cast-end': case 'effect-landed':
      case 'furniture-turned': case 'hit': case 'mana-restored': case 'plot-made': case 'plot-watered': case 'quick-set':
      case 'quest-tracked': case 'request-cleared': case 'story-beat': case 'talk': case 'use-cancelled': case 'use-start':
      // spilling is heard as whatever spilled it (a monster falling, a tree, a plant pulled); a piece setting off for the mage as its catch
      case 'dropped': case 'drop-pulled':
      // a villager's remark is heard in their babble voice as it types out over their head (remarks.ts)
      case 'villager-remark': case 'gossip': case 'gossip-reply': case 'witnessed': case 'remembered': case 'learned':
        break;
    }
  }
  // a caught piece is paid out like any reward, but it has its own sound in place of the reward's chime
  if (out.has('drop-collect')) out.delete('pickup');
  return [...out];
}

/** Steps between footsteps while the mage walks (60 steps are a second). */
export const FOOTSTEP_EVERY = 18;
/** Footsteps cycle through these playback rates so they do not sound like a machine. */
const FOOTSTEP_RATES = [1, 0.92, 1.06, 0.96];

/** What a footstep sounds like on each kind of ground. (He cannot stand on water; it is listed for completeness.) */
const STEP_SOUND: Record<Terrain, SoundName> = {
  grass: 'footstep', dirt: 'footstep-dirt', cobble: 'footstep-cobble', planks: 'footstep-planks', forest: 'footstep-forest', water: 'footstep',
  sand: 'footstep-sand', stone: 'footstep-cobble', rock: 'footstep-cobble',
};
/** The footstep for the ground under the mage's feet. */
export const footstepSound = (world: World): SoundName => STEP_SOUND[terrainAtPx(areaHere(world), world.mage.x, world.mage.y)];

/** The mage puts a foot down on this step. */
export const footstepAt = (world: World): boolean => world.crossing > 0 ? onStairs(world)?.footfall ?? false : world.mage.state === 'walk' && world.mage.t % FOOTSTEP_EVERY === 0;

/**
 * Things that move with no event of their own make their sound off the World, as footsteps do: a shut Shell Crab
 * shuffling along, a crab slumping dazed after its pinch, the cauldron while a brew is on, the sea on the beach.
 */
export const SCUTTLE_EVERY = 14, DAZED_AT = 12, BUBBLE_EVERY = 96, WAVE_EVERY = 288;
/** How far off (map pixels) a monster's own noises are still heard. */
export const HEAR = 320;
/** Areas with a sound of their own that comes round every so many steps. */
const AREA_SOUND: Record<string, { sound: SoundName; every: number }> = { beach: { sound: 'wave-wash', every: WAVE_EVERY } };

/** The sounds this step calls for from what is going on in the World around the mage, each at most once. */
export function ambientSounds(world: World): SoundName[] {
  const out = new Set<SoundName>(), m = world.mage;
  for (const a of stateHere(world).actors) {
    if (a.kind !== 'monster' || a.hp <= 0 || !monsterRow(a.row)?.shell || Math.hypot(a.x - m.x, a.y - m.y) > HEAR) continue;
    const home = world.monsters.brains[a.id]?.home;
    const moving = a.state === 'approach' || (a.state === 'idle' && !!home && Math.hypot(a.x - home.x, a.y - home.y) > 2);
    if (moving && a.t % SCUTTLE_EVERY === 0) out.add('crab-scuttle');
    if (a.state === 'recover' && a.t === DAZED_AT) out.add('dazed');
  }
  const brew = world.tower.brew;
  if (brew && !brew.ready && world.step % BUBBLE_EVERY === 0 && areaHere(world).props.some(p => p.use === BENCH_USE)) out.add('bubble');
  const here = AREA_SOUND[m.area];
  if (here && world.step % here.every === 0) out.add(here.sound);
  return [...out];
}

/** Night in town runs from 8 PM to 6 AM. Placeholder hours until the day loop sets them. */
const NIGHT_FROM = 20 * 60, NIGHT_UNTIL = 6 * 60;
/** Areas with a track of their own. Anywhere else plays the town's. */
const AREA_MUSIC: Record<string, MusicName> = { forest: 'forest', tower: 'home', [WORKSHOP]: 'home', [TOWER_TOP]: 'home', ...FEATURE_MUSIC };

/** The track for where and when the mage is, or null where it is quiet. */
export function musicFor(world: World): MusicName | null {
  if (nightOn(world)) return 'defense-night';
  const now = featureTrack(world);
  if (now) return now === 'quiet' ? null : now;
  const here = AREA_MUSIC[world.mage.area];
  if (here) return here;
  const m = world.time.minutes;
  return m >= NIGHT_FROM || m < NIGHT_UNTIL ? 'town-night' : 'town-day';
}

/** The steady noise of a place, a row of assets/audio/ambience.json: a file that loops whole, and how loud. */
export interface AmbienceRow { file: string; volume: number }
export type AmbienceName = keyof typeof ambienceTable;
export const AMBIENCE: Record<AmbienceName, AmbienceRow> = ambienceTable;
/** Areas with a noise of their own: the fire crackling in the tower's home and in the workshop's stove. A noise that comes and goes is chosen in `ambienceFor`. */
const AREA_AMBIENCE: Record<string, AmbienceName> = { tower: 'hearth', [WORKSHOP]: 'hearth' };
/** The noise each weather makes over open ground. */
const SKY_AMBIENCE: Record<SkyId, AmbienceName | null> = { clear: null, rain: 'rain', fog: 'fog', storm: 'storm' };
/**
 * The noise of where the mage is, or null where there is none. In the tower's home and its workshop it is the fire, with the rain on the roof
 * behind it on a wet day; on its top floor, whatever the weather is doing past the tall windows, and so in the ruin, which has a hole in its wall and no fire. Outside, falling rain drowns out everything; else it is tall grass burning within earshot,
 * then the weather.
 */
export function ambienceFor(world: World, fire = grassFire(world)): AmbienceName | null {
  const own = FEATURE_AMBIENCE[world.mage.area];
  if (own) return own;
  const ruin = !floorOpen(world, world.mage.area), here = ruin ? undefined : AREA_AMBIENCE[world.mage.area], sky = weatherNow(world), wet = sky === 'rain' || sky === 'storm';
  if (here) return here === 'hearth' && wet ? 'hearth-rain' : here;
  const over = world.mage.area === TOWER_TOP || ruin ? sky : skyHere(world);
  return fire > 0 && over !== 'rain' && over !== 'storm' ? 'grass-fire' : SKY_AMBIENCE[over];
}

/** The burning cells that make a grass fire as loud as it gets, were he standing in them. */
const FIRE_FULL = 14;
/** How loud the tall grass burning round the mage is, 0 (none within `HEAR`) to 1: more of it and nearer is louder. */
export function grassFire(world: World): number {
  const m = world.mage, fires = landIn(world, m.area)?.fire;
  if (!fires) return 0;
  const area = areaHere(world);
  let near = 0;
  for (const key in fires) { const at = cellMiddle(area, Number(key)); near += Math.max(0, 1 - Math.hypot(at.x - m.x, at.y - m.y) / HEAR); }
  return near > 0 ? Math.min(1, 0.25 + 0.75 * near / FIRE_FULL) : 0;
}

/**
 * A babble voice, a row of assets/audio/voices.json: five short syllables (one per vowel, made by
 * scripts/babble.py), how high the speaker's voice is (a playback rate), how far each syllable may stray from
 * that pitch, how loud, and how many steps apart the syllables come. The row named for a villager's id is their
 * voice; anyone without a row speaks with `default`.
 */
export interface VoiceRow { files: string[]; rate: number; spread: number; volume: number; every: number }
export const VOICES: Record<string, VoiceRow> = voiceTable;
const DEFAULT_VOICE = must(VOICES.default, 'the default voice');
export const voiceFor = (speaker: string): VoiceRow => VOICES[speaker] ?? DEFAULT_VOICE;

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
  const file = must(voice.files[(vowel >= 0 ? vowel : code) % voice.files.length], 'a voice file');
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

/** Pieces caught one after another sound a little higher each time, like a run of notes: steps a run lasts between catches, the rise a catch, the most it rises. */
export const CATCH_RUN = 30, CATCH_RISE = 0.06, CATCH_TOP = 6;
/** The playback rate of the n-th catch of a run (0 is the first). */
export const catchRate = (n: number): number => 1 + CATCH_RISE * Math.min(n, CATCH_TOP);

/** How far the music drops while a menu is open. */
const MENU_DUCK = 0.45;

/** Plays the game's sounds. The play scene owns one and tells it what happened each step. */
export class SoundDirector {
  private steps = 0;
  /** The last live step heard, so a hit pause (which holds every actor's clock still) does not repeat a sound. */
  private live = -1;
  /** The run of catches: how many so far, and the step of the last. */
  private run = 0;
  private lastCatch = -Infinity;

  play(name: SoundName, rate = 1): void {
    const row = SOUNDS[name];
    playSound(row.file, { volume: row.volume, rate: (row.rate ?? 1) * rate });
  }

  /** After a step of the World: the sounds of its events, footsteps, and the right music. */
  afterStep(world: World, events: readonly GameEvent[]): void {
    for (const name of soundsForEvents(events)) {
      if (name !== 'drop-collect') { this.play(name); continue; }
      this.run = world.step - this.lastCatch <= CATCH_RUN ? this.run + 1 : 0;
      this.lastCatch = world.step;
      this.play(name, catchRate(this.run));
    }
    if (footstepAt(world)) this.play(footstepSound(world), FOOTSTEP_RATES[this.steps++ % FOOTSTEP_RATES.length]);
    const live = liveSteps(world);
    if (live !== this.live) for (const name of ambientSounds(world)) this.play(name);
    this.live = live;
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
    const track = musicFor(world), row = track && MUSIC[track];
    if (row) playMusic(row.file, { volume: row.volume, loopStart: row.loopStart, loopEnd: row.loopEnd });
    else playMusic(null);
    setMusicDuck(menu ? MENU_DUCK : 1);
    const fire = grassFire(world), noise = ambienceFor(world, fire);
    playAmbience(noise && AMBIENCE[noise].file, noise ? AMBIENCE[noise].volume * (noise === 'grass-fire' ? fire : 1) : 0);
  }
}
